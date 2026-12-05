import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import UserModel from '../Models/userModel.js';
import OtpModel from '../Models/otpModel.js';
import { sendOtpEmail } from '../utils/mailer.js';

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const MAX_OTP_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findUserByEmail = async (email) => {
  const normalized = normalizeEmail(email);
  const exact = await UserModel.findOne({ email: normalized });
  if (exact) return exact;
  return UserModel.findOne({ email: new RegExp(`^${escapeRegex(normalized)}$`, 'i') });
};

const stripPassword = (userDoc) => {
  const { password, ...safeUser } = userDoc._doc || userDoc;
  return safeUser;
};

const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

const issueOtp = async ({ email, purpose, name, payload = null }) => {
  const normalized = normalizeEmail(email);

  const existing = await OtpModel.findOne({ email: normalized, purpose }).sort({ createdAt: -1 });
  if (existing) {
    const elapsedMs = Date.now() - new Date(existing.createdAt).getTime();
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const retryAfter = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
      return {
        ok: false,
        status: 429,
        message: `Please wait ${retryAfter}s before requesting another OTP.`,
        retryAfter,
      };
    }
  }

  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);

  await OtpModel.deleteMany({ email: normalized, purpose });
  const createdOtp = await OtpModel.create({
    email: normalized,
    purpose,
    otpHash,
    payload,
    attempts: 0,
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
  });

  try {
    const mailResult = await sendOtpEmail({
      to: normalized,
      otp,
      purpose,
      name,
      expiryMinutes: OTP_EXPIRY_MS / 60000,
    });

    const showPreview = process.env.NODE_ENV !== 'production' && mailResult.previewUrl;
    return {
      ok: true,
      email: normalized,
      expiresIn: OTP_EXPIRY_MS / 1000,
      ...(showPreview ? { previewUrl: mailResult.previewUrl } : {}),
    };
  } catch (error) {
    await OtpModel.deleteOne({ _id: createdOtp._id });
    throw error;
  }
};

const verifyOtpRecord = async ({ email, purpose, otp }) => {
  const normalized = normalizeEmail(email);
  const cleanOtp = String(otp || '').trim();

  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, status: 400, message: 'Please enter a valid 6-digit OTP.' };
  }

  const record = await OtpModel.findOne({ email: normalized, purpose }).sort({ createdAt: -1 });
  if (!record) {
    return { ok: false, status: 400, message: 'OTP not found or expired. Please request a new code.' };
  }

  if (record.expiresAt < new Date()) {
    await OtpModel.deleteOne({ _id: record._id });
    return { ok: false, status: 400, message: 'OTP has expired. Please request a new code.' };
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await OtpModel.deleteOne({ _id: record._id });
    return {
      ok: false,
      status: 429,
      message: 'Too many invalid attempts. Please request a new OTP.',
    };
  }

  const isMatch = await bcrypt.compare(cleanOtp, record.otpHash);
  if (!isMatch) {
    record.attempts += 1;
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await OtpModel.deleteOne({ _id: record._id });
      return {
        ok: false,
        status: 429,
        message: 'Too many invalid attempts. Please request a new OTP.',
      };
    }
    await record.save();
    return { ok: false, status: 400, message: 'Invalid OTP. Please check and try again.' };
  }

  return { ok: true, record };
};

