import express from 'express';
import {
  googleAuth,
  loginUser,
  resendOtp,
  resetPasswordWithOtp,
  sendForgotPasswordOtp,
  sendSignupOtp,
  verifyLoginOtp,
  verifySignupOtp,
} from '../Controllers/AuthController.js';

const router = express.Router();

router.post('/register', sendSignupOtp);
router.post('/signup/send-otp', sendSignupOtp);
router.post('/signup/verify-otp', verifySignupOtp);
router.post('/login', loginUser);
router.post('/login/verify-otp', verifyLoginOtp);
router.post('/google', googleAuth);
router.post('/forgot-password/send-otp', sendForgotPasswordOtp);
router.post('/forgot-password/reset', resetPasswordWithOtp);
router.post('/resend-otp', resendOtp);

export default router;
