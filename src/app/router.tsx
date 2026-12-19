import { useEffect, useState } from 'react';
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  Link,
  useParams,
  useNavigate,
  useLocation,
} from 'react-router-dom';
import {
  ShieldCheck,
  GitCommitHorizontal,
  FileSearch,
  Scale,
  ArrowRight,
  Sparkles,
  Menu,
  X,
} from 'lucide-react';
import { useAuthSession } from './providers';
import type { UserRole } from '../types/sprint';
import { LandingPage } from '../features/auth/LandingPage';
import { AuthPage } from '../features/auth/AuthPage';
import { EmployerAuthPage } from '../features/employer/EmployerAuthPage';
import { EmployerDashboard } from '../features/employer/pages/EmployerDashboard';
import { CandidateDashboard } from '../features/candidate/pages/CandidateDashboard';
import { SprintWorkspacePage } from '../features/candidate/pages/SprintWorkspacePage';
import { FeedbackReportPage } from '../features/candidate/pages/FeedbackReportPage';
import { AdminLoginPage } from '../features/admin/pages/AdminLoginPage';
import { BrandLogo } from '../components/BrandLogo';
import { AdminDashboard } from '../features/admin/pages/AdminDashboard';

const EMPLOYER_AUTH_PATH = '/employer/signup';
const EMPLOYER_HERO_IMAGE = '/employer-hero.jpg';

const SPRINT_METRICS = [
  { label: 'Test & Event Logic', value: '96%' },
  { label: 'Experiment Design', value: '91%' },
  { label: 'SQL & Data Hygiene', value: '94%' },
];

const INTEGRITY_PILLARS = [
  {
    title: 'Incremental commit cadence',
    description:
      'Track how a candidate iteratively builds and debugs over time rather than pasting a single final blob.',
    icon: GitCommitHorizontal,
  },
  {
    title: 'Similarity & plagiarism scan',
    description:
      'Automated checks flag copied repositories or template reuse before a dossier ever reaches your team.',
    icon: FileSearch,
  },
  {
    title: 'Transparent rubric weights',
    description:
      'Inspect exact test pass rules and criteria-level feedback instead of opaque black-box scores.',
    icon: Scale,
  },
];

const TESTIMONIALS = [
  {
    quote:
      '"We used to spend 15 hours a week screening CVs for junior backend roles. With VettedSprint, we interviewed four candidates who had already shipped working code."',
    author: 'Zainab Bello',
    role: 'Hiring Lead · KoraPay',
  },
  {
    quote:
      '"The anti-malpractice telemetry gave our engineering managers real confidence hiring across Lagos, Accra, and Nairobi without extra coding rounds."',
    author: 'David Chen',
    role: 'VP Engineering · Credway',
  },
  {
    quote:
      '"Seeing how a candidate structures a 4-day funnel diagnostic before the first call is infinitely more reliable than a resume bullet point."',
    author: 'Nadia Mansour',
    role: 'Head of Data · Paypoint Africa',
  },
];

