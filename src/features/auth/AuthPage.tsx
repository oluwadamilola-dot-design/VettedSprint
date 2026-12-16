import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  AlertCircle,
  ChevronDown,
  FileCheck2,
  Compass,
  ShieldCheck,
} from 'lucide-react';
import { useAuthSession } from '../../app/providers';
import { BrandLogo } from '../../components/BrandLogo';
import { ALL_TRACKS, saveCandidateTracks } from '../../utils/candidateTracks';
import {
  verifyEmailOtp,
  resendVerificationOtp,
  loginAccount,
  registerAccount,
  forgotPassword,
  resetAccountPassword,
  extractAccessToken,
  extractRefreshToken,
  extractAuthUser,
  setAccessToken,
  setRefreshToken,
} from '../../services/authApi';
import { AuthApiError } from '../../types/auth';

type AuthScreen =
  | 'signin'
  | 'signup'
  | 'verify-email'
  | 'forgot'
  | 'check-email'
  | 'reset';

export function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { loginAs } = useAuthSession();

  function getInitialScreen(): AuthScreen {
    if (location.pathname === '/signup') return 'signup';
    if (location.pathname === '/forgot-password') return 'forgot';
    if (location.pathname === '/reset-password') return 'reset';
    return 'signin';
  }

  const [screen, setScreen] = useState<AuthScreen>(getInitialScreen);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [track, setTrack] = useState<string>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [agreedToPledge, setAgreedToPledge] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [resentNotice, setResentNotice] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResendingOtp, setIsResendingOtp] = useState(false);

  const activeScreen: AuthScreen =
    location.pathname === '/signup' && screen === 'signin'
      ? 'signup'
      : location.pathname === '/login' && screen === 'signup'
        ? 'signin'
        : screen;

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const queryEmail = searchParams.get('email');
    const queryCode = searchParams.get('code') || searchParams.get('token');
    if (queryEmail && !email) {
      setEmail(queryEmail);
    }
    if (queryCode && !resetCode) {
      setResetCode(queryCode);
    }
  }, [location.search, email, resetCode]);

  function switchScreen(next: AuthScreen, path?: string) {
    setError('');
    setStatusNotice('');
    setResentNotice(false);
    setScreen(next);
    if (path && location.pathname !== path) {
      navigate(path);
    }
  }

  function completeCandidateSession(
    displayName: string,
    userEmail: string,
    accessToken?: string,
    refreshToken?: string,
    selectedTrack?: string,
  ) {
    const cleanEmail = userEmail.trim();
    const cleanName =
      displayName.trim() || (cleanEmail ? cleanEmail.split('@')[0] : 'Candidate');

    if (accessToken) {
      setAccessToken(accessToken);
    }
    if (refreshToken) {
      setRefreshToken(refreshToken);
    }

    localStorage.setItem(
      'vettedsprint_auth',
      JSON.stringify({
        email: cleanEmail,
        name: cleanName,
        track: selectedTrack || track || '',
        role: 'candidate',
        rememberMe,
        authenticatedAt: new Date().toISOString(),
      }),
    );

    loginAs('candidate', cleanName);
    navigate('/candidate/dashboard');
  }

  function handleAuthError(
    err: unknown,
    options?: { allowUnverifiedPrompt?: boolean },
  ) {
    if (err instanceof AuthApiError) {
      if (err.status === 429 || err.code === 'AUTH_RATE_LIMIT_EXCEEDED') {
        setError(
          'Too many sign-in or verification attempts. Please wait a moment and try again.',
        );
        return;
      }

      if (
        options?.allowUnverifiedPrompt &&
        (err.status === 403 || err.code === 'EMAIL_NOT_VERIFIED')
      ) {
        setOtpCode('');
        setResentNotice(false);
        setScreen('verify-email');
        setStatusNotice(
          'Your email is not verified yet. Enter the verification code sent to your inbox and your password to activate your account.',
        );
        setError('');
        return;
      }

      setError(err.message);
      return;
    }

    setError(
      'Unable to reach the server. Please check your connection and try again.',
    );
  }

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');
    setStatusNotice('');

    if (!email.trim() || !password.trim() || password.length < 6) {
      setError('Incorrect email or password. Try again or reset your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loginAccount({
        email: email.trim(),
        password,
      });

      const returnedUser = extractAuthUser(response);
      const token = extractAccessToken(response);
      const refresh = extractRefreshToken(response);
      const displayName =
        returnedUser?.name ||
        returnedUser?.full_name ||
        email.split('@')[0] ||
        'Candidate';

      completeCandidateSession(
        displayName,
        returnedUser?.email || email.trim(),
        token,
        refresh,
      );
    } catch (err) {
      handleAuthError(err, { allowUnverifiedPrompt: true });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSignUp(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');
    setStatusNotice('');

    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!track.trim()) {
      setError('Please select a track.');
      return;
    }
    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (!agreedToPledge) {
      setError(
        "Please agree to VettedSprint's assessment integrity pledge and privacy policy.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const savedTracks = saveCandidateTracks([track]);
      localStorage.setItem(
        'vettedsprint_pending_candidate',
        JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          track: savedTracks[0],
          tracks: savedTracks,
        }),
      );

      const response = await registerAccount({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      });

      const emailSent = Boolean(
        response.verification_email_sent ??
          response.verificationEmailSent ??
          response.data?.verification_email_sent ??
          response.data?.verificationEmailSent,
      );

      if (!emailSent) {
        setOtpCode('');
        setResentNotice(false);
        setScreen('verify-email');
        setStatusNotice(
          'Account created. Enter your verification code and password below to verify your email.',
        );
      } else {
        const loginRes = await loginAccount({
          email: email.trim(),
          password,
        });
        const loggedInUser = extractAuthUser(loginRes);
        const token = extractAccessToken(loginRes);
        const refresh = extractRefreshToken(loginRes);
        const displayName =
          loggedInUser?.name || loggedInUser?.full_name || fullName.trim();
        completeCandidateSession(
          displayName,
          email.trim(),
          token,
          refresh,
          savedTracks[0],
        );
      }
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyEmail(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!otpCode.trim()) {
      setError('Please enter the verification code sent to your email.');
      return;
    }
    if (!password || password.length < 12) {
      setError(
        'Please enter your account password (at least 12 characters) to verify.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await verifyEmailOtp({
        email: email.trim(),
        code: otpCode.trim(),
        password,
      });

      const loginRes = await loginAccount({
        email: email.trim(),
        password,
      });

      const loggedInUser = extractAuthUser(loginRes);
      const token = extractAccessToken(loginRes);
      const refresh = extractRefreshToken(loginRes);
      const displayName =
        loggedInUser?.name ||
        loggedInUser?.full_name ||
        fullName.trim() ||
        email.split('@')[0] ||
        'Candidate';

      completeCandidateSession(displayName, email.trim(), token, refresh);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendOtp() {
    if (isResendingOtp) return;

    setError('');
    setResentNotice(false);

    if (!email.trim()) {
      setError('Please enter your email address to resend the code.');
      return;
    }

    setIsResendingOtp(true);
    try {
      await resendVerificationOtp({ email: email.trim() });
      setResentNotice(true);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsResendingOtp(false);
    }
  }

  async function handleSendResetLink(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');
    setResentNotice(false);

    if (!email.trim()) {
      setError('Please enter the email address associated with your account.');
      return;
    }

    setIsSubmitting(true);
    try {
      await forgotPassword({ email: email.trim() });
      setScreen('check-email');
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendResetCode() {
    if (isResendingOtp) return;

    setError('');
    setResentNotice(false);

    if (!email.trim()) {
      setError('Please enter the email address associated with your account.');
      return;
    }

    setIsResendingOtp(true);
    try {
      await forgotPassword({ email: email.trim() });
      setResentNotice(true);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsResendingOtp(false);
    }
  }

  async function handleUpdatePassword(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!resetCode.trim()) {
      setError('Please enter the password reset code sent to your email.');
      return;
    }
    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    setIsSubmitting(true);
    try {
      await resetAccountPassword({
        email: email.trim(),
        code: resetCode.trim(),
        new_password: password,
      });

      setPassword('');
      setConfirmPassword('');
      setResetCode('');
      switchScreen('signin', '/login');
      setStatusNotice('Password reset successful. Please log in again.');
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  const isSignUpScreen =
    activeScreen === 'signup' || activeScreen === 'verify-email';
  const isCheckEmailScreen = activeScreen === 'check-email';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F4F8F7] text-[#0F172A]">
      {/* Top Navbar */}
      <header className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <BrandLogo to="/" />

          {isCheckEmailScreen || activeScreen === 'forgot' ? (
            <button
              type="button"
              onClick={() => switchScreen('signin', '/login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign in
            </button>
          ) : (
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to overview
            </Link>
          )}
        </div>
      </header>

      {/* Main Centered Split Layout */}
      <main className="mx-auto flex min-h-[calc(100vh-57px)] max-w-5xl items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left Photo Card with Floating Bottom Pill (Hidden on Mobile) */}
          <div className="hidden lg:col-span-6 lg:block">
            <div className="relative overflow-hidden rounded-2xl bg-slate-200 shadow-sm">
              {isSignUpScreen ? (
                <>
                  <img
                    src="https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=900&q=80"
                    alt="Candidate working on a micro-sprint"
                    className="h-[460px] w-full object-cover object-center"
                  />
                  <div className="absolute right-3.5 bottom-3.5 left-3.5 flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-md">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F4F2] text-[#0B7B71]">
                        <Compass className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-[#0F172A]">
                          Prove Your Craft in 3–7 Days
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Real work simulations · Global interviews
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#0B7B71] px-3 py-1 text-[10px] font-semibold text-white">
                      Verified
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <img
                    src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=900&q=80"
                    alt="Candidate completing API Rate-Limiter Sprint"
                    className="h-[460px] w-full object-cover object-center"
                  />
                  <div className="absolute right-3.5 bottom-3.5 left-3.5 flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 shadow-md">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E6F4F2] text-[#0B7B71]">
                        <FileCheck2 className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-[#0F172A]">
                          API Rate-Limiter Sprint
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Completed in 4 days · Integrity verified
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#0B7B71] px-3 py-1 text-[10px] font-semibold text-white">
                      94/100
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Form / Action Card */}
          <div className="lg:col-span-6">
            {/* SCREEN 1: SIGN IN */}
            {activeScreen === 'signin' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
                {error ? (
                  <div className="mb-5 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50/70 px-3.5 py-2.5 text-xs text-[#0F172A]">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>{error}</span>
                  </div>
                ) : (
                  <div className="mb-5">
                    <span className="inline-block rounded-full bg-[#0B7B71] px-3 py-1 text-[10px] font-semibold text-white">
                      Candidate portal
                    </span>
                    <h1 className="mt-3 text-xl font-bold text-[#0F172A]">
                      Sign in to your workspace
                    </h1>
                    <p className="mt-1 text-xs text-slate-500">
                      Continue your active 3–7 day micro-sprint or view verified scores.
                    </p>
                    {statusNotice && (
                      <p className="mt-2 text-[11px] font-medium text-[#0B7B71]">
                        {statusNotice}
                      </p>
                    )}
                  </div>
                )}

                <form
                  onSubmit={handleSignIn}
                  autoComplete="off"
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="signin-email"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Email address
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="signin-email"
                        type="email"
                        autoComplete="off"
                        placeholder="johndoe@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`w-full rounded-[6px] border bg-[#F1F3F5] py-2.5 pr-3.5 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none ${
                          error
                            ? 'border-red-300 focus:border-red-500'
                            : 'border-slate-200 focus:border-[#0B7B71]'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signin-password"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="signin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="At least 12 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={`w-full rounded-[6px] border bg-[#F1F3F5] py-2.5 pr-10 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none ${
                          error
                            ? 'border-red-300 focus:border-red-500'
                            : 'border-slate-200 focus:border-[#0B7B71]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev: boolean) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      At least 12 characters.
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-400 text-[#0B7B71] focus:ring-[#0B7B71]"
                      />
                      Remember me
                    </label>

                    <button
                      type="button"
                      onClick={() => switchScreen('forgot', '/forgot-password')}
                      className="text-xs font-medium text-[#0F172A] hover:text-[#0B7B71]"
                    >
                      Forgot Password?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-[6px] bg-[#0B7B71] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Signing in...' : 'Sign in to workspace'}
                  </button>
                </form>

                <div className="mt-5 space-y-1 text-center">
                  <p className="text-[11px] text-slate-600">
                    New to vettedSprint{' '}
                    <button
                      type="button"
                      onClick={() => switchScreen('signup', '/signup')}
                      className="font-semibold text-[#1F53C4] hover:underline"
                    >
                      Create an account
                    </button>
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Looking for vetted candidates?{' '}
                    <Link
                      to="/employer/signup"
                      className="font-medium text-[#1F53C4] hover:underline"
                    >
                      Employer sign up
                    </Link>
                  </p>
                </div>
              </div>
            )}

            {/* SCREEN 2: CREATE ACCOUNT (SIGN UP — SINGLE TRACK) */}
            {activeScreen === 'signup' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
                <span className="inline-block rounded-full bg-[#0B7B71] px-3 py-1 text-[10px] font-semibold text-white">
                  Candidate portal
                </span>
                <h1 className="mt-3 text-xl font-bold text-[#0F172A]">
                  Create your VettedSprint account
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Start a 3–7 day micro-sprint or hire vetted emerging-market talent.
                </p>

                {error && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50/70 px-3.5 py-2 text-xs text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form
                  onSubmit={handleSignUp}
                  autoComplete="off"
                  className="mt-4 space-y-3.5"
                >
                  <div>
                    <label
                      htmlFor="signup-name"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Full name
                    </label>
                    <input
                      id="signup-name"
                      type="text"
                      autoComplete="off"
                      placeholder="John Doe"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] px-3.5 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="signup-email"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Email address
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="signup-email"
                        type="email"
                        autoComplete="off"
                        placeholder="johndoe@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2 pr-3.5 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-track"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Track
                    </label>
                    <div className="relative mt-1">
                      <select
                        id="signup-track"
                        value={track}
                        onChange={(e) => setTrack(e.target.value)}
                        className={`w-full appearance-none rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2 pr-9 pl-3.5 text-xs focus:border-[#0B7B71] focus:bg-white focus:outline-none ${
                          track ? 'text-[#0F172A]' : 'text-slate-400'
                        }`}
                      >
                        <option value="" disabled>
                          Select track
                        </option>
                        {ALL_TRACKS.map((t) => (
                          <option
                            key={t.id}
                            value={t.id}
                            className="text-[#0F172A]"
                          >
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Select one track at sign-up. You can add more tracks in your Profile.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-password"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Create password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="At least 12 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2 pr-10 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Must be at least 12 characters.
                    </p>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[10px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={agreedToPledge}
                      onChange={(e) => setAgreedToPledge(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-400 text-[#0B7B71] focus:ring-[#0B7B71]"
                    />
                    <span>
                      I agree to VettedSprint&apos;s assessment integrity pledge and privacy
                      policy.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-[6px] bg-[#0B7B71] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Creating account...' : 'Create candidate account'}
                  </button>
                </form>

                <div className="mt-4 space-y-1 text-center">
                  <p className="text-[11px] text-slate-600">
                    Already have a candidate account?{' '}
                    <button
                      type="button"
                      onClick={() => switchScreen('signin', '/login')}
                      className="font-semibold text-[#1F53C4] hover:underline"
                    >
                      Sign in
                    </button>
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Posting a job role?{' '}
                    <Link
                      to="/employer/signup"
                      className="font-medium text-[#1F53C4] hover:underline"
                    >
                      Employer sign up
                    </Link>
                  </p>
                </div>
              </div>
            )}

            {/* SCREEN 2B: VERIFY EMAIL OTP */}
            {activeScreen === 'verify-email' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4F2] px-3 py-1 text-[10px] font-semibold text-[#0B7B71]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Email verification
                </div>
                <h1 className="mt-3 text-xl font-bold text-[#0F172A]">
                  Verify your email address
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  {statusNotice ||
                    (email
                      ? `Enter the verification code sent to ${email} and your password to activate your account.`
                      : 'Enter your email address, verification code, and password to activate your account.')}
                </p>

                {error && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50/70 px-3.5 py-2 text-xs text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {resentNotice && email && (
                  <p className="mt-3 text-[11px] font-medium text-[#0B7B71]">
                    A verification code has been sent to {email}.
                  </p>
                )}

                <form
                  onSubmit={handleVerifyEmail}
                  autoComplete="off"
                  className="mt-4 space-y-3.5"
                >
                  <div>
                    <label
                      htmlFor="verify-email"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Email address
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="verify-email"
                        type="email"
                        autoComplete="off"
                        placeholder="johndoe@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2 pr-3.5 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="verify-otp"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Verification code (OTP)
                    </label>
                    <input
                      id="verify-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="Enter 6-digit code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] px-3.5 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="verify-password"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Account password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="verify-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="At least 12 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2 pr-10 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      At least 12 characters.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-[6px] bg-[#0B7B71] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Verifying...' : 'Verify email & sign in'}
                  </button>
                </form>

                <div className="mt-4 flex items-center justify-between text-[11px] text-slate-600">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isResendingOtp}
                    className="font-semibold text-[#1F53C4] hover:underline disabled:opacity-60"
                  >
                    {isResendingOtp ? 'Sending code...' : 'Resend code'}
                  </button>

                  <button
                    type="button"
                    onClick={() => switchScreen('signin', '/login')}
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    Back to Sign in
                  </button>
                </div>
              </div>
            )}

            {/* SCREEN 3: FORGOT PASSWORD (ENTER EMAIL) */}
            {activeScreen === 'forgot' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-10">
                <h1 className="text-xl font-bold text-[#0F172A]">Reset your password</h1>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Enter the email address associated with your VettedSprint account and
                  we&apos;ll send you a password reset code.
                </p>

                {error && (
                  <div className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <form
                  onSubmit={handleSendResetLink}
                  autoComplete="off"
                  className="mt-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="reset-email"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Email address
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reset-email"
                        type="email"
                        autoComplete="off"
                        placeholder="johndoe@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2.5 pr-3.5 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-[6px] bg-[#0B7B71] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Sending code...' : 'Send reset code'}
                  </button>
                </form>
              </div>
            )}

            {/* SCREEN 4: CHECK YOUR EMAIL */}
            {activeScreen === 'check-email' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-10 text-center shadow-xs sm:p-10">
                <h1 className="text-xl font-bold text-[#0F172A]">Check your email</h1>
                <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-slate-500">
                  Check your inbox—if eligible, we sent a password reset code to{' '}
                  <span className="font-medium text-slate-700">{email}</span>
                </p>

                {error && (
                  <div className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => switchScreen('reset', '/reset-password')}
                    className="rounded-[6px] bg-[#0B7B71] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                  >
                    Enter reset code
                  </button>
                </div>

                <p className="mt-5 text-xs text-slate-600">
                  Didn&apos;t get it?{' '}
                  <button
                    type="button"
                    disabled={isResendingOtp}
                    onClick={handleResendResetCode}
                    className="font-bold text-[#0F172A] hover:text-[#0B7B71] disabled:opacity-60"
                  >
                    {isResendingOtp ? 'Resending...' : 'Resend code'}
                  </button>
                </p>

                {resentNotice && (
                  <p className="mt-2 text-[11px] font-medium text-[#0B7B71]">
                    If eligible, a fresh password reset code has been sent to your inbox.
                  </p>
                )}
              </div>
            )}

            {/* SCREEN 5: SET A NEW PASSWORD */}
            {activeScreen === 'reset' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-10">
                <h1 className="text-xl font-bold text-[#0F172A]">Set a new password</h1>

                {error && (
                  <div className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <form
                  onSubmit={handleUpdatePassword}
                  autoComplete="off"
                  className="mt-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="reset-confirm-email"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Email address
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="reset-confirm-email"
                        type="email"
                        autoComplete="off"
                        placeholder="johndoe@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2.5 pr-3.5 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reset-code-input"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Reset code
                    </label>
                    <input
                      id="reset-code-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="Enter reset code"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      className="mt-1.5 w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] px-3.5 py-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="new-password"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      New password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="new-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="At least 12 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2.5 pr-10 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Must be at least 12 characters.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Confirm new password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="At least 12 characters"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2.5 pr-10 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Must match your new password (at least 12 characters).
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-[6px] bg-[#0B7B71] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Updating password...' : 'Update password'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default AuthPage;