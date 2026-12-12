import express from 'express';
import {
  exchangeGoogleOAuthCode,
  handleGoogleOAuthCallback,
  loginUser,
  resendOtp,
  resetPasswordWithOtp,
  sendForgotPasswordOtp,
  sendSignupOtp,
  startGoogleOAuth,
  verifyLoginOtp,
  verifySignupOtp,
} from '../Controllers/AuthController.js';
import { authAttemptLimiter, otpSendLimiter } from '../Middleware/rateLimiter.js';
import { validateBody } from '../Middleware/validate.js';

const router = express.Router();

const signupValidation = validateBody({
  firstname: {
    type: 'string',
    required: true,
    minLength: 1,
    maxLength: 50,
    label: 'First name',
  },
  lastname: {
    type: 'string',
    required: true,
    minLength: 1,
    maxLength: 50,
    label: 'Last name',
  },
  email: {
    type: 'email',
    required: true,
    label: 'Email',
  },
  password: {
    type: 'string',
    required: true,
    trim: false,
    minLength: 6,
    maxLength: 128,
    minLengthMessage: 'Password must be at least 6 characters long.',
    label: 'Password',
  },
});

const otpVerifyValidation = validateBody({
  email: { type: 'email', required: true, label: 'Email' },
  otp: { type: 'otp', required: true, label: 'OTP' },
});

const loginValidation = validateBody({
  email: { type: 'email', required: true, label: 'Email' },
  password: {
    type: 'string',
    required: true,
    trim: false,
    minLength: 1,
    maxLength: 128,
    label: 'Password',
  },
});

const forgotSendValidation = validateBody({
  email: { type: 'email', required: true, label: 'Email' },
});

const forgotResetValidation = validateBody({
  email: { type: 'email', required: true, label: 'Email' },
  otp: { type: 'otp', required: true, label: 'OTP' },
  newPassword: {
    type: 'string',
    required: true,
    trim: false,
    minLength: 6,
    maxLength: 128,
    minLengthMessage: 'New password must be at least 6 characters long.',
    label: 'New password',
  },
});

const resendOtpValidation = validateBody({
  email: { type: 'email', required: true, label: 'Email' },
  purpose: {
    type: 'string',
    required: true,
    enum: ['signup', 'login', 'reset'],
    label: 'OTP purpose',
  },
});

const oauthExchangeValidation = validateBody({
  code: {
    type: 'string',
    required: true,
    minLength: 1,
    maxLength: 256,
    label: 'OAuth exchange code',
  },
});

router.post('/register', otpSendLimiter, signupValidation, sendSignupOtp);
router.post('/signup/send-otp', otpSendLimiter, signupValidation, sendSignupOtp);
router.post('/signup/verify-otp', authAttemptLimiter, otpVerifyValidation, verifySignupOtp);
router.post('/login', otpSendLimiter, loginValidation, loginUser);
router.post('/login/verify-otp', authAttemptLimiter, otpVerifyValidation, verifyLoginOtp);
router.get('/google', startGoogleOAuth);
router.get('/google/callback', handleGoogleOAuthCallback);
router.post(
  '/google/exchange',
  authAttemptLimiter,
  oauthExchangeValidation,
  exchangeGoogleOAuthCode
);
router.post(
  '/forgot-password/send-otp',
  otpSendLimiter,
  forgotSendValidation,
  sendForgotPasswordOtp
);
router.post(
  '/forgot-password/reset',
  authAttemptLimiter,
  forgotResetValidation,
  resetPasswordWithOtp
);
router.post('/resend-otp', otpSendLimiter, resendOtpValidation, resendOtp);

export default router;
