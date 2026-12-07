import axios from 'axios';
import { attachApiLogger } from '../utils/logger';

export const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:4000';
export const GOOGLE_OAUTH_URL = `${API_BASE_URL}/auth/google`;

const API = attachApiLogger(axios.create({ baseURL: API_BASE_URL }), 'api:auth');

export const logIn = (formData) => API.post('/auth/login', formData);

export const verifyLoginOtp = (payload) => API.post('/auth/login/verify-otp', payload);

export const exchangeGoogleOAuthCode = (code) => API.post('/auth/google/exchange', { code });

export const signUp = (formData) => API.post('/auth/signup/send-otp', formData);

export const verifySignUpOtp = (payload) => API.post('/auth/signup/verify-otp', payload);

export const sendForgotPasswordOtp = (payload) =>
  API.post('/auth/forgot-password/send-otp', payload);

export const resetPasswordWithOtp = (payload) =>
  API.post('/auth/forgot-password/reset', payload);

export const resendOtp = (payload) => API.post('/auth/resend-otp', payload);