// Step 1 of Sign Up: Validate details and send verification OTP
export const sendSignupOtp = async (req, res) => {
  const { email, password, firstname, lastname } = req.body;
  const normalizedEmail = normalizeEmail(email);

  if (!firstname?.trim() || !lastname?.trim() || !normalizedEmail || !password) {
    return res.status(400).json({ message: 'All fields are required.' });
  }

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ message: 'Please enter a valid email address.' });
  }

  try {
    const existingUser = await findUserByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(400).json({ message: 'This user already exists!' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(String(password), salt);

    const result = await issueOtp({
      email: normalizedEmail,
      purpose: 'signup',
      name: firstname.trim(),
      payload: {
        firstname: firstname.trim(),
        lastname: lastname.trim(),
        password: hashedPassword,
      },
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message, retryAfter: result.retryAfter });
    }

    return res.status(200).json({
      requiresOtp: true,
      message: 'Verification OTP sent to your email.',
      email: result.email,
      expiresIn: result.expiresIn,
      ...(result.previewUrl ? { previewUrl: result.previewUrl } : {}),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Step 2 of Sign Up: Verify OTP and create user account
export const verifySignupOtp = async (req, res) => {
  const { email, otp } = req.body;
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !otp) {
    return res.status(400).json({ message: 'Email and OTP are required.' });
  }

  try {
    const verification = await verifyOtpRecord({
      email: normalizedEmail,
      purpose: 'signup',
      otp,
    });

    if (!verification.ok) {
      return res.status(verification.status).json({ message: verification.message });
    }

    const { payload } = verification.record;
    if (!payload?.firstname || !payload?.lastname || !payload?.password) {
      return res.status(400).json({ message: 'Signup session expired. Please register again.' });
    }

    const existingUser = await findUserByEmail(normalizedEmail);
    if (existingUser) {
      await OtpModel.deleteMany({ email: normalizedEmail, purpose: 'signup' });
      return res.status(400).json({ message: 'This user already exists!' });
    }

    const newUser = new UserModel({
      email: normalizedEmail,
      password: payload.password,
      firstname: payload.firstname,
      lastname: payload.lastname,
      isVerified: true,
    });

    const user = await newUser.save();
    await OtpModel.deleteMany({ email: normalizedEmail, purpose: 'signup' });

    const token = jwt.sign({ email: user.email, id: user._id }, process.env.JWT_KEY);
    return res.status(200).json({ user: stripPassword(user), token });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Step 1 of Login (2FA): Validate email & password, then send login OTP
export const loginUser = async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  try {
    const user = await findUserByEmail(normalizedEmail);
    if (!user) {
      return res.status(404).json({ message: 'Invalid email or password.' });
    }

    if (!user.password) {
      return res.status(400).json({
        message:
          'This account uses Google Sign-In. Please continue with Google or reset your password.',
      });
    }

    const validity = await bcrypt.compare(String(password), user.password);
    if (!validity) {
      return res.status(400).json({ message: 'Invalid email or password.' });
    }

    const result = await issueOtp({
      email: user.email,
      purpose: 'login',
      name: user.firstname,
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message, retryAfter: result.retryAfter });
    }

    return res.status(200).json({
      requiresOtp: true,
      message: 'Login verification OTP sent to your email.',
      email: result.email,
      expiresIn: result.expiresIn,
      ...(result.previewUrl ? { previewUrl: result.previewUrl } : {}),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Step 2 of Login (2FA): Verify login OTP and issue JWT
export const verifyLoginOtp = async (req, res) => {
  const { email, otp } = req.body;
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !otp) {
    return res.status(400).json({ message: 'Email and OTP are required.' });
  }

  try {
    const user = await findUserByEmail(normalizedEmail);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const verification = await verifyOtpRecord({
      email: user.email,
      purpose: 'login',
      otp,
    });

    if (!verification.ok) {
      return res.status(verification.status).json({ message: verification.message });
    }

    if (!user.isVerified) {
      user.isVerified = true;
      await user.save();
    }

    await OtpModel.deleteMany({ email: normalizeEmail(user.email), purpose: 'login' });

    const token = jwt.sign({ email: user.email, id: user._id }, process.env.JWT_KEY);
    return res.status(200).json({ user: stripPassword(user), token });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Step 1 of Forgot Password: Send password reset OTP
export const sendForgotPasswordOtp = async (req, res) => {
  const { email } = req.body;
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ message: 'Please enter a valid email address.' });
  }

  try {
    const user = await findUserByEmail(normalizedEmail);
    if (!user) {
      return res.status(404).json({ message: 'No account found with this email address.' });
    }

    const result = await issueOtp({
      email: user.email,
      purpose: 'reset',
      name: user.firstname,
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message, retryAfter: result.retryAfter });
    }

    return res.status(200).json({
      message: 'Password reset OTP sent to your email.',
      email: result.email,
      expiresIn: result.expiresIn,
      ...(result.previewUrl ? { previewUrl: result.previewUrl } : {}),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Step 2 of Forgot Password: Verify OTP and update password
export const resetPasswordWithOtp = async (req, res) => {
  const { email, otp, newPassword } = req.body;
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !otp || !newPassword) {
    return res.status(400).json({ message: 'Email, OTP, and new password are required.' });
  }

  try {
    const user = await findUserByEmail(normalizedEmail);
    if (!user) {
      return res.status(404).json({ message: 'No account found with this email address.' });
    }

    const verification = await verifyOtpRecord({
      email: user.email,
      purpose: 'reset',
      otp,
    });

    if (!verification.ok) {
      return res.status(verification.status).json({ message: verification.message });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(String(newPassword), salt);
    if (!user.isVerified) {
      user.isVerified = true;
    }
    await user.save();

    await OtpModel.deleteMany({ email: normalizeEmail(user.email), purpose: 'reset' });

    return res.status(200).json({ message: 'Password reset successful. You can now log in.' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Resend OTP for an active signup, login, or reset flow
export const resendOtp = async (req, res) => {
  const { email, purpose } = req.body;
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !['signup', 'login', 'reset'].includes(purpose)) {
    return res.status(400).json({ message: 'Valid email and OTP purpose are required.' });
  }

  try {
    let name = 'there';
    let payload = null;
    let targetEmail = normalizedEmail;

    if (purpose === 'signup') {
      const existingRecord = await OtpModel.findOne({ email: normalizedEmail, purpose: 'signup' }).sort({
        createdAt: -1,
      });
      if (!existingRecord?.payload) {
        return res
          .status(400)
          .json({ message: 'Signup session expired. Please submit your details again.' });
      }
      payload = existingRecord.payload;
      name = payload.firstname || 'there';
    } else if (purpose === 'login') {
      const existingRecord = await OtpModel.findOne({ email: normalizedEmail, purpose: 'login' }).sort({
        createdAt: -1,
      });
      if (!existingRecord) {
        return res
          .status(400)
          .json({ message: 'Login session expired. Please enter your password again.' });
      }
      const user = await findUserByEmail(normalizedEmail);
      if (!user) {
        return res.status(404).json({ message: 'User not found.' });
      }
      targetEmail = user.email;
      name = user.firstname;
    } else if (purpose === 'reset') {
      const user = await findUserByEmail(normalizedEmail);
      if (!user) {
        return res.status(404).json({ message: 'No account found with this email address.' });
      }
      targetEmail = user.email;
      name = user.firstname;
    }

    const result = await issueOtp({
      email: targetEmail,
      purpose,
      name,
      payload,
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message, retryAfter: result.retryAfter });
    }

    return res.status(200).json({
      message: 'A new OTP has been sent to your email.',
      email: result.email,
      expiresIn: result.expiresIn,
      ...(result.previewUrl ? { previewUrl: result.previewUrl } : {}),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Google OAuth Sign-In / Sign-Up (verifies Google ID token and skips OTP)
export const googleAuth = async (req, res) => {
  const { credential } = req.body;
  const googleClientId = process.env.GOOGLE_CLIENT_ID;

  if (!googleClientId) {
    return res.status(500).json({
      message: 'Google OAuth is not configured on the server (missing GOOGLE_CLIENT_ID).',
    });
  }

  if (!credential) {
    return res.status(400).json({ message: 'Google credential token is required.' });
  }

  try {
    const client = new OAuth2Client(googleClientId);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: googleClientId,
    });
    const payload = ticket.getPayload();

    if (!payload?.email || !payload.email_verified) {
      return res.status(400).json({ message: 'Google account email is not verified.' });
    }

    const normalizedEmail = normalizeEmail(payload.email);
    let user = await UserModel.findOne({ googleId: payload.sub });
    if (!user) {
      user = await findUserByEmail(normalizedEmail);
    }

    if (user) {
      let updated = false;
      if (!user.googleId) {
        user.googleId = payload.sub;
        updated = true;
      }
      if (!user.isVerified) {
        user.isVerified = true;
        updated = true;
      }
      if (!user.profilePicture && payload.picture) {
        user.profilePicture = payload.picture;
        updated = true;
      }
      if (updated) {
        await user.save();
      }
    } else {
      const fullNameParts = String(payload.name || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const firstname = payload.given_name || fullNameParts[0] || 'User';
      const lastname =
        payload.family_name ||
        (fullNameParts.length > 1 ? fullNameParts.slice(1).join(' ') : 'Account');

      user = await new UserModel({
        email: normalizedEmail,
        firstname,
        lastname,
        googleId: payload.sub,
        authProvider: 'google',
        profilePicture: payload.picture || '',
        isVerified: true,
      }).save();
    }

    const token = jwt.sign({ email: user.email, id: user._id }, process.env.JWT_KEY);
    return res.status(200).json({ user: stripPassword(user), token });
  } catch (error) {
    console.error('Google OAuth verification failed:', error.message);
    return res.status(401).json({ message: 'Invalid or expired Google credential.' });
  }
};