function EmployerLandingPage() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const goToEmployerAuth = () => {
    setMobileMenuOpen(false);
    navigate(EMPLOYER_AUTH_PATH);
  };

  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      {/* Fixed Top Navigation */}
      <header
        style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50 }}
        className="h-16 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur"
      >
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandLogo to="/" />

          <nav className="hidden items-center gap-6 text-xs font-medium text-slate-600 md:flex">
            <a href="#workflow" className="hover:text-[#0F172A]">
              Vetted workflow
            </a>
            <a href="#integrity" className="hover:text-[#0F172A]">
              Anti-malpractice
            </a>
            <Link to="/" className="hover:text-[#0F172A]">
              For Candidate
            </Link>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link
              to="/employer/login"
              className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign in
            </Link>
            <button
              type="button"
              onClick={goToEmployerAuth}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F53C4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1944A3]"
            >
              <span>Post a role</span>
            </button>
          </div>

          {/* Mobile-only Hamburger Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="router-employer-mobile-drawer"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile-only Right-Aligned Hamburger Drawer */}
      {mobileMenuOpen && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 60 }}
          className="flex justify-end md:hidden"
        >
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-950/40"
          />

          <nav
            id="router-employer-mobile-drawer"
            aria-label="Mobile employer navigation"
            className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col justify-between border-l border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <BrandLogo to="/" />
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-6 flex flex-col space-y-2 text-sm font-medium text-slate-700">
                <a
                  href="#workflow"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 hover:bg-slate-50 hover:text-[#0F172A]"
                >
                  Vetted workflow
                </a>
                <a
                  href="#integrity"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 hover:bg-slate-50 hover:text-[#0F172A]"
                >
                  Anti-malpractice
                </a>
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 hover:bg-slate-50 hover:text-[#0F172A]"
                >
                  For Candidate
                </Link>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-slate-100 pt-5">
              <Link
                to="/employer/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Sign in
              </Link>
              <button
                type="button"
                onClick={goToEmployerAuth}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1F53C4] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1944A3]"
              >
                <span>Post a role</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </nav>
        </div>
      )}

      <div className="overflow-x-clip">
        <section className="border-b border-slate-200/70 bg-[#F4F8F7] pt-24 pb-10 sm:pt-28 sm:pb-14 lg:pt-32">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 sm:gap-10 sm:px-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              <h1 className="text-3xl leading-[1.12] font-bold tracking-tight text-[#0F172A] sm:text-[42px]">
                Hire emerging talent on shipped work, not guesswork.
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-slate-600">
                Stop sifting through hundreds of unverified CVs. Attach a 3–7 day
                practical simulation to your job opening and review rubric-scored,
                integrity-checked candidate dossiers.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={goToEmployerAuth}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1F53C4] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1944A3] sm:w-auto"
                >
                  <span>Post a role</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={goToEmployerAuth}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 sm:w-auto"
                >
                  <span>Explore vetted pool</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-slate-200/80 pt-5 sm:gap-4">
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">65% faster</p>
                  <p className="text-[11px] text-slate-600">Interview shortlisting</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#0B7B71]">AI + Rubric</p>
                  <p className="text-[11px] text-slate-600">Calibrated scoring</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-[#1F53C4]">100%</p>
                  <p className="text-[11px] text-slate-600">Audit telemetry</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-sm">
                <img
                  src={EMPLOYER_HERO_IMAGE}
                  alt="Employer hiring team reviewing vetted sprint dossiers"
                  className="h-60 w-full rounded-xl object-cover object-center sm:h-80"
                />
              </div>
            </div>
          </div>
        </section>

        <section id="workflow" className="scroll-mt-20 py-12 sm:py-16">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 sm:gap-10 sm:px-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Screen on real deliverables before the first call.
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Traditional resumes rarely reflect practical ability across
                borders. VettedSprint lets your team evaluate candidates on the
                exact tasks they will perform in week one.
              </p>

              <div className="space-y-3 pt-2">
                <div className="rounded-xl border border-slate-200 bg-[#FAFBFB] p-4">
                  <p className="text-xs font-bold text-[#0F172A]">
                    1. Attach a sprint to your job post
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    Pick from our verified practical sprint library or configure
                    custom rubric weights.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#FAFBFB] p-4">
                  <p className="text-xs font-bold text-[#0F172A]">
                    2. Compare standardized dossiers
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    Review automated test results, rubric notes, and commit
                    history side by side.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                      Sample Dossier
                    </span>
                    <h3 className="text-base font-bold text-[#0F172A]">
                      Checkout Funnel Diagnostics Sprint
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCECE9] px-3 py-1 text-[11px] font-semibold text-[#0B7B71]">
                    <Sparkles className="h-3 w-3" />
                    Rubric Verified
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {SPRINT_METRICS.map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-xl border border-slate-200/80 bg-[#F4F8F7] p-4"
                    >
                      <p className="text-[11px] font-medium text-slate-600">
                        {metric.label}
                      </p>
                      <p className="mt-1.5 text-2xl font-bold text-[#0B7B71]">
                        {metric.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex flex-col items-start justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                  <p className="text-xs text-slate-600">
                    <span className="font-semibold text-[#0F172A]">
                      Kwame Mensah
                    </span>{' '}
                    · Accra, GH · 28 mins
                  </p>
                  <button
                    type="button"
                    onClick={goToEmployerAuth}
                    className="w-full rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C] sm:w-auto"
                  >
                    Open candidate dossier
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="integrity" className="scroll-mt-20 bg-[#F4F8F7] py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Built-in assessment integrity
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Every sprint is backed by transparent anti-malpractice signals so
                your hiring team can trust remote submissions.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 sm:mt-10 md:grid-cols-3">
              {INTEGRITY_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="rounded-xl border border-slate-200/80 bg-white p-6"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#DCECE9] text-[#0B7B71]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="mt-4 text-sm font-bold text-[#0F172A]">
                      {pillar.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {pillar.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="bg-white py-12 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-xl text-center">
              <h2 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                Trusted by remote and onsite hiring teams
              </h2>
              <p className="mt-2 text-xs text-slate-600">
                What engineering leads and recruiters say after switching from CV
                screening to VettedSprint.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 sm:mt-10 md:grid-cols-3">
              {TESTIMONIALS.map((item) => (
                <div
                  key={item.author}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-[#FAFBFB] p-6"
                >
                  <p className="text-xs leading-relaxed text-slate-700">
                    {item.quote}
                  </p>
                  <div className="mt-5 border-t border-slate-200/70 pt-3.5">
                    <p className="text-xs font-bold text-[#0F172A]">
                      {item.author}
                    </p>
                    <p className="text-[11px] text-slate-500">{item.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#1F53C4] py-10 text-white sm:py-12">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-6">
            <div>
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Cut screening time on your next hire.
              </h2>
              <p className="mt-1 text-xs text-blue-100">
                Publish a role with a practical sprint or browse our pool of
                verified emerging-market talent.
              </p>
            </div>
            <button
              type="button"
              onClick={goToEmployerAuth}
              className="w-full rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-[#1F53C4] hover:bg-blue-50 sm:w-auto"
            >
              Post a role
            </button>
          </div>
        </section>

        <footer className="border-t border-slate-200 bg-white py-12 text-xs text-slate-600">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            <div className="space-y-2">
              <BrandLogo to="/" />
              <p className="text-[11px] leading-relaxed text-slate-500">
                Connecting emerging-market talent with global teams through
                verifiable work samples.
              </p>
            </div>

            <div className="space-y-2">
              <p className="font-bold text-[#0F172A]">Employers</p>
              <ul className="space-y-1.5 text-[11px]">
                <li>
                  <Link to="/employers" className="hover:text-[#0F172A]">
                    VettedSprint for employers
                  </Link>
                </li>
                <li>
                  <Link to={EMPLOYER_AUTH_PATH} className="hover:text-[#0F172A]">
                    Employer dashboard
                  </Link>
                </li>
                <li>
                  <Link to={EMPLOYER_AUTH_PATH} className="hover:text-[#0F172A]">
                    Post a job &amp; sprint
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <p className="font-bold text-[#0F172A]">Candidates</p>
              <ul className="space-y-1.5 text-[11px]">
                <li>
                  <Link to="/candidate/openings" className="hover:text-[#0F172A]">
                    Micro-sprint catalog
                  </Link>
                </li>
                <li>
                  <Link to="/candidate/dashboard" className="hover:text-[#0F172A]">
                    Open roles
                  </Link>
                </li>
                <li>
                  <Link to="/candidate/profile" className="hover:text-[#0F172A]">
                    Verified profile
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <p className="font-bold text-[#0F172A]">Account</p>
              <ul className="space-y-1.5 text-[11px]">
                <li>
                  <Link to="/employer/login" className="hover:text-[#0F172A]">
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link to={EMPLOYER_AUTH_PATH} className="hover:text-[#0F172A]">
                    Create account
                  </Link>
                </li>
                <li>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <ShieldCheck className="h-3 w-3 text-[#0B7B71]" />
                    <span>Integrity assured</span>
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mx-auto mt-10 max-w-6xl border-t border-slate-100 px-4 pt-6 text-center text-[11px] text-slate-400 sm:px-6">
            © 2026 VettedSprint. All Rights Reserved.
          </div>
        </footer>
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 text-center text-slate-900">
      <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">404</p>
      <h1 className="mt-2 text-xl font-semibold text-slate-900">Page not found</h1>
      <p className="mt-1 text-sm text-slate-600">
        The page you requested does not exist or has been moved.
      </p>
      <Link
        to="/"
        className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
      >
        Return Home
      </Link>
    </div>
  );
}

/** Guards Candidate & Employer routes */
function RoleGuard({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const { isAuthenticated, role } = useAuthSession();
  const location = useLocation();

  if (!isAuthenticated) {
    const loginPath = location.pathname.startsWith('/employer')
      ? '/employer/login'
      : '/login';
    return <Navigate to={loginPath} replace />;
  }

  if (!allowedRoles.includes(role)) {
    const fallbackPath =
      role === 'admin'
        ? '/admin'
        : role === 'employer'
          ? '/employer'
          : '/candidate/dashboard';
    return <Navigate to={fallbackPath} replace />;
  }

  return <Outlet />;
}

/** Prevents direct navigation to the sprint workspace until an assessment is started */
function WorkspaceGuard() {
  const hasStarted =
    typeof window !== 'undefined' &&
    sessionStorage.getItem('vettedsprint_started_assessment') === 'true';

  if (!hasStarted) {
    return <Navigate to="/candidate/openings" replace />;
  }

  return <Outlet />;
}

/**
- Strict Admin Guard:
- Masks /admin routes as 404 if a Candidate or Employer attempts to access them,
- and sends unauthenticated visitors to the private /admin/login page.
 */
function AdminOnlyGuard() {
  const { role, isAuthenticated } = useAuthSession();

  // Temporary local dev preview bypass — never active in production builds
  const bypassAuth =
    import.meta.env.DEV &&
    import.meta.env.VITE_BYPASS_ADMIN_AUTH === 'true';

  if (bypassAuth) {
    return <Outlet />;
  }

  if (!isAuthenticated || role !== 'admin') {
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
}

function PublicAndUserShell({
  title,
  subtitle,
  links = [],
}: {
  title: string;
  subtitle: string;
  links?: { label: string; to: string }[];
}) {
  const { role, loginAs } = useAuthSession();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 text-xs">
        <span className="font-semibold text-slate-900">VettedSprint</span>
        <div className="flex items-center gap-2">
          <span className="text-slate-500">Role: {role}</span>
          <button
            type="button"
            onClick={() => loginAs('candidate', 'Amina Bello')}
            className="rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50"
          >
            Candidate View
          </button>
          <button
            type="button"
            onClick={() => loginAs('employer', 'Hiring Lead')}
            className="rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50"
          >
            Employer View
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl p-8">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
          {links.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-3">
              {links.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function AdminShell({
  title,
  subtitle,
  links = [],
}: {
  title: string;
  subtitle: string;
  links?: { label: string; to: string }[];
}) {
  const { logout } = useAuthSession();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <span>VettedSprint</span>
          <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] text-indigo-700">
            Admin Console
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/admin/login');
          }}
          className="rounded border border-slate-200 px-2.5 py-1 text-slate-600 hover:bg-slate-50"
        >
          Sign Out
        </button>
      </header>

      <main className="mx-auto max-w-5xl p-8">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
          {links.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-3">
              {links.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function VerifiedReportRoute() {
  const { token } = useParams();
  return (
    <PublicAndUserShell
      title={`Verified Candidate Proof (${token})`}
      subtitle="Read-only verification report with rubric breakdown and integrity telemetry."
    />
  );
}

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  { path: '/employers', element: <EmployerLandingPage /> },
  { path: '/login', element: <AuthPage /> },
  { path: '/signup', element: <AuthPage /> },
  { path: '/forgot-password', element: <AuthPage /> },
  { path: '/reset-password', element: <AuthPage /> },
  { path: '/employer/login', element: <EmployerAuthPage /> },
  { path: '/employer/signup', element: <EmployerAuthPage /> },
  { path: '/employer/forgot-password', element: <EmployerAuthPage /> },
  { path: '/employer/reset-password', element: <EmployerAuthPage /> },
  { path: '/verify/:token', element: <VerifiedReportRoute /> },

  // Candidate Protected Flow — distinct routes for each sidebar destination
  {
    path: '/candidate',
    element: <RoleGuard allowedRoles={['candidate']} />,
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: 'dashboard', element: <CandidateDashboard /> },
      { path: 'openings', element: <CandidateDashboard /> },
      { path: 'assessments', element: <CandidateDashboard /> },
      { path: 'profile', element: <CandidateDashboard /> },
      {
        element: <WorkspaceGuard />,
        children: [
          { path: 'workspace', element: <Navigate to="workspace/sprint-1" replace /> },
          { path: 'workspace/:sprintId', element: <SprintWorkspacePage /> },
        ],
      },
      { path: 'reports', element: <FeedbackReportPage /> },
      { path: 'reports/:reportId', element: <FeedbackReportPage /> },
    ],
  },

  // Employer Protected Flow
  {
    path: '/employer',
    element: <RoleGuard allowedRoles={['employer']} />,
    children: [
      { index: true, element: <Navigate to="pool" replace /> },
      { path: 'pool', element: <EmployerDashboard /> },
      { path: 'jobs', element: <EmployerDashboard /> },
      { path: 'post', element: <EmployerDashboard /> },
      { path: 'dossier', element: <EmployerDashboard /> },
      { path: 'shortlisted', element: <EmployerDashboard /> },
      { path: 'company', element: <EmployerDashboard /> },
      { path: 'submissions', element: <EmployerDashboard /> },
      { path: 'rubrics', element: <EmployerDashboard /> },
    ],
  },

  // Isolated Admin Entry & Protected Flow
  { path: '/admin/login', element: <AdminLoginPage /> },
  {
    path: '/admin',
    element: <AdminOnlyGuard />,
    children: [
      { index: true, element: <AdminDashboard /> },
      {
        path: 'score/:submissionId',
        element: (
          <AdminShell
            title="Split-Screen Scoring Studio"
            subtitle="Inspect candidate artifact + Explanation of Approach alongside rubric scoring controls."
          />
        ),
      },
    ],
  },

  { path: '*', element: <NotFoundPage /> },
]);