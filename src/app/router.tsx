import {
  createBrowserRouter,
  Navigate,
  Outlet,
  Link,
  useParams,
  useNavigate,
  useLocation,
} from 'react-router-dom';
import { useAuthSession } from './providers';
import type { UserRole } from '../types/sprint';
import { LandingPage } from '../features/auth/LandingPage';
import { AuthPage } from '../features/auth/AuthPage';
import { EmployerAuthPage } from '../features/employer/EmployerAuthPage';
import { EmployerLandingPage } from '../features/employer/pages/EmployerLandingPage';
import { EmployerDashboard } from '../features/employer/pages/EmployerDashboard';
import { CandidateDashboard } from '../features/candidate/pages/CandidateDashboard';
import { SprintWorkspacePage } from '../features/candidate/pages/SprintWorkspacePage';
import { FeedbackReportPage } from '../features/candidate/pages/FeedbackReportPage';
import { AdminLoginPage } from '../features/admin/pages/AdminLoginPage';
import { AdminDashboard } from '../features/admin/pages/AdminDashboard';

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
 * Strict Admin Guard:
 * - Sends unauthenticated or non-admin visitors to the private /admin/login page.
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