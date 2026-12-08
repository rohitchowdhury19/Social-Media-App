import nodemailer from 'nodemailer';
import { createLogger } from './logger.js';

const logger = createLogger('mailer');
let cachedEtherealPromise = null;

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getPurposeCopy = (purpose) => {
  switch (purpose) {
    case 'signup':
      return {
        subject: 'Verify your Funstagram account',
        heading: 'Welcome to Funstagram!',
        intro: 'Use the one-time verification code below to complete your account registration.',
      };
    case 'login':
      return {
        subject: 'Your Funstagram login verification code',
        heading: 'Two-Step Login Verification',
        intro: 'Enter the one-time verification code below to finish signing in to your account.',
      };
    case 'reset':
      return {
        subject: 'Reset your Funstagram password',
        heading: 'Password Reset Request',
        intro: 'Use the one-time verification code below to reset your Funstagram password.',
      };
    default:
      return {
        subject: 'Your Funstagram verification code',
        heading: 'Verification Code',
        intro: 'Use the one-time verification code below to continue.',
      };
  }
};

const createConfiguredTransporter = () => {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASS,
    EMAIL_SERVICE,
    EMAIL_USER,
    EMAIL_PASS,
  } = process.env;

  if (SMTP_HOST) {
    const user = SMTP_USER || EMAIL_USER;
    const pass = SMTP_PASS || EMAIL_PASS;
    return {
      transporter: nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT) || 587,
        secure: SMTP_SECURE === 'true',
        ...(user && pass ? { auth: { user, pass } } : {}),
      }),
      defaultFrom: process.env.EMAIL_FROM || user || 'no-reply@funstagram.local',
      isTestAccount: false,
    };
  }

  if (EMAIL_USER && EMAIL_PASS) {
    return {
      transporter: nodemailer.createTransport({
        service: EMAIL_SERVICE || 'gmail',
        auth: {
          user: EMAIL_USER,
          pass: EMAIL_PASS,
        },
      }),
      defaultFrom: process.env.EMAIL_FROM || EMAIL_USER,
      isTestAccount: false,
    };
  }

  return null;
};

const getEtherealTransporter = async () => {
  if (!cachedEtherealPromise) {
    cachedEtherealPromise = nodemailer
      .createTestAccount()
      .then((testAccount) => ({
        transporter: nodemailer.createTransport({
          host: testAccount.smtp.host,
          port: testAccount.smtp.port,
          secure: testAccount.smtp.secure,
          auth: {
            user: testAccount.user,
            pass: testAccount.pass,
          },
        }),
        defaultFrom: process.env.EMAIL_FROM || `Funstagram <${testAccount.user}>`,
        isTestAccount: true,
      }))
      .catch((error) => {
        cachedEtherealPromise = null;
        throw error;
      });
  }

  return cachedEtherealPromise;
};

/**
 * Send a 6-digit OTP email using configured SMTP/Gmail or Ethereal fallback in dev.
 */
export const sendOtpEmail = async ({ to, otp, purpose, name = 'there', expiryMinutes = 10 }) => {
  const configured = createConfiguredTransporter();
  let transportContext = configured;

  if (!transportContext) {
    try {
      transportContext = await getEtherealTransporter();
    } catch (error) {
      logger.warn('SMTP not configured and Ethereal test account unavailable; falling back to local console transport', {
        error: error.message,
      });
      transportContext = {
        transporter: nodemailer.createTransport({ jsonTransport: true }),
        defaultFrom: process.env.EMAIL_FROM || 'Funstagram <no-reply@funstagram.local>',
        isTestAccount: true,
        isJsonFallback: true,
      };
    }
  }

  const { subject, heading, intro } = getPurposeCopy(purpose);
  const safeName = escapeHtml(name || 'there');
  const safeOtp = escapeHtml(otp);

  const text = [
    `Hi ${name || 'there'},`,
    '',
    intro,
    '',
    `Your verification code: ${otp}`,
    `This code expires in ${expiryMinutes} minutes.`,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f0f2f5; padding: 32px 16px; color: #050505;">
      <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 32px; box-shadow: 0 2px 12px rgba(0,0,0,0.08);">
        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 20px;">
          <span style="display: inline-block; width: 34px; height: 34px; line-height: 34px; text-align: center; border-radius: 8px; background: #1877F2; background-image: linear-gradient(135deg, #1877F2 0%, #0C57C4 100%); color: #ffffff; font-weight: 800; font-size: 20px;">F</span>
          <span style="font-size: 22px; font-weight: 800; color: #1877F2;">Funstagram</span>
        </div>
        <h2 style="margin: 0 0 12px; font-size: 20px; color: #050505;">${heading}</h2>
        <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.5; color: #65676b;">
          Hi ${safeName},<br/><br/>
          ${intro}
        </p>
        <div style="background: #e7f3ff; border: 1px solid #bcd9ff; border-radius: 10px; padding: 18px; text-align: center; margin-bottom: 20px;">
          <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 1.2px; color: #1877F2; font-weight: 700; margin-bottom: 6px;">
            Verification Code
          </div>
          <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #050505;">
            ${safeOtp}
          </div>
        </div>
        <p style="margin: 0 0 8px; font-size: 13px; color: #65676b;">
          This code expires in <strong>${expiryMinutes} minutes</strong>.
        </p>
        <p style="margin: 0; font-size: 13px; color: #8a8d91;">
          If you didn't request this code, you can safely ignore this email.
        </p>
      </div>
    </div>
  `;

  const info = await transportContext.transporter.sendMail({
    from: transportContext.defaultFrom,
    to,
    subject,
    text,
    html,
  });

  const previewUrl = transportContext.isTestAccount
    ? nodemailer.getTestMessageUrl(info) || null
    : null;

  if (previewUrl) {
    logger.info('Preview OTP email generated', { to, purpose, previewUrl });
  } else if (transportContext.isJsonFallback) {
    logger.info(`Local OTP email (${purpose}) for ${to}: ${otp}`);
  }

  return {
    messageId: info.messageId,
    previewUrl,
    isTestAccount: transportContext.isTestAccount,
  };
};
