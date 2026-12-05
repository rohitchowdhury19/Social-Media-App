import axios from 'axios';

const API = axios.create({ baseURL: 'http://localhost:4000' });

export const logIn = (formData) => API.post('/auth/login', formData);

export const verifyLoginOtp = (payload) => API.post('/auth/login/verify-otp', payload);

export const googleAuth = (payload) => API.post('/auth/google', payload);

export const signUp = (formData) => API.post('/auth/signup/send-otp', formData);

export const verifySignUpOtp = (payload) => API.post('/auth/signup/verify-otp', payload);

export const sendForgotPasswordOtp = (payload) =>
  API.post('/auth/forgot-password/send-otp', payload);

export const resetPasswordWithOtp = (payload) =>
  API.post('/auth/forgot-password/reset', payload);

export const resendOtp = (payload) => API.post('/auth/resend-otp', payload);
