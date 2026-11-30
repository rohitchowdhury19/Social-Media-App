import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { logIn, signUp } from '../../actions/AuthAction';
import { cn } from '../../utils/clsx';

const Auth = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const dispatch = useDispatch();
  const { loading, error } = useSelector((state) => state.authReducer);

  const [data, setData] = useState({
    firstname: '',
    lastname: '',
    email: '',
    password: '',
    confirmpass: '',
  });
  const [confirmPass, setConfirmPass] = useState(true);

  const handleChange = (e) => {
    setConfirmPass(true);
    setData({ ...data, [e.target.name]: e.target.value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (isSignUp) {
      if (data.password !== data.confirmpass) {
        setConfirmPass(false);
        return;
      }
      dispatch(signUp(data));
    } else {
      dispatch(logIn(data));
    }
  };

  const toggleMode = () => {
    setIsSignUp((prev) => !prev);
    setConfirmPass(true);
    setData({
      firstname: '',
      lastname: '',
      email: '',
      password: '',
      confirmpass: '',
    });
  };

  const fieldClass =
    'w-full rounded-lg border border-fbBorder bg-white px-4 py-3 text-[15px] text-fbText placeholder:text-fbSubtle outline-none focus:border-fbBlue focus:ring-2 focus:ring-fbBlue/20 transition';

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
            {isSignUp && (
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

            <input
              type="email"
              placeholder="Email address"
              name="email"
              className={fieldClass}
              onChange={handleChange}
              value={data.email}
              required
            />

            <input
              type="password"
              placeholder="Password"
              name="password"
              className={fieldClass}
              onChange={handleChange}
              value={data.password}
              required
            />

            {isSignUp && (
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

            {!confirmPass && (
              <p className="text-xs font-medium text-[#E41E3F] px-1">
                Passwords do not match. Please check and try again.
              </p>
            )}

            {error && (
              <p className="text-xs font-medium text-[#E41E3F] bg-[#E41E3F]/10 rounded-lg px-3 py-2">
                Authentication failed. Please check your credentials and try again.
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className={cn(
                'w-full py-3 rounded-lg bg-fbBlue hover:bg-fbBlueHover text-white font-bold text-lg transition cursor-pointer disabled:opacity-60'
              )}
            >
              {loading ? 'Please wait...' : isSignUp ? 'Sign Up' : 'Log In'}
            </button>

            <div className="flex items-center gap-3 my-1">
              <div className="flex-1 h-px bg-fbDivider" />
              <span className="text-xs text-fbMuted uppercase font-medium">or</span>
              <div className="flex-1 h-px bg-fbDivider" />
            </div>

            <button
              type="button"
              onClick={toggleMode}
              className="mx-auto px-6 py-2.5 rounded-lg bg-fbGreen hover:bg-fbGreenHover text-white font-bold text-[15px] transition cursor-pointer"
            >
              {isSignUp ? 'Already have an account? Log In' : 'Create new account'}
            </button>
          </form>

          <p className="text-xs text-center text-fbMuted mt-5">
            <span className="font-semibold text-fbText">Share moments</span>, message friends live, and stay connected.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
