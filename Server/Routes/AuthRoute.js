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

const router = express.Router();

router.post('/register', otpSendLimiter, sendSignupOtp);
router.post('/signup/send-otp', otpSendLimiter, sendSignupOtp);
router.post('/signup/verify-otp', authAttemptLimiter, verifySignupOtp);
router.post('/login', otpSendLimiter, loginUser);
router.post('/login/verify-otp', authAttemptLimiter, verifyLoginOtp);
router.get('/google', startGoogleOAuth);
router.get('/google/callback', handleGoogleOAuthCallback);
router.post('/google/exchange', authAttemptLimiter, exchangeGoogleOAuthCode);
router.post('/forgot-password/send-otp', otpSendLimiter, sendForgotPasswordOtp);
router.post('/forgot-password/reset', authAttemptLimiter, resetPasswordWithOtp);
router.post('/resend-otp', otpSendLimiter, resendOtp);

export default router;
