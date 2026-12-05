import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import {
  confirmPasswordReset,
  googleLogin,
  requestLoginOtp,
  requestPasswordResetOtp,
  requestSignUpOtp,
  resendOtpCode,
  verifyLoginOtp,
  verifySignUpOtp,
} from '../../actions/AuthAction';
import { cn } from '../../utils/clsx';

const RESEND_COOLDOWN_SECONDS = 30;
const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID || '';

const initialFormState = {
  firstname: '',
  lastname: '',
  email: '',
  password: '',
  confirmpass: '',
};

const Auth = () => {
  const dispatch = useDispatch();
  const { loading: reduxLoading } = useSelector((state) => state.authReducer);

  // Modes: 'login' | 'login-otp' | 'signup' | 'signup-otp' | 'forgot' | 'forgot-reset'
  const [mode, setMode] = useState('login');
  const [data, setData] = useState(initialFormState);
  const [otp, setOtp] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const isBusy = submitting || reduxLoading;

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const clearFeedback = () => {
    setErrorMessage('');
    setInfoMessage('');
  };

  const handleChange = (e) => {
    clearFeedback();
    setData({ ...data, [e.target.name]: e.target.value });
  };

  const handleOtpChange = (e) => {
    clearFeedback();
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtp(digitsOnly);
  };

  const getActivePurpose = () => {
    if (mode === 'signup-otp') return 'signup';
    if (mode === 'login-otp') return 'login';
    if (mode === 'forgot-reset') return 'reset';
    return null;
  };

  const switchMode = (nextMode, options = {}) => {
    const { preserveEmail = false, resetFields = true } = options;
    setMode(nextMode);
    clearFeedback();
    setOtp('');
    setPreviewUrl('');
    setNewPassword('');
    setConfirmNewPassword('');
    if (resetFields) {
      setData((prev) => ({
        ...initialFormState,
        email: preserveEmail ? prev.email : '',
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearFeedback();

    if (mode === 'login') {
      setSubmitting(true);
      const res = await dispatch(
        requestLoginOtp({ email: data.email.trim(), password: data.password })
      );
      setSubmitting(false);

      if (!res.ok) {
        setErrorMessage(res.message);
        return;
      }

      setOtpEmail(res.data.email || data.email.trim());
      setPreviewUrl(res.data.previewUrl || '');
      setInfoMessage(res.data.message || 'Verification OTP sent to your email.');
      setOtp('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setMode('login-otp');
      return;
    }

    if (mode === 'login-otp') {
      if (otp.length !== 6) {
        setErrorMessage('Please enter the 6-digit verification code.');
        return;
      }
      setSubmitting(true);
      const res = await dispatch(verifyLoginOtp({ email: otpEmail, otp }));
      setSubmitting(false);
      if (!res.ok) {
        setErrorMessage(res.message);
      }
      return;
    }

    if (mode === 'signup') {
      if (data.password !== data.confirmpass) {
        setErrorMessage('Passwords do not match. Please check and try again.');
        return;
      }
      setSubmitting(true);
      const res = await dispatch(
        requestSignUpOtp({
          firstname: data.firstname.trim(),
          lastname: data.lastname.trim(),
          email: data.email.trim(),
          password: data.password,
        })
      );
      setSubmitting(false);

      if (!res.ok) {
        setErrorMessage(res.message);
        return;
      }

      setOtpEmail(res.data.email || data.email.trim());
      setPreviewUrl(res.data.previewUrl || '');
      setInfoMessage(res.data.message || 'Verification OTP sent to your email.');
      setOtp('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setMode('signup-otp');
      return;
    }

    if (mode === 'signup-otp') {
      if (otp.length !== 6) {
        setErrorMessage('Please enter the 6-digit verification code.');
        return;
      }
      setSubmitting(true);
      const res = await dispatch(verifySignUpOtp({ email: otpEmail, otp }));
      setSubmitting(false);
      if (!res.ok) {
        setErrorMessage(res.message);
      }
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      const res = await dispatch(requestPasswordResetOtp({ email: data.email.trim() }));
      setSubmitting(false);

      if (!res.ok) {
        setErrorMessage(res.message);
        return;
      }

      setOtpEmail(res.data.email || data.email.trim());
      setPreviewUrl(res.data.previewUrl || '');
      setInfoMessage(res.data.message || 'Password reset OTP sent to your email.');
      setOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setMode('forgot-reset');
      return;
    }

    if (mode === 'forgot-reset') {
      if (otp.length !== 6) {
        setErrorMessage('Please enter the 6-digit verification code.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setErrorMessage('New passwords do not match. Please check and try again.');
        return;
      }
      setSubmitting(true);
      const res = await dispatch(
        confirmPasswordReset({
          email: otpEmail,
          otp,
          newPassword,
        })
      );
      setSubmitting(false);

      if (!res.ok) {
        setErrorMessage(res.message);
        return;
      }

      const resetSuccessMsg =
        res.data.message || 'Password reset successful. Please log in with your new password.';
      setMode('login');
      setOtp('');
      setPreviewUrl('');
      setNewPassword('');
      setConfirmNewPassword('');
      setData({ ...initialFormState, email: otpEmail });
      setErrorMessage('');
      setInfoMessage(resetSuccessMsg);
    }
  };

  const handleResendOtp = async () => {
    const purpose = getActivePurpose();
    if (!purpose || cooldown > 0 || isBusy) return;

    clearFeedback();
    setSubmitting(true);
    const res = await dispatch(resendOtpCode({ email: otpEmail, purpose }));
    setSubmitting(false);

    if (!res.ok) {
      setErrorMessage(res.message);
      return;
    }

    setPreviewUrl(res.data.previewUrl || '');
    setInfoMessage(res.data.message || 'A new OTP has been sent to your email.');
    setCooldown(RESEND_COOLDOWN_SECONDS);
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    clearFeedback();
    if (!credentialResponse?.credential) {
      setErrorMessage('Google sign-in did not return a valid credential.');
      return;
    }
    setSubmitting(true);
    const res = await dispatch(googleLogin(credentialResponse.credential));
    setSubmitting(false);
    if (!res.ok) {
      setErrorMessage(res.message);
    }
  };

  const handleGoogleError = () => {
    clearFeedback();
    setErrorMessage('Google sign-in was cancelled or failed. Please try again.');
  };

  const fieldClass =
    'w-full rounded-lg border border-fbBorder bg-white px-4 py-3 text-[15px] text-fbText placeholder:text-fbSubtle outline-none focus:border-fbBlue focus:ring-2 focus:ring-fbBlue/20 transition';

  const isOtpStep = mode === 'login-otp' || mode === 'signup-otp' || mode === 'forgot-reset';

  const submitLabel = (() => {
    if (isBusy) return 'Please wait...';
    switch (mode) {
      case 'login':
        return 'Log In';
      case 'login-otp':
        return 'Verify & Log In';
      case 'signup':
        return 'Sign Up';
      case 'signup-otp':
        return 'Verify & Create Account';
      case 'forgot':
        return 'Send Reset OTP';
      case 'forgot-reset':
        return 'Reset Password';
      default:
        return 'Continue';
    }
  })();

  return (
    <div className="min-h-screen bg-fbBg flex items-center justify-center px-4 py-10">
      <div className="max-w-[980px] w-full flex flex-col lg:flex-row items-center justify-between gap-10 lg:gap-16">
        {/* Left Hero */}
        <div className="flex flex-col items-center lg:items-start text-center lg:text-left max-w-[480px]">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-2xl bg-fb-brand flex items-center justify-center text-white font-extrabold text-3xl shadow-fb-md">
              S
            </div>
            <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-fbBlue">
              SocialBook
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-fbText mb-2">Welcome !</h1>
          <p className="text-lg sm:text-2xl text-fbText/90 leading-snug font-normal">
            Connect with friends and the world around you on SocialBook.
          </p>
        </div>

        {/* Right Auth Card */}
        <div className="w-full max-w-[400px]">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-xl shadow-fb-lg p-5 sm:p-6 flex flex-col gap-3.5 border border-black/[0.04]"
          >
            {isOtpStep && (
              <div className="text-center pb-1">
                <h2 className="text-lg font-bold text-fbText">
                  {mode === 'signup-otp'
                    ? 'Verify your email'
                    : mode === 'login-otp'
                      ? 'Two-step verification'
                      : 'Reset your password'}
                </h2>
                <p className="text-xs text-fbMuted mt-1">
                  Enter the 6-digit OTP sent to{' '}
                  <span className="font-semibold text-fbText">{otpEmail}</span>
                </p>
              </div>
            )}

            {mode === 'forgot' && (
              <div className="text-center pb-1">
                <h2 className="text-lg font-bold text-fbText">Forgot password?</h2>
                <p className="text-xs text-fbMuted mt-1">
                  Enter your email address and we&apos;ll send you a 6-digit OTP to reset your
                  password.
                </p>
              </div>
            )}

            {mode === 'signup' && (
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="First name"
                  name="firstname"
                  className={fieldClass}
                  onChange={handleChange}
                  value={data.firstname}
                  required
                />
                <input
                  type="text"
                  placeholder="Last name"
                  name="lastname"
                  className={fieldClass}
                  onChange={handleChange}
                  value={data.lastname}
                  required
                />
              </div>
            )}

            {(mode === 'login' || mode === 'signup' || mode === 'forgot') && (
              <input
                type="email"
                placeholder="Email address"
                name="email"
                className={fieldClass}
                onChange={handleChange}
                value={data.email}
                required
              />
            )}

            {(mode === 'login' || mode === 'signup') && (
              <input
                type="password"
                placeholder="Password"
                name="password"
                className={fieldClass}
                onChange={handleChange}
                value={data.password}
                required
              />
            )}

            {mode === 'signup' && (
              <input
                type="password"
                placeholder="Confirm password"
                name="confirmpass"
                className={fieldClass}
                onChange={handleChange}
                value={data.confirmpass}
                required
              />
            )}

            {isOtpStep && (
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Enter 6-digit OTP"
                name="otp"
                maxLength={6}
                className={cn(fieldClass, 'text-center text-xl font-bold tracking-[0.35em]')}
                onChange={handleOtpChange}
                value={otp}
                required
              />
            )}

            {mode === 'forgot-reset' && (
              <>
                <input
                  type="password"
                  placeholder="New password"
                  name="newPassword"
                  className={fieldClass}
                  onChange={(e) => {
                    clearFeedback();
                    setNewPassword(e.target.value);
                  }}
                  value={newPassword}
                  required
                />
                <input
                  type="password"
                  placeholder="Confirm new password"
                  name="confirmNewPassword"
                  className={fieldClass}
                  onChange={(e) => {
                    clearFeedback();
                    setConfirmNewPassword(e.target.value);
                  }}
                  value={confirmNewPassword}
                  required
                />
              </>
            )}

            {infoMessage && (
              <p className="text-xs font-medium text-[#1F7A3E] bg-[#E7F6EC] rounded-lg px-3 py-2">
                {infoMessage}
              </p>
            )}

            {previewUrl && (
              <div className="text-xs bg-fbBlueLight text-fbText rounded-lg px-3 py-2 border border-fbBlue/20">
                Dev test inbox:{' '}
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-fbBlue underline"
                >
                  View OTP email in Ethereal
                </a>
              </div>
            )}

            {errorMessage && (
              <p className="text-xs font-medium text-[#E41E3F] bg-[#E41E3F]/10 rounded-lg px-3 py-2">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className={cn(
                'w-full py-3 rounded-lg bg-fbBlue hover:bg-fbBlueHover text-white font-bold text-lg transition cursor-pointer disabled:opacity-60'
              )}
            >
              {submitLabel}
            </button>

            {mode === 'login' && (
              <button
                type="button"
                onClick={() => switchMode('forgot', { preserveEmail: true })}
                className="text-sm font-medium text-fbBlue hover:underline text-center cursor-pointer"
              >
                Forgot password?
              </button>
            )}

            {isOtpStep && (
              <div className="flex items-center justify-between text-xs px-1 pt-0.5">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={cooldown > 0 || isBusy}
                  className="font-semibold text-fbBlue hover:underline disabled:text-fbSubtle disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                >
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    mode === 'signup-otp'
                      ? switchMode('signup', { resetFields: false })
                      : switchMode('login', { preserveEmail: true })
                  }
                  className="font-medium text-fbMuted hover:text-fbText hover:underline cursor-pointer"
                >
                  {mode === 'signup-otp' ? 'Edit signup details' : 'Back to Log In'}
                </button>
              </div>
            )}

            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => switchMode('login', { preserveEmail: true })}
                className="text-sm font-medium text-fbMuted hover:text-fbText hover:underline text-center cursor-pointer"
              >
                Back to Log In
              </button>
            )}

            {(mode === 'login' || mode === 'signup') && (
              <>
                <div className="flex items-center gap-3 my-1">
                  <div className="flex-1 h-px bg-fbDivider" />
                  <span className="text-xs text-fbMuted uppercase font-medium">or</span>
                  <div className="flex-1 h-px bg-fbDivider" />
                </div>

                {GOOGLE_CLIENT_ID ? (
                  <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
                    <div className="flex justify-center w-full">
                      <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={handleGoogleError}
                        theme="outline"
                        size="large"
                        text="continue_with"
                        shape="rectangular"
                        width="350"
                      />
                    </div>
                  </GoogleOAuthProvider>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setErrorMessage(
                        'Google OAuth is not configured yet. Set REACT_APP_GOOGLE_CLIENT_ID in client/.env and GOOGLE_CLIENT_ID in Server/.env.'
                      )
                    }
                    className="w-full py-2.5 px-4 rounded-lg border border-fbBorder bg-white hover:bg-fbBg text-fbText font-medium text-[15px] flex items-center justify-center gap-2.5 transition cursor-pointer"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    Continue with Google
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
                  className="mx-auto mt-1 px-6 py-2.5 rounded-lg bg-fbGreen hover:bg-fbGreenHover text-white font-bold text-[15px] transition cursor-pointer"
                >
                  {mode === 'signup'
                    ? 'Already have an account? Log In'
                    : 'Create new account'}
                </button>
              </>
            )}
          </form>

          <p className="text-xs text-center text-fbMuted mt-5">
            <span className="font-semibold text-fbText">Share moments</span>, message friends
            live, and stay connected.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
