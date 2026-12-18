import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { useAuthSession } from '../../../app/providers';
import { BrandLogo } from '../../../components/BrandLogo';
import {
  loginAccount,
  forgotPassword,
  resetAccountPassword,
  extractAccessToken,
  extractRefreshToken,
  extractAuthUser,
  setAccessToken,
  setRefreshToken,
} from '../../../services/authApi';

type AuthApiErrorLike = Error & {
  status?: number;
  code?: string;
};

function isAuthApiError(err: unknown): err is AuthApiErrorLike {
  return err instanceof Error && ('status' in err || 'code' in err);
}

type AdminAuthScreen =
  | 'signin'
  | 'restricted'
  | 'forgot'
  | 'check-email'
  | 'reset';

const ADMIN_HERO_IMAGE = '/Adminhero.jpg';

function isAdminRole(user: unknown): boolean {
  if (!user || typeof user !== 'object') return false;

  const candidate = user as Record<string, unknown>;
  const rawRole = String(
    candidate.role ?? candidate.user_role ?? candidate.account_type ?? '',
  ).toLowerCase();
  if (rawRole === 'admin' || rawRole === 'super_admin' || rawRole === 'assessor') {
    return true;
  }
  if (
    candidate.is_admin === true ||
    candidate.isAdmin === true ||
    candidate.is_staff === true
  ) {
    return true;
  }
  if (Array.isArray(candidate.roles)) {
    return candidate.roles.some((r) =>
      ['admin', 'super_admin', 'assessor'].includes(String(r).toLowerCase()),
    );
  }
  return false;
}

function clearStoredAdminAuth(logoutFromSession?: () => void): void {
  logoutFromSession?.();
  if (typeof window === 'undefined') return;

  window.localStorage.removeItem('admin_token');
  window.localStorage.removeItem('access_token');
  window.localStorage.removeItem('refresh_token');
  window.localStorage.removeItem('token');
  window.localStorage.removeItem('vettedsprint_auth');
}

