import * as AuthApi from '../api/AuthRequest.js';

const getErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  if (typeof data === 'string' && data.trim()) return data;
  if (data?.message) return data.message;
  return fallback;
};

export const requestLoginOtp = (formData) => async () => {
  try {
    const { data } = await AuthApi.logIn(formData);
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      message: getErrorMessage(error, 'Unable to verify credentials. Please try again.'),
    };
  }
};

export const verifyLoginOtp = (payload) => async (dispatch) => {
  dispatch({ type: 'AUTH_START' });
  try {
    const { data } = await AuthApi.verifyLoginOtp(payload);
    dispatch({ type: 'AUTH_SUCCESS', data });
    return { ok: true, data };
  } catch (error) {
    dispatch({ type: 'AUTH_FAIL' });
    return {
      ok: false,
      message: getErrorMessage(error, 'Invalid or expired OTP. Please try again.'),
    };
  }
};

export const requestSignUpOtp = (formData) => async () => {
  try {
    const { data } = await AuthApi.signUp(formData);
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      message: getErrorMessage(error, 'Unable to start registration. Please try again.'),
    };
  }
};

export const verifySignUpOtp = (payload) => async (dispatch) => {
  dispatch({ type: 'AUTH_START' });
  try {
    const { data } = await AuthApi.verifySignUpOtp(payload);
    dispatch({ type: 'AUTH_SUCCESS', data });
    return { ok: true, data };
  } catch (error) {
    dispatch({ type: 'AUTH_FAIL' });
    return {
      ok: false,
      message: getErrorMessage(error, 'Invalid or expired OTP. Please try again.'),
    };
  }
};

export const requestPasswordResetOtp = (payload) => async () => {
  try {
    const { data } = await AuthApi.sendForgotPasswordOtp(payload);
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      message: getErrorMessage(error, 'Unable to send reset OTP. Please try again.'),
    };
  }
};

export const confirmPasswordReset = (payload) => async () => {
  try {
    const { data } = await AuthApi.resetPasswordWithOtp(payload);
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      message: getErrorMessage(error, 'Failed to reset password. Please check your OTP.'),
    };
  }
};

export const resendOtpCode = (payload) => async () => {
  try {
    const { data } = await AuthApi.resendOtp(payload);
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      message: getErrorMessage(error, 'Failed to resend OTP. Please wait and try again.'),
    };
  }
};

export const completeGoogleOAuth = (code) => async (dispatch) => {
  dispatch({ type: 'AUTH_START' });
  try {
    const { data } = await AuthApi.exchangeGoogleOAuthCode(code);
    dispatch({ type: 'AUTH_SUCCESS', data });
    return { ok: true, data };
  } catch (error) {
    dispatch({ type: 'AUTH_FAIL' });
    return {
      ok: false,
      message: getErrorMessage(error, 'Google OAuth sign-in failed. Please try again.'),
    };
  }
};

export const logOut = () => async (dispatch) => {
  dispatch({ type: 'LOG_OUT' });
};
