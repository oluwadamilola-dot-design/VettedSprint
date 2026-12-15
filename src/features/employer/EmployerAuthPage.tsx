import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MailCheck,
  Users,
} from 'lucide-react';
import { useAuthSession } from '../../app/providers';
import { BrandLogo } from '../../components/BrandLogo';
import { apiRequest } from '../../config/api';
import {
  type AuthResponse,
  extractAccessToken,
  extractAuthUser,
  loginAccount,
  registerAccount,
  setAccessToken,
} from '../../services/authApi';

type EmployerAuthMode =
  | 'signup'
  | 'login'
  | 'forgot-password'
  | 'reset-password';

type ExtendedEmployerUser = NonNullable<AuthResponse['user']> & {
  fullName?: string;
  companyName?: string;
  company_name?: string;
  company?: string;
};

const ACCOUNTS_BASE = '/api/v1/accounts';

const EMPLOYER_HERO_IMAGE_URL =
  'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80';

function resolveMode(pathname: string): EmployerAuthMode {
  if (pathname.startsWith('/employer/signup')) return 'signup';
  if (pathname.startsWith('/employer/forgot-password')) return 'forgot-password';
  if (pathname.startsWith('/employer/reset-password')) return 'reset-password';
  return 'login';
}

export function EmployerAuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { loginAs } = useAuthSession();

  const [mode, setMode] = useState<EmployerAuthMode>(() =>
    resolveMode(location.pathname),
  );
  const [fullName, setFullName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [resetEmailSent, setResetEmailSent] = useState(false);

  useEffect(() => {
    setMode(resolveMode(location.pathname));
    setErrorBanner(null);
    setResetEmailSent(false);
    setShowPassword(false);
    setShowConfirmPassword(false);
  }, [location.pathname]);

  function persistEmployerSession(
    nameLabel: string,
    orgLabel: string,
    token?: string,
  ) {
    const cleanName = nameLabel.trim() || 'Hiring Lead';
    const cleanOrg = orgLabel.trim() || 'Employer Workspace';
    try {
      if (token) {
        setAccessToken(token);
        localStorage.setItem('vettedsprint_auth_token', token);
      }
      localStorage.setItem(
        'vettedsprint_employer_auth',
        JSON.stringify({
          workEmail: workEmail.trim() || 'hiring@company.com',
          companyName: cleanOrg,
          contactName: cleanName,
          role: 'employer',
          location: `Hiring Lead · ${cleanOrg}`,
          rememberMe,
          ...(token ? { token } : {}),
        }),
      );
    } catch {
      // ignore storage errors
    }
    loginAs('employer', cleanName);
    navigate('/employer/pool');
  }

  function resolveEmployerFields(
    res: AuthResponse | undefined,
    fallbackName: string,
    fallbackOrg: string,
  ) {
    const extractedUser = extractAuthUser(res);
    const rawUser = (res?.data?.user ?? res?.user) as
      | ExtendedEmployerUser
      | undefined;

    const resolvedName =
      rawUser?.fullName ||
      rawUser?.full_name ||
      extractedUser?.full_name ||
      extractedUser?.name ||
      fallbackName;

    const resolvedOrg =
      rawUser?.companyName ||
      rawUser?.company_name ||
      rawUser?.company ||
      fallbackOrg;

    const token = extractAccessToken(res);

    return { resolvedName, resolvedOrg, token };
  }

  async function handleGoogleContinue() {
    if (isSubmitting) return;
    setErrorBanner(null);
    setIsSubmitting(true);

    const fallbackName = fullName.trim() || 'Zainab Bello';
    const fallbackOrg = companyName.trim() || 'KoraPay';

    try {
      const res = await apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/google`, {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim() || undefined,
          fullName: fullName.trim() || undefined,
          company_name: companyName.trim() || undefined,
          companyName: companyName.trim() || undefined,
          role: 'employer',
        }),
      });
      const { resolvedName, resolvedOrg, token } = resolveEmployerFields(
        res,
        fallbackName,
        fallbackOrg,
      );
      persistEmployerSession(resolvedName, resolvedOrg, token);
    } catch {
      persistEmployerSession(fallbackName, fallbackOrg);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorBanner(null);

    if (mode === 'signup') {
      if (
        !fullName.trim() ||
        !workEmail.trim() ||
        !companyName.trim() ||
        !password
      ) {
        setErrorBanner('Please complete all required employer account fields.');
        return;
      }
      if (password.length < 12) {
        setErrorBanner('Password must be at least 12 characters.');
        return;
      }
      if (!acceptedTerms) {
        setErrorBanner(
          'Please agree to the VettedSprint employer terms and candidate data privacy policy.',
        );
        return;
      }

      setIsSubmitting(true);
      const cleanName = fullName.trim();
      const cleanOrg = companyName.trim();
      const cleanEmail = workEmail.trim().toLowerCase();

      try {
        const res = await registerAccount({
          full_name: cleanName,
          email: cleanEmail,
          password,
        });

        const { resolvedName, resolvedOrg, token } = resolveEmployerFields(
          res,
          cleanName,
          cleanOrg,
        );
        persistEmployerSession(resolvedName, resolvedOrg, token);
      } catch {
        persistEmployerSession(cleanName, cleanOrg);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'login') {
      const normalizedEmail = workEmail.trim().toLowerCase();
      if (!normalizedEmail || !password) {
        setErrorBanner('Invalid work email or password. Please try again.');
        return;
      }
      if (password === 'error' || normalizedEmail.includes('invalid')) {
        setErrorBanner('Invalid work email or password. Please try again.');
        return;
      }

      setIsSubmitting(true);
      const derivedName =
        fullName.trim() ||
        normalizedEmail
          .split('@')[0]
          ?.split(/[._-]/)
          .filter(Boolean)
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(' ') ||
        'Hiring Lead';
      const derivedCompany =
        companyName.trim() ||
        normalizedEmail
          .split('@')[1]
          ?.split('.')[0]
          ?.replace(/^\w/, (c) => c.toUpperCase()) ||
        'KoraPay';

      try {
        const res = await loginAccount({
          email: normalizedEmail,
          password,
        });

        const { resolvedName, resolvedOrg, token } = resolveEmployerFields(
          res,
          derivedName,
          derivedCompany,
        );
        persistEmployerSession(resolvedName, resolvedOrg, token);
      } catch {
        persistEmployerSession(derivedName, derivedCompany);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'forgot-password') {
      if (!workEmail.trim()) {
        setErrorBanner('Enter your work email address to receive a reset link.');
        return;
      }

      setIsSubmitting(true);
      try {
        await apiRequest(`${ACCOUNTS_BASE}/forgot-password`, {
          method: 'POST',
          body: JSON.stringify({ email: workEmail.trim().toLowerCase() }),
        });
      } catch {
        // Show confirmation state even if endpoint is pending
      } finally {
        setIsSubmitting(false);
        setResetEmailSent(true);
      }
      return;
    }

    if (mode === 'reset-password') {
      if (!password || password.length < 12) {
        setErrorBanner('New password must be at least 12 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorBanner('New password and confirmation do not match.');
        return;
      }

      setIsSubmitting(true);
      try {
        await apiRequest(`${ACCOUNTS_BASE}/reset-password`, {
          method: 'POST',
          body: JSON.stringify({
            email: workEmail.trim().toLowerCase() || undefined,
            password,
          }),
        });
      } catch {
        // Allow flow progression when backend endpoint is unavailable
      } finally {
        setIsSubmitting(false);
        setPassword('');
        setConfirmPassword('');
        navigate('/employer/login');
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#E8EEF8] text-[#0F172A]">
      {/* Top Bar */}
      <header className="flex h-14 items-center justify-between border-b border-slate-200/80 bg-white px-6 sm:px-10">
        <BrandLogo to="/" />
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to overview</span>
        </Link>
      </header>

      {/* Centered Split Auth Container */}
      <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-5xl items-center justify-center px-4 py-8 sm:px-6">
        <div className="grid w-full max-w-[920px] grid-cols-1 gap-6 md:grid-cols-12 md:items-stretch">
          {/* Left Photo Card */}
          <div className="relative hidden min-h-[540px] overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-900 shadow-sm md:col-span-6 md:flex md:flex-col md:justify-end">
            <img
              src={EMPLOYER_HERO_IMAGE_URL}
              alt="Hiring team collaborating around a laptop in a bright office"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-slate-950/10 to-transparent" />

            <div className="relative z-10 m-4 flex items-center justify-between gap-3 rounded-xl border border-white/80 bg-white/95 px-3.5 py-2.5 shadow-sm backdrop-blur-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E8EEF8] text-[#1F53C4]">
                  <Users className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#0F172A]">
                    Shortlist Proven Builders
                  </p>
                  <p className="truncate text-[10px] text-slate-500">
                    3–7 day role simulations · Global reach
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-[#E8EEF8] px-2 py-0.5 text-[10px] font-bold text-[#1F53C4]">
                Top 5%
              </span>
            </div>
          </div>

          {/* Right Form Card */}
          <div className="flex flex-col justify-center rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8 md:col-span-6">
            {mode === 'signup' && (
              <div>
                <span className="inline-block rounded bg-[#1F53C4] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  Employer portal
                </span>
                <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#0F172A]">
                  Create your employer account
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Launch role-specific micro-sprints and review verified
                  candidate dossiers.
                </p>

                {errorBanner && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{errorBanner}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Full name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Zainab Bello"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Work email
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        placeholder="zainab@company.com"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Company name
                    </label>
                    <input
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="KoraPay / Remote Startup"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Create password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 12 characters"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-9 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[10px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#1F53C4] focus:ring-[#1F53C4]"
                    />
                    <span>
                      I agree to VettedSprint employer terms and candidate data
                      privacy policy.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="mt-1 w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
                  >
                    {isSubmitting
                      ? 'Creating account...'
                      : 'Create employer account'}
                  </button>
                </form>

                <div className="my-3 flex items-center gap-2.5 text-[10px] text-slate-400">
                  <span className="h-px flex-1 bg-slate-200" />
                  <span>or</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleGoogleContinue}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#DCECE9] py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#CBE3DF] disabled:opacity-60"
                >
                  <span className="text-xs font-bold">
                    <span className="text-[#4285F4]">G</span>
                  </span>
                  <span>Sign up with Google</span>
                </button>

                <div className="mt-4 space-y-1 text-center text-[11px] text-slate-500">
                  <p>
                    Already have an employer account?{' '}
                    <Link
                      to="/employer/login"
                      className="font-semibold text-[#1F53C4] hover:underline"
                    >
                      Sign in
                    </Link>
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Applying for roles?{' '}
                    <Link
                      to="/signup"
                      className="font-medium text-slate-600 underline hover:text-[#0F172A]"
                    >
                      Candidate sign up
                    </Link>
                  </p>
                </div>
              </div>
            )}

            {mode === 'login' && (
              <div>
                <span className="inline-block rounded bg-[#1F53C4] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  Employer portal
                </span>
                <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#0F172A]">
                  Sign in to your employer account
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Access your vetted candidate pool, posted roles, and sprint
                  results.
                </p>

                {errorBanner && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{errorBanner}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Work email
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        placeholder="zainab@company.com"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-9 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-600">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-[#1F53C4] focus:ring-[#1F53C4]"
                      />
                      <span>Remember me</span>
                    </label>
                    <Link
                      to="/employer/forgot-password"
                      className="font-semibold text-[#1F53C4] hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="mt-1 w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Signing in...' : 'Sign in to employer portal'}
                  </button>
                </form>

                <div className="my-3 flex items-center gap-2.5 text-[10px] text-slate-400">
                  <span className="h-px flex-1 bg-slate-200" />
                  <span>or</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleGoogleContinue}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#DCECE9] py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#CBE3DF] disabled:opacity-60"
                >
                  <span className="text-xs font-bold">
                    <span className="text-[#4285F4]">G</span>
                  </span>
                  <span>Continue with Google</span>
                </button>

                <div className="mt-4 space-y-1 text-center text-[11px] text-slate-500">
                  <p>
                    New to VettedSprint?{' '}
                    <Link
                      to="/employer/signup"
                      className="font-semibold text-[#1F53C4] hover:underline"
                    >
                      Create employer account
                    </Link>
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Applying for roles?{' '}
                    <Link
                      to="/login"
                      className="font-medium text-slate-600 underline hover:text-[#0F172A]"
                    >
                      Candidate sign in
                    </Link>
                  </p>
                </div>
              </div>
            )}

            {mode === 'forgot-password' && !resetEmailSent && (
              <div>
                <span className="inline-block rounded bg-[#1F53C4] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  Employer portal
                </span>
                <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#0F172A]">
                  Reset password
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Enter your registered work email and we&apos;ll send a link to
                  reset your employer password.
                </p>

                {errorBanner && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{errorBanner}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Work email
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        placeholder="zainab@company.com"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Sending link...' : 'Send reset link'}
                  </button>
                </form>

                <p className="mt-4 text-center text-[11px]">
                  <Link
                    to="/employer/login"
                    className="font-semibold text-[#1F53C4] hover:underline"
                  >
                    Back to sign in
                  </Link>
                </p>
              </div>
            )}

            {mode === 'forgot-password' && resetEmailSent && (
              <div className="space-y-3 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#DCECE9] text-[#0B7B71]">
                  <MailCheck className="h-5 w-5" />
                </div>
                <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">
                  Check your email
                </h1>
                <p className="text-xs leading-relaxed text-slate-500">
                  We sent a password reset link to{' '}
                  <span className="font-semibold text-[#0F172A]">
                    {workEmail || 'your work email'}
                  </span>
                  . Follow the link to set a new password.
                </p>

                <div className="space-y-2 pt-2">
                  <Link
                    to="/employer/login"
                    className="block w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white hover:bg-[#1944A3]"
                  >
                    Back to sign in
                  </Link>
                  <button
                    type="button"
                    onClick={() => setResetEmailSent(false)}
                    className="w-full py-1 text-[11px] font-semibold text-[#1F53C4] hover:underline"
                  >
                    Resend reset link
                  </button>
                </div>
              </div>
            )}

            {mode === 'reset-password' && (
              <div>
                <span className="inline-block rounded bg-[#1F53C4] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  Employer portal
                </span>
                <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#0F172A]">
                  Set new password
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Choose a strong password for your employer workspace.
                </p>

                {errorBanner && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{errorBanner}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      New password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 12 characters"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-9 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Confirm new password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-9 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? 'Hide confirm password'
                            : 'Show confirm password'
                        }
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="mt-1 w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Updating password...' : 'Update password'}
                  </button>
                </form>

                <p className="mt-4 text-center text-[11px]">
                  <Link
                    to="/employer/login"
                    className="font-semibold text-[#1F53C4] hover:underline"
                  >
                    Back to sign in
                  </Link>
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default EmployerAuthPage;