export function AdminLoginPage() {
  const { loginAs, logout } = useAuthSession();
  const navigate = useNavigate();
  const location = useLocation();

  const [screen, setScreen] = useState<AdminAuthScreen>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [resentNotice, setResentNotice] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const queryEmail = params.get('email');
    const queryCode = params.get('code') || params.get('token');
    if (queryEmail) {
      setEmail((prev) => prev || queryEmail);
    }
    if (queryCode) {
      setResetCode(queryCode);
      setScreen('reset');
    }
  }, [location.search]);

  function switchScreen(next: AdminAuthScreen) {
    setError('');
    setStatusNotice('');
    setResentNotice(false);
    setScreen(next);
  }

  function handleAdminSignInError(err: unknown) {
    if (isAuthApiError(err)) {
      if (
        err.status === 403 ||
        err.code === 'FORBIDDEN' ||
        err.code === 'ADMIN_REQUIRED'
      ) {
        setScreen('restricted');
        setError('');
        return;
      }
      if (err.status === 429 || err.code === 'AUTH_RATE_LIMIT_EXCEEDED') {
        setError(
          'Too many sign-in attempts. Please wait a moment and try again.',
        );
        return;
      }
      if (err.status === 401 || err.status === 400) {
        setError('Invalid email or password');
        return;
      }
      setError(err.message || 'Invalid email or password');
      return;
    }

    setError(
      'Unable to reach the server. Please check your connection and try again.',
    );
  }

  async function handleAdminSignIn(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');
    setStatusNotice('');

    if (!email.trim() || !password.trim()) {
      setError('Invalid email or password');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loginAccount({
        email: email.trim(),
        password,
      });

      const returnedUser = extractAuthUser(response);
      if (returnedUser && !isAdminRole(returnedUser)) {
        clearStoredAdminAuth(logout);
        setScreen('restricted');
        return;
      }

      const token = extractAccessToken(response);
      if (!token) {
        clearStoredAdminAuth(logout);
        setError('Sign-in succeeded without a session token. Please try again.');
        return;
      }

      const refresh = extractRefreshToken(response);
      const displayName =
        returnedUser?.name ||
        returnedUser?.full_name ||
        email.split('@')[0] ||
        'Admin';

      setAccessToken(token);
      if (refresh) {
        setRefreshToken(refresh);
      }

      localStorage.setItem(
        'vettedsprint_auth',
        JSON.stringify({
          email: returnedUser?.email || email.trim(),
          name: displayName,
          role: 'admin',
          authenticatedAt: new Date().toISOString(),
        }),
      );

      loginAs('admin', displayName);
      navigate('/admin');
    } catch (err) {
      handleAdminSignInError(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSendResetLink(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');
    setResentNotice(false);

    if (!email.trim()) {
      setError('Please enter your work email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      await forgotPassword({ email: email.trim() });
      setScreen('check-email');
    } catch (err) {
      if (isAuthApiError(err)) {
        setError(err.message);
      } else {
        setError('Unable to send reset link. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendResetLink() {
    if (isResending) return;

    setError('');
    setResentNotice(false);

    if (!email.trim()) {
      setError('Please enter your work email address.');
      return;
    }

    setIsResending(true);
    try {
      await forgotPassword({ email: email.trim() });
      setResentNotice(true);
    } catch (err) {
      if (isAuthApiError(err)) {
        setError(err.message);
      } else {
        setError('Unable to resend reset link. Please try again.');
      }
    } finally {
      setIsResending(false);
    }
  }

  async function handleUpdatePassword(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');

    if (!email.trim()) {
      setError('Please enter your work email address.');
      return;
    }
    if (!resetCode.trim()) {
      setError('Missing reset code. Open the reset link from your email.');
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
      switchScreen('signin');
      setStatusNotice('Password updated. Sign in with your new password.');
    } catch (err) {
      if (isAuthApiError(err)) {
        setError(err.message);
      } else {
        setError('Unable to update password. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const showBackToSignInHeader =
    screen === 'forgot' || screen === 'check-email' || screen === 'reset';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F4F8F7] text-[#0F172A]">
      <header className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <BrandLogo to="/" />

          {showBackToSignInHeader ? (
            <button
              type="button"
              onClick={() => switchScreen('signin')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign in
            </button>
          ) : (
            <span className="text-xs font-medium text-slate-500">
              Authorised access only
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto flex min-h-[calc(100vh-57px)] max-w-5xl items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="hidden lg:col-span-6 lg:block">
            <div className="overflow-hidden rounded-2xl bg-slate-200 shadow-sm">
              <img
                src={ADMIN_HERO_IMAGE}
                alt="VettedSprint operations and assessment lead"
                className="h-[460px] w-full object-cover object-center"
              />
            </div>
          </div>

          <div className="lg:col-span-6">
            {screen === 'signin' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
                {error ? (
                  <div className="mb-5 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50/80 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>{error}</span>
                  </div>
                ) : (
                  <div className="mb-5">
                    <span className="inline-block rounded-full bg-[#1F53C4] px-3 py-1 text-[10px] font-semibold text-white">
                      Admin portal
                    </span>
                    <h1 className="mt-3 text-xl font-bold text-[#0F172A]">
                      Sign in to admin portal
                    </h1>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Manage job-linked assessments, review submitted work, and
                      release approved results from one secure workspace.
                    </p>
                    {statusNotice && (
                      <p className="mt-2 text-[11px] font-medium text-[#0B7B71]">
                        {statusNotice}
                      </p>
                    )}
                  </div>
                )}

                <form
                  onSubmit={handleAdminSignIn}
                  autoComplete="off"
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="admin-work-email"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Work email
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="admin-work-email"
                        type="email"
                        autoComplete="off"
                        placeholder="kealin@vettedsprint.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`w-full rounded-[6px] border bg-[#F1F3F5] py-2.5 pr-3.5 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none ${
                          error
                            ? 'border-red-300 focus:border-red-500'
                            : 'border-slate-200 focus:border-[#1F53C4]'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="admin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={`w-full rounded-[6px] border bg-[#F1F3F5] py-2.5 pr-10 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none ${
                          error
                            ? 'border-red-300 focus:border-red-500'
                            : 'border-slate-200 focus:border-[#1F53C4]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => switchScreen('forgot')}
                      className="text-[11px] font-medium text-slate-600 hover:text-[#1F53C4]"
                    >
                      Forgot Password?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-[6px] bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
                  >
                    {isSubmitting
                      ? 'Signing in...'
                      : 'Sign in to admin dashboard'}
                  </button>
                </form>

                <p className="mt-4 text-center text-[10px] text-slate-400">
                  Restricted access. Only authorised admins can sign in.
                </p>
              </div>
            )}

            {screen === 'restricted' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
                <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50/80 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>
                    Access restricted. This account does not have Admin access.
                  </span>
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="restricted-email"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    Email address
                  </label>
                  <input
                    id="restricted-email"
                    type="email"
                    readOnly
                    value={email}
                    placeholder="zainab@vettedsprint.com"
                    className="mt-1.5 w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] px-3.5 py-2.5 text-xs text-slate-600 focus:outline-none"
                  />
                </div>

                <div className="mt-4 rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-3.5">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Need access?
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    Contact your workspace administrator. If you already have
                    access, sign in with a different account.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPassword('');
                    switchScreen('signin');
                  }}
                  className="mt-5 w-full rounded-[6px] bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3]"
                >
                  Back to Sign in
                </button>

                <p className="mt-4 text-center text-[10px] text-slate-400">
                  Restricted access. Only authorised admins can sign in.
                </p>
              </div>
            )}

            {screen === 'forgot' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
                <h1 className="text-xl font-bold text-[#0F172A]">
                  Reset Password
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Enter your work email address and we will send you a reset link.
                </p>

                {error && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50/80 px-3.5 py-2 text-xs text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form
                  onSubmit={handleSendResetLink}
                  autoComplete="off"
                  className="mt-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="admin-reset-email"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Email address
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="admin-reset-email"
                        type="email"
                        autoComplete="off"
                        placeholder="kealin@vettedsprint.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2.5 pr-3.5 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-[6px] bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Sending reset link...' : 'Send reset link'}
                  </button>
                </form>
              </div>
            )}

            {screen === 'check-email' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-10 text-center shadow-xs sm:p-10">
                <h1 className="text-xl font-bold text-[#0F172A]">
                  Check your email
                </h1>
                <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-slate-500">
                  Check your inbox we have sent a password reset link to{' '}
                  <span className="font-medium text-slate-700">
                    {email || 'kealin@vettedsprint.com'}
                  </span>
                </p>

                {error && (
                  <div className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => switchScreen('reset')}
                    className="rounded-[6px] bg-[#1F53C4] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3]"
                  >
                    Open email link
                  </button>
                </div>

                <p className="mt-5 text-xs text-slate-600">
                  Didn&apos;t get it?{' '}
                  <button
                    type="button"
                    disabled={isResending}
                    onClick={handleResendResetLink}
                    className="font-bold text-[#0F172A] hover:text-[#1F53C4] disabled:opacity-60"
                  >
                    {isResending ? 'Resending...' : 'Resend link'}
                  </button>
                </p>

                {resentNotice && (
                  <p className="mt-2 text-[11px] font-medium text-[#0B7B71]">
                    If eligible, a fresh password reset link has been sent to your
                    inbox.
                  </p>
                )}
              </div>
            )}

            {screen === 'reset' && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
                <h1 className="text-xl font-bold text-[#0F172A]">
                  Set a new password
                </h1>

                {error && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50/80 px-3.5 py-2 text-xs text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form
                  onSubmit={handleUpdatePassword}
                  autoComplete="off"
                  className="mt-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="admin-new-password"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      New password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="admin-new-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Enter new password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2.5 pr-10 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-confirm-password"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Confirm new password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="admin-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Enter your new password again"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F1F3F5] py-2.5 pr-10 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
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
                    <p className="mt-1.5 text-[10px] text-slate-500">
                      At least 12 characters
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-[6px] bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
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

export default AdminLoginPage;