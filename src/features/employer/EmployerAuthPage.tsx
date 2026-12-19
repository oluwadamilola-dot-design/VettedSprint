import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Users,
} from 'lucide-react';
import { useAuthSession } from '../../app/providers';
import { BrandLogo } from '../../components/BrandLogo';
import {
  type AuthResponse,
  extractAccessToken,
  extractAuthUser,
  extractRefreshToken,
  forgotPassword,
  loginAccount,
  registerAccount,
  resendVerificationOtp,
  resetAccountPassword,
  setAccessToken,
  setRefreshToken,
  verifyEmailOtp,
} from '../../services/authApi';
import { AuthApiError } from '../../types/auth';

type EmployerAuthMode =
  | 'signup'
  | 'verify-email'
  | 'login'
  | 'forgot-password'
  | 'verify-reset-code'
  | 'reset-password';

type ExtendedEmployerUser = NonNullable<AuthResponse['user']> & {
  fullName?: string;
  companyName?: string;
  company_name?: string;
  company?: string;
  industry?: string;
};

interface PendingSignupSession {
  name: string;
  org: string;
  email: string;
  industry: string;
  token?: string;
  refresh?: string;
}

const OTP_LENGTH = 6;
const VERIFIED_EMPLOYER_EMAILS_KEY = 'vettedsprint_verified_employer_emails';
const EMPLOYER_PROFILES_BY_ID_KEY = 'vettedsprint_employer_profiles_by_id';
const ACTIVE_EMPLOYER_ID_KEY = 'vettedsprint_active_employer_id';

const EMPLOYER_HERO_IMAGE_URL =
  'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80';

function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

function codeToDigits(code: string): string[] {
  const digits = code.replace(/\D/g, '').slice(0, OTP_LENGTH).split('');
  return Array.from({ length: OTP_LENGTH }, (_, idx) => digits[idx] ?? '');
}

function markVerifiedEmployerEmail(email: string): void {
  const key = normalizeEmail(email);
  if (!key || typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(VERIFIED_EMPLOYER_EMAILS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    map[key] = true;
    localStorage.setItem(VERIFIED_EMPLOYER_EMAILS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function isEmployerEmailMarkedVerified(email: string | null | undefined): boolean {
  const key = normalizeEmail(email);
  if (!key || typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(VERIFIED_EMPLOYER_EMAILS_KEY);
    if (raw) {
      const map = JSON.parse(raw) as Record<string, boolean>;
      if (map[key] === true) return true;
    }

    const authRaw = localStorage.getItem('vettedsprint_employer_auth');
    if (authRaw) {
      const auth = JSON.parse(authRaw) as {
        workEmail?: string;
        emailVerified?: boolean;
      };
      if (
        normalizeEmail(auth.workEmail) === key &&
        auth.emailVerified === true
      ) {
        return true;
      }
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

function syncEmployerProfileStore(params: {
  email: string;
  contactName: string;
  companyName: string;
  industry: string;
}) {
  const key = normalizeEmail(params.email);
  if (!key || typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACTIVE_EMPLOYER_ID_KEY, key);

    const raw = localStorage.getItem(EMPLOYER_PROFILES_BY_ID_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<string, Record<string, unknown>>)
      : {};
    const existing = map[key] ?? {};

    map[key] = {
      ...existing,
      id: key,
      email: key,
      fullName: params.contactName || existing.fullName || '',
      contactName: params.contactName || existing.contactName || '',
      companyName:
        params.companyName ||
        (existing.companyName as string | undefined) ||
        '',
      industry:
        params.industry || (existing.industry as string | undefined) || '',
      emailVerified: true,
      isVerified: true,
    };

    localStorage.setItem(EMPLOYER_PROFILES_BY_ID_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function resolveMode(pathname: string): EmployerAuthMode {
  if (pathname.startsWith('/employer/verify-email')) return 'verify-email';
  if (pathname.startsWith('/employer/signup')) return 'signup';
  if (pathname.startsWith('/employer/forgot-password')) return 'forgot-password';
  if (pathname.startsWith('/employer/verify-reset-code')) {
    return 'verify-reset-code';
  }
  if (pathname.startsWith('/employer/reset-password')) return 'reset-password';
  return 'login';
}

function isUnverifiedEmailError(err: unknown): boolean {
  if (!(err instanceof AuthApiError)) return false;
  const code = (err.code || '').toUpperCase();
  const msg = err.message.toLowerCase();
  return (
    err.status === 403 ||
    code === 'EMAIL_NOT_VERIFIED' ||
    code === 'UNVERIFIED_EMAIL' ||
    code === 'ACCOUNT_NOT_VERIFIED' ||
    msg.includes('not verified') ||
    msg.includes('verify your email')
  );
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
  const [industry, setIndustry] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetOtpDigits, setResetOtpDigits] = useState<string[]>(() =>
    Array(OTP_LENGTH).fill(''),
  );
  const resetOtpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);

  const [otpDigits, setOtpDigits] = useState<string[]>(() =>
    Array(OTP_LENGTH).fill(''),
  );
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [pendingSignup, setPendingSignup] =
    useState<PendingSignupSession | null>(null);

  useEffect(() => {
    const nextMode = resolveMode(location.pathname);
    setMode(nextMode);
    setErrorBanner(null);
    setInfoBanner(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setConfirmPassword('');

    const searchParams = new URLSearchParams(location.search);
    const queryEmail = searchParams.get('email');
    const queryCode = searchParams.get('code') || searchParams.get('token');
    if (queryEmail) {
      setWorkEmail(queryEmail);
    }
    if (queryCode) {
      setResetCode(queryCode);
      setResetOtpDigits(codeToDigits(queryCode));
    }

    if (nextMode === 'verify-email') {
      const candidateEmail = normalizeEmail(queryEmail || workEmail);
      if (candidateEmail && isEmployerEmailMarkedVerified(candidateEmail)) {
        navigate('/employer/login', { replace: true });
      }
    }
  }, [location.pathname, location.search, navigate, workEmail]);

  function handleAuthError(
    err: unknown,
    options?: {
      openVerificationOnUnverified?: boolean;
      emailForVerify?: string;
    },
  ) {
    if (err instanceof AuthApiError) {
      if (err.status === 429 || err.code === 'AUTH_RATE_LIMIT_EXCEEDED') {
        setErrorBanner('Too many attempts. Please wait a moment and try again.');
        return;
      }

      if (options?.openVerificationOnUnverified && isUnverifiedEmailError(err)) {
        const targetEmail = normalizeEmail(
          options.emailForVerify || pendingSignup?.email || workEmail,
        );

        if (isEmployerEmailMarkedVerified(targetEmail)) {
          setErrorBanner(
            'Unable to sign in right now. Please check your credentials or reset your password.',
          );
          return;
        }

        setPendingSignup((prev) => ({
          name: prev?.name || fullName.trim() || targetEmail.split('@')[0] || '',
          org: prev?.org || companyName.trim(),
          email: targetEmail,
          industry: prev?.industry || industry.trim(),
          token: prev?.token,
          refresh: prev?.refresh,
        }));
        setWorkEmail(targetEmail);
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        setErrorBanner(null);
        setInfoBanner(
          'Your email is not verified yet. Enter the 6-digit code sent to your inbox.',
        );
        setMode('verify-email');
        requestAnimationFrame(() => otpRefs.current[0]?.focus());
        return;
      }

      setErrorBanner(err.message);
      return;
    }

    if (err instanceof TypeError) {
      setErrorBanner(
        'Request blocked or unreachable (likely CORS or API base URL). Check DevTools -> Network.',
      );
      return;
    }

    setErrorBanner(
      'Unable to reach the server. Please check your connection and try again.',
    );
  }

  function persistEmployerSession(
    nameLabel: string,
    orgLabel: string,
    emailLabel: string,
    industryLabel?: string,
    token?: string,
    refresh?: string,
  ) {
    const cleanEmail = normalizeEmail(emailLabel);
    const cleanName =
      nameLabel.trim() || (cleanEmail ? cleanEmail.split('@')[0] : '');
    const cleanOrg = orgLabel.trim();
    const cleanIndustry = (industryLabel || '').trim();

    try {
      if (token) {
        setAccessToken(token);
      }
      if (refresh) {
        setRefreshToken(refresh);
      }
      markVerifiedEmployerEmail(cleanEmail);
      syncEmployerProfileStore({
        email: cleanEmail,
        contactName: cleanName,
        companyName: cleanOrg,
        industry: cleanIndustry,
      });
      localStorage.setItem(
        'vettedsprint_employer_auth',
        JSON.stringify({
          workEmail: cleanEmail,
          companyName: cleanOrg,
          industry: cleanIndustry,
          contactName: cleanName,
          role: 'employer',
          emailVerified: true,
          ...(cleanOrg ? { location: `${cleanName} · ${cleanOrg}` } : {}),
          rememberMe,
          authenticatedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // ignore storage errors
    }

    loginAs('employer', cleanName || 'Employer');
    navigate('/employer/pool', { replace: true });
  }

  function resolveEmployerFields(
    res: AuthResponse | undefined,
    fallbackName: string,
    fallbackOrg: string,
    fallbackEmail: string,
    fallbackIndustry?: string,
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

    const resolvedIndustry = rawUser?.industry || fallbackIndustry || '';
    const resolvedEmail = extractedUser?.email || fallbackEmail;
    const token = extractAccessToken(res);
    const refresh = extractRefreshToken(res);

    return {
      resolvedName,
      resolvedOrg,
      resolvedIndustry,
      resolvedEmail,
      token,
      refresh,
    };
  }

  async function verifyOtpCode(code: string) {
    if (code.length !== OTP_LENGTH || isSubmitting) return;
    const targetEmail = normalizeEmail(pendingSignup?.email || workEmail);
    if (!targetEmail) {
      setErrorBanner('Missing work email for verification. Please sign up again.');
      return;
    }
    if (!password) {
      setErrorBanner(
        'Please re-enter your password on the sign-in screen to complete verification.',
      );
      return;
    }

    setErrorBanner(null);
    setInfoBanner(null);
    setIsSubmitting(true);

    try {
      const verifyRes = await verifyEmailOtp({
        email: targetEmail,
        code,
        password,
      });
      markVerifiedEmployerEmail(targetEmail);

      const verifiedFields = resolveEmployerFields(
        verifyRes,
        pendingSignup?.name || fullName,
        pendingSignup?.org || companyName,
        targetEmail,
        pendingSignup?.industry || industry,
      );

      let accessToken = verifiedFields.token || pendingSignup?.token;
      let refreshToken = verifiedFields.refresh || pendingSignup?.refresh;
      let resolvedName = verifiedFields.resolvedName;
      let resolvedOrg = verifiedFields.resolvedOrg;
      let resolvedIndustry = verifiedFields.resolvedIndustry;

      if (!accessToken) {
        const loginRes = await loginAccount({
          email: targetEmail,
          password,
        });
        const loginFields = resolveEmployerFields(
          loginRes,
          resolvedName,
          resolvedOrg,
          targetEmail,
          resolvedIndustry,
        );
        accessToken = loginFields.token || accessToken;
        refreshToken = loginFields.refresh || refreshToken;
        resolvedName = loginFields.resolvedName || resolvedName;
        resolvedOrg = loginFields.resolvedOrg || resolvedOrg;
        resolvedIndustry = loginFields.resolvedIndustry || resolvedIndustry;
      }

      persistEmployerSession(
        resolvedName,
        resolvedOrg,
        verifiedFields.resolvedEmail,
        resolvedIndustry,
        accessToken,
        refreshToken,
      );
      setPassword('');
      setPendingSignup(null);
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendOtp() {
    const targetEmail = normalizeEmail(pendingSignup?.email || workEmail);
    if (!targetEmail || isResending) return;

    setErrorBanner(null);
    setInfoBanner(null);
    setIsResending(true);

    try {
      await resendVerificationOtp({ email: targetEmail });
      setInfoBanner('A new verification code has been sent to your inbox.');
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsResending(false);
    }
  }

  function handleOtpChange(index: number, rawValue: string) {
    const digits = rawValue.replace(/\D/g, '');
    if (!digits) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    const next = [...otpDigits];
    if (digits.length > 1) {
      digits
        .slice(0, OTP_LENGTH - index)
        .split('')
        .forEach((digit, offset) => {
          next[index + offset] = digit;
        });
      setOtpDigits(next);
      const focusIdx = Math.min(index + digits.length, OTP_LENGTH - 1);
      otpRefs.current[focusIdx]?.focus();
      const joined = next.join('');
      if (joined.length === OTP_LENGTH) {
        void verifyOtpCode(joined);
      }
      return;
    }

    next[index] = digits;
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
    const joined = next.join('');
    if (joined.length === OTP_LENGTH) {
      void verifyOtpCode(joined);
    }
  }

  function handleOtpKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpPaste(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, OTP_LENGTH);
    if (!pasted) return;
    const next = Array(OTP_LENGTH).fill('');
    pasted.split('').forEach((digit, idx) => {
      next[idx] = digit;
    });
    setOtpDigits(next);
    otpRefs.current[Math.min(pasted.length, OTP_LENGTH) - 1]?.focus();
    if (pasted.length === OTP_LENGTH) {
      void verifyOtpCode(pasted);
    }
  }

  function syncResetCode(digits: string[]) {
    setResetOtpDigits(digits);
    setResetCode(digits.join(''));
  }

  function handleResetOtpChange(index: number, rawValue: string) {
    const digits = rawValue.replace(/\D/g, '');
    if (!digits) {
      const next = [...resetOtpDigits];
      next[index] = '';
      syncResetCode(next);
      return;
    }

    const next = [...resetOtpDigits];
    if (digits.length > 1) {
      digits
        .slice(0, OTP_LENGTH - index)
        .split('')
        .forEach((digit, offset) => {
          next[index + offset] = digit;
        });
      syncResetCode(next);
      resetOtpRefs.current[
        Math.min(index + digits.length, OTP_LENGTH - 1)
      ]?.focus();
      return;
    }

    next[index] = digits;
    syncResetCode(next);
    if (index < OTP_LENGTH - 1) {
      resetOtpRefs.current[index + 1]?.focus();
    }
  }

  function handleResetOtpKeyDown(
    index: number,
    e: KeyboardEvent<HTMLInputElement>,
  ) {
    if (e.key === 'Backspace' && !resetOtpDigits[index] && index > 0) {
      resetOtpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      resetOtpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      resetOtpRefs.current[index + 1]?.focus();
    }
  }

  function handleResetOtpPaste(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, OTP_LENGTH);
    if (!pasted) return;
    const next = codeToDigits(pasted);
    syncResetCode(next);
    resetOtpRefs.current[Math.min(pasted.length, OTP_LENGTH) - 1]?.focus();
  }

  async function handleResendResetCode() {
    const targetEmail = normalizeEmail(workEmail);
    if (!targetEmail || isResending) return;

    setErrorBanner(null);
    setInfoBanner(null);
    setIsResending(true);

    try {
      await forgotPassword({ email: targetEmail });
      setInfoBanner('A new 6-digit reset code has been sent to your inbox.');
    } catch (err) {
      handleAuthError(err);
    } finally {
      setIsResending(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorBanner(null);
    setInfoBanner(null);

    if (mode === 'verify-email') {
      await verifyOtpCode(otpDigits.join(''));
      return;
    }

    if (mode === 'signup') {
      if (
        !fullName.trim() ||
        !workEmail.trim() ||
        !companyName.trim() ||
        !industry.trim() ||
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
      const cleanIndustry = industry.trim();
      const cleanEmail = normalizeEmail(workEmail);

      try {
        const res = await registerAccount({
          full_name: cleanName,
          email: cleanEmail,
          password,
        });

        const {
          resolvedName,
          resolvedOrg,
          resolvedIndustry,
          resolvedEmail,
          token,
          refresh,
        } = resolveEmployerFields(
          res,
          cleanName,
          cleanOrg,
          cleanEmail,
          cleanIndustry,
        );

        setPendingSignup({
          name: resolvedName,
          org: resolvedOrg,
          email: resolvedEmail,
          industry: resolvedIndustry,
          token,
          refresh,
        });
        setOtpDigits(Array(OTP_LENGTH).fill(''));
        setMode('verify-email');
        requestAnimationFrame(() => otpRefs.current[0]?.focus());
      } catch (err) {
        handleAuthError(err);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'login') {
      const normalizedEmail = normalizeEmail(workEmail);
      if (!normalizedEmail || !password) {
        setErrorBanner('Invalid work email or password. Please try again.');
        return;
      }

      setIsSubmitting(true);
      const derivedName =
        fullName.trim() || normalizedEmail.split('@')[0] || '';
      const derivedCompany = companyName.trim();
      const derivedIndustry = industry.trim();

      try {
        const res = await loginAccount({
          email: normalizedEmail,
          password,
        });

        const {
          resolvedName,
          resolvedOrg,
          resolvedIndustry,
          resolvedEmail,
          token,
          refresh,
        } = resolveEmployerFields(
          res,
          derivedName,
          derivedCompany,
          normalizedEmail,
          derivedIndustry,
        );
        persistEmployerSession(
          resolvedName,
          resolvedOrg,
          resolvedEmail,
          resolvedIndustry,
          token,
          refresh,
        );
      } catch (err) {
        handleAuthError(err, {
          openVerificationOnUnverified: true,
          emailForVerify: normalizedEmail,
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'forgot-password') {
      const normalizedEmail = normalizeEmail(workEmail);
      if (!normalizedEmail) {
        setErrorBanner('Enter your work email address to receive a reset code.');
        return;
      }

      setIsSubmitting(true);
      try {
        await forgotPassword({ email: normalizedEmail });
        syncResetCode(Array(OTP_LENGTH).fill(''));
        setInfoBanner(
          `If eligible, we sent a 6-digit reset code to ${normalizedEmail}.`,
        );
        setMode('verify-reset-code');
        navigate(
          `/employer/verify-reset-code?email=${encodeURIComponent(normalizedEmail)}`,
        );
        requestAnimationFrame(() => resetOtpRefs.current[0]?.focus());
      } catch (err) {
        handleAuthError(err);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === 'verify-reset-code') {
      const normalizedEmail = normalizeEmail(workEmail);
      const normalizedCode = (resetOtpDigits.join('') || resetCode).trim();

      if (!normalizedEmail) {
        setErrorBanner('Missing work email. Please start from forgot password.');
        return;
      }
      if (normalizedCode.length !== OTP_LENGTH) {
        setErrorBanner('Please enter the 6-digit reset code sent to your email.');
        return;
      }

      setResetCode(normalizedCode);
      setPassword('');
      setConfirmPassword('');
      setMode('reset-password');
      navigate(
        `/employer/reset-password?email=${encodeURIComponent(normalizedEmail)}`,
      );
      return;
    }

    if (mode === 'reset-password') {
      const normalizedEmail = normalizeEmail(workEmail);
      const normalizedCode = (resetOtpDigits.join('') || resetCode).trim();

      if (!normalizedEmail) {
        setErrorBanner('Please enter your work email address.');
        return;
      }
      if (normalizedCode.length !== OTP_LENGTH) {
        setErrorBanner('Please verify your 6-digit reset code first.');
        setMode('verify-reset-code');
        return;
      }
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
        await resetAccountPassword({
          email: normalizedEmail,
          code: normalizedCode,
          new_password: password,
        });
        setPassword('');
        setConfirmPassword('');
        syncResetCode(Array(OTP_LENGTH).fill(''));
        navigate('/employer/login');
      } catch (err) {
        handleAuthError(err);
      } finally {
        setIsSubmitting(false);
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#E8EEF8] text-[#0F172A]">
      {/* Fixed Top Bar */}
      <header
        style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50 }}
        className="flex h-14 w-full items-center justify-between border-b border-slate-200/80 bg-white/95 px-6 backdrop-blur sm:px-10"
      >
        <BrandLogo to="/" />
        {mode === 'verify-email' ||
        mode === 'forgot-password' ||
        mode === 'verify-reset-code' ||
        mode === 'reset-password' ? (
          <Link
            to="/employer/login"
            onClick={() => {
              setMode('login');
              setErrorBanner(null);
              setInfoBanner(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Sign in</span>
          </Link>
        ) : (
          <Link
            to="/employers"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to overview</span>
          </Link>
        )}
      </header>

      {/* Centered Split Auth Container */}
      <main className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-4 pt-20 pb-8 sm:px-6">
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

                <form
                  onSubmit={handleSubmit}
                  autoComplete="off"
                  className="mt-4 space-y-3"
                >
                  <div>
                    <label
                      htmlFor="employer-signup-name"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Full name
                    </label>
                    <input
                      id="employer-signup-name"
                      type="text"
                      required
                      autoComplete="off"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="John Doe"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="employer-signup-email"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Work email
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="employer-signup-email"
                        type="email"
                        required
                        autoComplete="off"
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        placeholder="johndoe@gmail.com"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="employer-signup-company"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Company name
                    </label>
                    <input
                      id="employer-signup-company"
                      type="text"
                      required
                      autoComplete="off"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Company name"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="employer-signup-industry"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Industry
                    </label>
                    <input
                      id="employer-signup-industry"
                      type="text"
                      required
                      autoComplete="off"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      placeholder="e.g. Fintech, SaaS, EdTech"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="employer-signup-password"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Create password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="employer-signup-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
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
                    <p className="mt-1 text-[10px] text-slate-500">
                      Must be at least 12 characters.
                    </p>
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

            {mode === 'verify-email' && (
              <form onSubmit={handleSubmit} className="py-4 text-center">
                <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">
                  Verify your email
                </h1>
                <p className="mx-auto mt-1.5 max-w-[260px] text-[11px] leading-relaxed text-slate-500">
                  Check your inbox we have sent a verification code to{' '}
                  <span className="font-medium text-slate-700">
                    {pendingSignup?.email || workEmail || 'Zainab@company.com'}
                  </span>
                </p>

                {errorBanner && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{errorBanner}</span>
                  </div>
                )}

                {infoBanner && (
                  <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800">
                    {infoBanner}
                  </div>
                )}

                <div
                  className="mt-6 flex items-center justify-center gap-2"
                  onPaste={handleOtpPaste}
                >
                  {otpDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        otpRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      aria-label={`Verification digit ${index + 1}`}
                      value={digit}
                      onChange={(e) => handleOtpChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      className="h-10 w-9 rounded-md border border-slate-200/90 bg-[#EDF1EF] text-center text-sm font-semibold text-[#0F172A] transition-colors focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={
                    isSubmitting || otpDigits.join('').length !== OTP_LENGTH
                  }
                  className="mt-5 w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-50"
                >
                  {isSubmitting ? 'Verifying...' : 'Verify & continue'}
                </button>

                <p className="mt-5 text-[11px] text-slate-500">
                  Didn&apos;t get it?{' '}
                  <button
                    type="button"
                    disabled={isResending}
                    onClick={() => void handleResendOtp()}
                    className="font-semibold text-[#0F172A] hover:underline disabled:opacity-50"
                  >
                    {isResending ? 'Resending...' : 'Resend link'}
                  </button>
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorBanner(null);
                    setInfoBanner(null);
                  }}
                  className="mt-2.5 text-[10px] font-medium text-[#1F53C4] hover:underline"
                >
                  Change email address
                </button>
              </form>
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

                <form
                  onSubmit={handleSubmit}
                  autoComplete="off"
                  className="mt-4 space-y-3"
                >
                  <div>
                    <label
                      htmlFor="employer-login-email"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Work email
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="employer-login-email"
                        type="email"
                        required
                        autoComplete="off"
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        placeholder="johndoe@gmail.com"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="employer-login-password"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="employer-login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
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
                    <p className="mt-1 text-[10px] text-slate-500">
                      At least 12 characters.
                    </p>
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
                    {isSubmitting
                      ? 'Signing in...'
                      : 'Sign in to employer portal'}
                  </button>
                </form>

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

            {mode === 'forgot-password' && (
              <div>
                <span className="inline-block rounded bg-[#1F53C4] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  Employer portal
                </span>
                <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#0F172A]">
                  Reset password
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Enter your registered work email and we&apos;ll send a 6-digit
                  reset code for your employer account.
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

                <form
                  onSubmit={handleSubmit}
                  autoComplete="off"
                  className="mt-4 space-y-3.5"
                >
                  <div>
                    <label
                      htmlFor="employer-forgot-email"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Work email
                    </label>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="employer-forgot-email"
                        type="email"
                        required
                        autoComplete="off"
                        value={workEmail}
                        onChange={(e) => setWorkEmail(e.target.value)}
                        placeholder="johndoe@gmail.com"
                        className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
                  >
                    {isSubmitting
                      ? 'Sending code...'
                      : 'Send 6-digit reset code'}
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

            {mode === 'verify-reset-code' && (
              <form onSubmit={handleSubmit} className="py-4 text-center">
                <h1 className="text-lg font-bold tracking-tight text-[#0F172A]">
                  Verify reset code
                </h1>
                <p className="mx-auto mt-1.5 max-w-[270px] text-[11px] leading-relaxed text-slate-500">
                  {infoBanner ||
                    'Enter the 6-digit reset code sent to'}{' '}
                  {workEmail && (
                    <span className="font-medium text-slate-700">
                      {workEmail}
                    </span>
                  )}
                </p>

                {errorBanner && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{errorBanner}</span>
                  </div>
                )}

                <div
                  className="mt-6 flex items-center justify-center gap-2"
                  onPaste={handleResetOtpPaste}
                >
                  {resetOtpDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        resetOtpRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      aria-label={`Employer reset digit ${index + 1}`}
                      value={digit}
                      onChange={(e) =>
                        handleResetOtpChange(index, e.target.value)
                      }
                      onKeyDown={(e) => handleResetOtpKeyDown(index, e)}
                      className="h-10 w-9 rounded-md border border-slate-200 bg-[#EDF1EF] text-center text-sm font-semibold text-[#0F172A] transition-colors focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={resetOtpDigits.join('').length !== OTP_LENGTH}
                  className="mt-5 w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-50"
                >
                  Continue to set password
                </button>

                <p className="mt-5 text-[11px] text-slate-500">
                  Didn&apos;t get it?{' '}
                  <button
                    type="button"
                    disabled={isResending}
                    onClick={() => void handleResendResetCode()}
                    className="font-semibold text-[#0F172A] hover:underline disabled:opacity-50"
                  >
                    {isResending ? 'Resending...' : 'Resend code'}
                  </button>
                </p>
              </form>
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
                  Create a new password for{' '}
                  <span className="font-medium text-slate-700">
                    {workEmail || 'your employer account'}
                  </span>
                  .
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

                <form
                  onSubmit={handleSubmit}
                  autoComplete="off"
                  className="mt-4 space-y-3"
                >
                  <div>
                    <label
                      htmlFor="employer-reset-password"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      New password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="employer-reset-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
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
                    <p className="mt-1 text-[10px] text-slate-500">
                      Must be at least 12 characters.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="employer-reset-confirm"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      Confirm new password
                    </label>
                    <div className="relative mt-1">
                      <Lock className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="employer-reset-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="At least 12 characters"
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
                    <p className="mt-1 text-[10px] text-slate-500">
                      Must match your new password (at least 12 characters).
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="mt-1 w-full rounded-lg bg-[#1F53C4] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:opacity-60"
                  >
                    {isSubmitting ? 'Updating password...' : 'Update password'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      setMode('verify-reset-code');
                      requestAnimationFrame(() => resetOtpRefs.current[0]?.focus());
                    }}
                    className="w-full py-1 text-[11px] font-medium text-slate-600 hover:text-[#0F172A]"
                  >
                    Change verification code
                  </button>
                </form>

                <p className="mt-3 text-center text-[11px]">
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