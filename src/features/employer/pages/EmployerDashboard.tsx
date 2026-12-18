import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Users,
  Briefcase,
  PlusCircle,
  FileSearch,
  UserCheck,
  Building2,
  LogOut,
  Search,
  Sparkles,
  Plus,
  Trash2,
  ArrowLeft,
  Bookmark,
  Check,
  ShieldCheck,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import { useJobsList } from '../../../hooks/useJobsList';
import { setEmployerSprintDuration } from '../../../utils/sprintTimer';
import {
  readAllSprintSubmissions,
  readSubmissionRecordsBySprintId,
  SUBMISSIONS_UPDATED_EVENT,
  type SprintSubmissionRecord,
  type SubmittedFileSnapshot,
  type UxArtboardSnapshot,
  type UxArtboardStateId,
} from '../../../utils/sprintSubmissions';

type EmployerSection =
  | 'vetted-talent'
  | 'posted-jobs'
  | 'post-job'
  | 'candidate-dossier'
  | 'shortlisted'
  | 'company-profile';

type TrackFilter = 'All tracks' | 'Backend' | 'Data Analysis' | 'Product';
type JobStatusFilter = 'All roles' | 'Live' | 'Closed';

interface RubricRow {
  id: string;
  name: string;
  weight: number;
}

interface RequirementItem {
  id: string;
  title: string;
  detail: string;
}

interface UxCanvasChecks {
  preserveState: boolean;
  recoveryCta: boolean;
  a11yContrast: boolean;
}

interface VettedCandidateRow {
  id: string;
  code: string;
  locationTrack: string;
  track: Exclude<TrackFilter, 'All tracks'>;
  sprintName: string;
  duration: string;
  score: string;
  scoreTone: 'teal' | 'blue';
  integrity: 'Verified' | 'Flagged';
  roleTitle: string;
  submittedDate: string;
  submissionMethod: string;
  explanation: string;
  reportId?: string;
  files: SubmittedFileSnapshot[];
  uxScreens: UxArtboardSnapshot[];
  uxChecks: UxCanvasChecks;
  criteria: { label: string; weight: string; score: number; note: string }[];
  commits: string;
  plagiarism: string;
  declaration: string;
}

interface PostedJobRow {
  id: string;
  title: string;
  company: string;
  location: string;
  compensation: string;
  workType: string;
  sprintName: string;
  sprintBadge: string;
  sprintSummary: string;
  submissionsCount: number;
  verifiedCount: number;
  status: 'Live' | 'Closed';
  closedReason?: string;
  accessOpen: boolean;
}

interface ShortlistedRow {
  id: string;
  code: string;
  score: string;
  statusPill: string;
  statusTone: 'teal' | 'mint' | 'blue';
  metaLine: string;
  roleLine: string;
  scheduleLine?: string;
  track: Exclude<TrackFilter, 'All tracks'>;
  primaryAction: 'Send invite' | 'Reschedule' | 'Confirm availability';
  primaryTone: 'blue' | 'mint';
}

interface EmployerJobOption {
  id: string;
  title: string;
}

const UX_STATE_ORDER: UxArtboardStateId[] = [
  'empty',
  'uploading',
  'error',
  'verified',
];

function EmployerJobsAndShortlistsSection({
  jobs,
}: {
  jobs: EmployerJobOption[];
}) {
  if (jobs.length === 0) return null;

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[#0F172A]">
          Active roles linked to shortlists
        </h2>
        <span className="text-[11px] font-medium text-slate-500">
          {jobs.length} role{jobs.length === 1 ? '' : 's'}
        </span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {jobs.map((job) => (
          <span
            key={job.id}
            className="rounded-full bg-[#F1F5F9] px-3 py-1 text-[11px] font-medium text-slate-700"
          >
            {job.title}
          </span>
        ))}
      </div>
    </section>
  );
}

const NAV_ITEMS: {
  id: EmployerSection;
  label: string;
  icon: typeof Users;
}[] = [
  { id: 'vetted-talent', label: 'Vetted talent', icon: Users },
  { id: 'posted-jobs', label: 'Posted jobs', icon: Briefcase },
  { id: 'post-job', label: 'Post job & sprint', icon: PlusCircle },
  { id: 'candidate-dossier', label: 'Candidate dossier', icon: FileSearch },
  { id: 'shortlisted', label: 'Shortlisted candidates', icon: UserCheck },
  { id: 'company-profile', label: 'Company profile', icon: Building2 },
];

function resolveInitialSection(pathname: string): EmployerSection {
  if (
    pathname.includes('/employer/jobs') ||
    pathname.includes('/posted-jobs')
  ) {
    return 'posted-jobs';
  }
  if (pathname.includes('/employer/post')) {
    return 'post-job';
  }
  if (pathname.includes('/employer/dossier')) {
    return 'candidate-dossier';
  }
  if (pathname.includes('/employer/shortlisted')) {
    return 'shortlisted';
  }
  if (pathname.includes('/employer/profile')) {
    return 'company-profile';
  }
  return 'vetted-talent';
}

function isMissingRouteError(message: string | null): boolean {
  if (!message) return false;
  const normalized = message.trim().toLowerCase();
  return (
    normalized === 'route not found' ||
    normalized.includes('route not found') ||
    normalized.includes('not found') ||
    normalized.includes('404')
  );
}

export interface ActiveEmployerSession {
  id: string;
  contactName: string;
  email: string;
  companyName: string;
}

const EMPLOYER_PROFILES_BY_ID_KEY = 'vettedsprint_employer_profiles_by_id';
const ACTIVE_EMPLOYER_ID_KEY = 'vettedsprint_active_employer_id';
const EMPLOYER_AUTH_KEY = 'vettedsprint_employer_auth';
const EMPLOYER_POSTED_LISTS_BY_ID_KEY =
  'vettedsprint_employer_posted_lists_by_id';
const EMPLOYER_JOBS_BY_ID_KEY = 'vettedsprint_employer_jobs_by_id';

export function readActiveEmployerSession(): ActiveEmployerSession | null {
  if (typeof window === 'undefined') return null;

  try {
    const authRaw = localStorage.getItem(EMPLOYER_AUTH_KEY);
    const parsedAuth = authRaw
      ? (JSON.parse(authRaw) as {
          id?: string;
          workEmail?: string;
          email?: string;
          companyName?: string;
          contactName?: string;
          fullName?: string;
        })
      : null;

    const activeId = (
      localStorage.getItem(ACTIVE_EMPLOYER_ID_KEY) ||
      parsedAuth?.id ||
      parsedAuth?.workEmail ||
      parsedAuth?.email ||
      ''
    )
      .trim()
      .toLowerCase();

    const profilesRaw = localStorage.getItem(EMPLOYER_PROFILES_BY_ID_KEY);
    const profilesMap = profilesRaw
      ? (JSON.parse(profilesRaw) as Record<
          string,
          {
            id?: string;
            fullName?: string;
            contactName?: string;
            email?: string;
            companyName?: string;
          }
        >)
      : null;

    const matchedProfile =
      activeId && profilesMap ? profilesMap[activeId] : null;

    const email = (
      matchedProfile?.email ||
      parsedAuth?.workEmail ||
      parsedAuth?.email ||
      ''
    ).trim();

    const contactName = (
      matchedProfile?.fullName ||
      matchedProfile?.contactName ||
      parsedAuth?.contactName ||
      parsedAuth?.fullName ||
      ''
    ).trim();

    const companyName = (
      matchedProfile?.companyName ||
      parsedAuth?.companyName ||
      ''
    ).trim();

    if (!email && !contactName && !companyName) {
      return null;
    }

    return {
      id: activeId || email.toLowerCase(),
      contactName: contactName || 'Hiring Lead',
      email,
      companyName: companyName || 'Employer Workspace',
    };
  } catch {
    return null;
  }
}

function resolveEmployerScopeId(): string {
  const session = readActiveEmployerSession();
  if (session?.id) return session.id.trim().toLowerCase();
  if (session?.email) return session.email.trim().toLowerCase();
  return 'default-employer';
}

function readEmployerPostedJobs(employerId: string): PostedJobRow[] {
  if (typeof window === 'undefined' || !employerId) return [];
  try {
    const raw = localStorage.getItem(EMPLOYER_POSTED_LISTS_BY_ID_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is PostedJobRow =>
        Boolean(item && typeof item === 'object'),
      );
    }
    if (parsed && typeof parsed === 'object') {
      const map = parsed as Record<string, unknown>;
      const list = map[employerId];
      return Array.isArray(list) ? (list as PostedJobRow[]) : [];
    }
    return [];
  } catch {
    return [];
  }
}

function writeEmployerPostedJobs(
  employerId: string,
  jobs: PostedJobRow[],
): void {
  if (typeof window === 'undefined' || !employerId) return;
  try {
    const raw = localStorage.getItem(EMPLOYER_POSTED_LISTS_BY_ID_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    const map: Record<string, unknown> =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};

    map[employerId] = jobs;

    for (const job of jobs) {
      map[job.id] = {
        id: job.id,
        jobId: job.id,
        status: job.status,
        accessOpen: job.accessOpen,
      };
    }

    localStorage.setItem(EMPLOYER_POSTED_LISTS_BY_ID_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function writePublishedEmployerJobBrief(
  jobId: string,
  brief: {
    id: string;
    sprintId: string;
    title: string;
    company: string;
    location: string;
    workType: string;
    compensation: string;
    sprintName: string;
    durationMinutes: number;
    description: string;
    objective: string;
    apiIntegration: string;
    roleExpectations: string;
    deliverables: string[];
    instructions: string[];
    requirements: string[];
    starterResources: { file: string; tag: string; content?: string }[];
    rubric: { title: string; weight: string; description: string }[];
  },
): void {
  if (typeof window === 'undefined' || !jobId) return;
  try {
    const raw = localStorage.getItem(EMPLOYER_JOBS_BY_ID_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    map[jobId] = brief;
    localStorage.setItem(EMPLOYER_JOBS_BY_ID_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function persistEmployerProfileRecord(
  employerId: string,
  payload: { contactName: string; email: string; companyName: string },
): void {
  if (typeof window === 'undefined' || !employerId) return;
  try {
    const raw = localStorage.getItem(EMPLOYER_PROFILES_BY_ID_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<
          string,
          {
            id?: string;
            fullName?: string;
            contactName?: string;
            email?: string;
            companyName?: string;
          }
        >)
      : {};
    map[employerId] = {
      ...(map[employerId] ?? {}),
      id: employerId,
      fullName: payload.contactName,
      contactName: payload.contactName,
      email: payload.email,
      companyName: payload.companyName,
    };
    localStorage.setItem(EMPLOYER_PROFILES_BY_ID_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function extractFilledUxScreens(
  record: SprintSubmissionRecord,
): UxArtboardSnapshot[] {
  const screens = record.uxCanvas?.screens;
  if (!screens) return [];

  return UX_STATE_ORDER.map((id) => screens[id])
    .filter((screen): screen is UxArtboardSnapshot => Boolean(screen))
    .filter(
      (screen) =>
        screen.title.trim().length > 0 ||
        screen.helper.trim().length > 0 ||
        screen.ctaLabel.trim().length > 0 ||
        screen.secondaryLabel.trim().length > 0,
    );
}

function readSubmittedCandidatesFromStorage(): VettedCandidateRow[] {
  const records = readAllSprintSubmissions();
  return records
    .slice()
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .map((sub, idx) => {
      const mins = Math.max(1, Math.round((sub.elapsedSeconds || 0) / 60));
      const pct =
        sub.totalDeliverables > 0
          ? Math.round(
              (sub.completedDeliverables / sub.totalDeliverables) * 100,
            )
          : 80;

      const lowerTrack = (sub.trackLabel || '').toLowerCase();
      const track: Exclude<TrackFilter, 'All tracks'> =
        lowerTrack.includes('data')
          ? 'Data Analysis'
          : lowerTrack.includes('product') || lowerTrack.includes('ux')
            ? 'Product'
            : 'Backend';

      return {
        id: sub.submissionId || `sub-${idx + 1}`,
        code: `CAND-${String(idx + 1).padStart(3, '0')}`,
        locationTrack: `Lagos · ${sub.trackLabel || 'Assessment'}`,
        track,
        sprintName: `${sub.roleTitle} (${sub.trackLabel})`,
        duration: `${mins} min`,
        score: `${pct}/100`,
        scoreTone: pct >= 85 ? 'teal' : 'blue',
        integrity: 'Verified',
        roleTitle: sub.roleTitle,
        submittedDate: new Date(sub.submittedAt).toLocaleDateString(),
        submissionMethod: 'Workspace Submission',
        reportId: sub.reportId,
        files: sub.files ?? [],
        uxScreens: extractFilledUxScreens(sub),
        uxChecks: {
          preserveState: Boolean(sub.uxCanvas?.checks?.preserveState),
          recoveryCta: Boolean(sub.uxCanvas?.checks?.recoveryCta),
          a11yContrast: Boolean(sub.uxCanvas?.checks?.a11yContrast),
        },
        explanation:
          sub.approachExplanation ||
          sub.notes ||
          'Submitted workspace deliverables without an approach explanation.',
        criteria: [
          {
            label: 'Deliverables Completed',
            weight: '100%',
            score: pct,
            note: `${sub.completedDeliverables} of ${sub.totalDeliverables} deliverables completed`,
          },
        ],
        commits: `${sub.completedDeliverables}/${sub.totalDeliverables} deliverables`,
        plagiarism: 'Clean',
        declaration: 'Submitted via VettedSprint Workspace',
      };
    });
}

export function EmployerDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const initialEmployerSession = useMemo(() => readActiveEmployerSession(), []);

  const [activeEmployerId, setActiveEmployerId] = useState<string>(() =>
    resolveEmployerScopeId(),
  );

  const [postedJobs, setPostedJobs] = useState<PostedJobRow[]>(() =>
    readEmployerPostedJobs(resolveEmployerScopeId()),
  );

  const {
    jobs: backendJobs,
    isLoading: jobsLoading,
    error: jobsError,
    refetch: refetchJobs,
  } = useJobsList();

  const [activeNav, setActiveNav] = useState<EmployerSection>(() =>
    resolveInitialSection(location.pathname),
  );

  const [vettedCandidates, setVettedCandidates] = useState<
    VettedCandidateRow[]
  >(() => readSubmittedCandidatesFromStorage());
  const [shortlistedRows, setShortlistedRows] = useState<ShortlistedRow[]>([]);
  const [selectedJobForApplicants, setSelectedJobForApplicants] =
    useState<PostedJobRow | null>(null);

  const [trackFilter, setTrackFilter] = useState<TrackFilter>('All tracks');
  const [candidateSearch, setCandidateSearch] = useState('');

  const [jobStatusFilter, setJobStatusFilter] =
    useState<JobStatusFilter>('All roles');
  const [jobSearch, setJobSearch] = useState('');

  const [shortlistTrack, setShortlistTrack] =
    useState<TrackFilter>('All tracks');
  const [shortlistedIds, setShortlistedIds] = useState<string[]>([]);
  const [selectedCandidate, setSelectedCandidate] =
    useState<VettedCandidateRow | null>(null);
  const [dossierNote, setDossierNote] = useState('');
  const [savedNotesByCandidate, setSavedNotesByCandidate] = useState<
    Record<string, string>
  >({});

  // Post job & sprint form state (fully editable)
  const [jobTitle, setJobTitle] = useState('Junior Backend Engineer (Node.js)');
  const [companyName, setCompanyName] = useState(
    initialEmployerSession?.companyName || 'KoraPay (EMEA)',
  );
  const [compensationRange, setCompensationRange] = useState('#250000');
  const [jobLocation, setJobLocation] = useState('Lagos');
  const [workType, setWorkType] = useState('Remote');
  const [roleSummary, setRoleSummary] = useState(
    'Join our payments infrastructure team building high-throughput API gateways and resilient webhook pipelines.',
  );

  const [sprintChallenge, setSprintChallenge] = useState(
    'API Rate-Limiter Middleware',
  );
  const [objectiveText, setObjectiveText] = useState(
    'Implement a token-bucket rate limiter middleware in TypeScript (~30 min task) that enforces per API-key burst limits and returns Retry-After headers.',
  );
  const [apiIntegrationText, setApiIntegrationText] = useState(
    'Wire TokenBucketLimiter into the checkout endpoint and handle store adapter fallbacks cleanly.',
  );
  const [deliverablesList, setDeliverablesList] = useState<
    { id: string; label: string }[]
  >([
    { id: 'del-1', label: 'Setup Project' },
    { id: 'del-2', label: 'Token-Bucket Middleware' },
    { id: 'del-3', label: 'Retry-After Headers' },
    { id: 'del-4', label: 'Burst-Load Edge Tests' },
    { id: 'del-5', label: 'Explanation of Approach' },
  ]);
  const [roleExpectationsText, setRoleExpectationsText] = useState(
    'Backend Engineers must protect endpoints against bursts without blocking valid concurrent traffic.',
  );
  const [requirementsList, setRequirementsList] = useState<RequirementItem[]>([
    {
      id: 'req-1',
      title: '1. Bucket Capacity',
      detail:
        'Initialize each unseen API key with 20 tokens and deduct 1 token per request.',
    },
    {
      id: 'req-2',
      title: '2. Refill Rate',
      detail:
        'Refill continuously from elapsed ms since last refill, capped at 20.',
    },
    {
      id: 'req-3',
      title: '3. Limit Exceeded',
      detail: 'Return allowed: false, remaining: 0, and retryAfterSeconds.',
    },
    {
      id: 'req-4',
      title: '4. Store Adapter',
      detail:
        'Persist state via getOrCreate and save with clean fallback to MemoryStoreAdapter.',
    },
  ]);

  const [sprintDurationMinutes, setSprintDurationMinutes] =
    useState<string>('30');

  const [rubricRows, setRubricRows] = useState<RubricRow[]>([
    { id: 'r-1', name: 'Correctness & Edge Cases', weight: 40 },
    { id: 'r-2', name: 'Code Clarity & Modularity', weight: 35 },
    { id: 'r-3', name: 'Explanation of Approach', weight: 25 },
  ]);
  const [antiMalpracticeTelemetry, setAntiMalpracticeTelemetry] =
    useState(true);

  // Company profile state
  const [profileCompanyName, setProfileCompanyName] = useState(
    initialEmployerSession?.companyName || 'KoraPay',
  );
  const [hiringLead, setHiringLead] = useState(
    initialEmployerSession?.contactName || 'Zainab Bello',
  );
  const [workEmail, setWorkEmail] = useState(
    initialEmployerSession?.email || 'zainab@korapay.io',
  );
  const [industry, setIndustry] = useState('Payments Infrastructure');
  const [hiringRegions, setHiringRegions] = useState('Lagos, NG');
  const [minRubricScore, setMinRubricScore] = useState('85');
  const [antiMalpracticeMode, setAntiMalpracticeMode] = useState('Required');
  const [defaultSprintWindow, setDefaultSprintWindow] = useState('30 min');

  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    const syncWorkspaceState = () => {
      const session = readActiveEmployerSession();
      const nextEmployerId = resolveEmployerScopeId();

      setActiveEmployerId(nextEmployerId);
      setPostedJobs(readEmployerPostedJobs(nextEmployerId));
      setVettedCandidates(readSubmittedCandidatesFromStorage());

      if (!session) return;

      if (session.contactName) {
        setHiringLead(session.contactName);
      }
      if (session.email) {
        setWorkEmail(session.email);
      }
      if (session.companyName) {
        setProfileCompanyName(session.companyName);
        setCompanyName(session.companyName);
      }
    };

    syncWorkspaceState();
    window.addEventListener('storage', syncWorkspaceState);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, syncWorkspaceState);
    return () => {
      window.removeEventListener('storage', syncWorkspaceState);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, syncWorkspaceState);
    };
  }, []);

  useEffect(() => {
    setActiveNav(resolveInitialSection(location.pathname));
  }, [location.pathname]);

  const allPostedJobs = useMemo<PostedJobRow[]>(() => {
    const normalizedCompany = profileCompanyName.trim().toLowerCase();
    const normalizedEmail = workEmail.trim().toLowerCase();
    const metricsBySprintId = readSubmissionRecordsBySprintId();

    const ownedBackendJobs: PostedJobRow[] = backendJobs
      .filter((item) => {
        const raw = item as unknown as Record<string, unknown>;
        const ownerId = String(
          raw.employerId ?? raw.employer_id ?? raw.ownerId ?? '',
        )
          .trim()
          .toLowerCase();
        const ownerEmail = String(
          raw.employerEmail ?? raw.employer_email ?? '',
        )
          .trim()
          .toLowerCase();
        const itemCompany = String(raw.company ?? '').trim().toLowerCase();

        if (ownerId && ownerId === activeEmployerId) return true;
        if (ownerEmail && normalizedEmail && ownerEmail === normalizedEmail) {
          return true;
        }
        if (itemCompany && normalizedCompany && itemCompany === normalizedCompany) {
          return true;
        }
        return false;
      })
      .map((item, idx) => {
        const raw = item as unknown as Record<string, unknown>;
        const id = String(raw.id ?? `api-posted-${idx + 1}`);
        const sprintId = String(raw.sprintId ?? raw.sprint_id ?? id).trim();
        const isLive =
          typeof raw.isLive === 'boolean'
            ? raw.isLive
            : raw.status !== 'closed';
        const title =
          typeof raw.title === 'string' && raw.title.trim()
            ? raw.title.trim()
            : 'Open Role';
        const company =
          typeof raw.company === 'string' && raw.company.trim()
            ? raw.company.trim()
            : profileCompanyName;
        const locationLabel =
          typeof raw.locationLabel === 'string' && raw.locationLabel.trim()
            ? raw.locationLabel.trim()
            : 'Remote';
        const sprintTitle =
          typeof raw.sprintTitle === 'string' && raw.sprintTitle.trim()
            ? raw.sprintTitle.trim()
            : `${title} Sprint`;

        const metrics =
          metricsBySprintId[sprintId] ?? metricsBySprintId[id] ?? null;

        return {
          id,
          title,
          company,
          location: locationLabel,
          compensation:
            typeof raw.compensation === 'string' ? raw.compensation : '',
          workType: 'Remote',
          sprintName: sprintTitle,
          sprintBadge: isLive ? 'Live · 4 days' : 'Closed · Role filled',
          sprintSummary: `Sprint: ${sprintTitle} · Live opening`,
          submissionsCount:
            metrics?.submissionsCount ??
            (typeof raw.applicantsCount === 'number' ? raw.applicantsCount : 0),
          verifiedCount: metrics?.verifiedCount ?? 0,
          status: isLive ? 'Live' : 'Closed',
          accessOpen: isLive,
        };
      });

    const byId = new Map<string, PostedJobRow>();
    for (const j of postedJobs) {
      byId.set(j.id, j);
    }
    for (const j of ownedBackendJobs) {
      const existing = byId.get(j.id);
      byId.set(j.id, existing ? { ...j, ...existing } : j);
    }

    return Array.from(byId.values()).map((job) => {
      const metrics = metricsBySprintId[job.id];
      if (!metrics) return job;
      return {
        ...job,
        submissionsCount: metrics.submissionsCount,
        verifiedCount: metrics.verifiedCount,
        sprintSummary: `Sprint: ${job.sprintName} · ${metrics.submissionsCount} submissions · ${metrics.verifiedCount} verified`,
      };
    });
  }, [
    activeEmployerId,
    backendJobs,
    postedJobs,
    profileCompanyName,
    workEmail,
    vettedCandidates,
  ]);

  const employerJobOptions = useMemo<EmployerJobOption[]>(
    () => allPostedJobs.map((job) => ({ id: job.id, title: job.title })),
    [allPostedJobs],
  );

  useEffect(() => {
    writeEmployerPostedJobs(activeEmployerId, postedJobs);
  }, [activeEmployerId, postedJobs]);

  const handleNavClick = useCallback(
    (section: EmployerSection) => {
      setBannerMessage(null);
      setSelectedJobForApplicants(null);
      setVettedCandidates(readSubmittedCandidatesFromStorage());
      setActiveNav(section);
      if (section === 'posted-jobs') {
        void refetchJobs();
      }
    },
    [refetchJobs],
  );

  const handleLogout = useCallback(() => {
    try {
      localStorage.removeItem(EMPLOYER_AUTH_KEY);
      localStorage.removeItem(ACTIVE_EMPLOYER_ID_KEY);
      localStorage.removeItem('vettedsprint_auth');
      sessionStorage.removeItem('vettedsprint_started_assessment');
      sessionStorage.removeItem('vettedsprint_active_sprint_id');
    } catch {
      // ignore storage errors
    }
    navigate('/login');
  }, [navigate]);

  const filteredCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    return vettedCandidates.filter((c) => {
      const matchesTrack =
        trackFilter === 'All tracks' || c.track === trackFilter;
      if (!matchesTrack) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.locationTrack.toLowerCase().includes(q) ||
        c.sprintName.toLowerCase().includes(q) ||
        c.roleTitle.toLowerCase().includes(q)
      );
    });
  }, [vettedCandidates, trackFilter, candidateSearch]);

  const filteredPostedJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return allPostedJobs.filter((j) => {
      const matchesStatus =
        jobStatusFilter === 'All roles' || j.status === jobStatusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        j.sprintName.toLowerCase().includes(q) ||
        j.location.toLowerCase().includes(q)
      );
    });
  }, [allPostedJobs, jobStatusFilter, jobSearch]);

  const filteredShortlisted = useMemo(() => {
    if (shortlistTrack === 'All tracks') return shortlistedRows;
    return shortlistedRows.filter((row) => row.track === shortlistTrack);
  }, [shortlistedRows, shortlistTrack]);

  const totalRubricWeight = useMemo(
    () => rubricRows.reduce((sum, r) => sum + (Number(r.weight) || 0), 0),
    [rubricRows],
  );

  const liveJobsCount = useMemo(
    () => allPostedJobs.filter((j) => j.status === 'Live').length,
    [allPostedJobs],
  );
  const closedJobsCount = useMemo(
    () => allPostedJobs.filter((j) => j.status === 'Closed').length,
    [allPostedJobs],
  );

  const handleOpenDossier = useCallback(
    (candidate: VettedCandidateRow) => {
      setSelectedCandidate(candidate);
      setDossierNote(savedNotesByCandidate[candidate.id] ?? '');
      setSelectedJobForApplicants(null);
      setActiveNav('candidate-dossier');
    },
    [savedNotesByCandidate],
  );

  const handleToggleShortlist = useCallback(
    (candidateId: string) => {
      setShortlistedIds((prev) => {
        const exists = prev.includes(candidateId);
        if (exists) {
          setShortlistedRows((rows) =>
            rows.filter((row) => row.id !== candidateId),
          );
          return prev.filter((id) => id !== candidateId);
        }

        const candidate = vettedCandidates.find((c) => c.id === candidateId);
        setShortlistedRows((rows) => {
          if (rows.some((row) => row.id === candidateId)) return rows;
          const nextRow: ShortlistedRow = candidate
            ? {
                id: candidate.id,
                code: candidate.code,
                score: candidate.score,
                statusPill: 'Shortlisted',
                statusTone: 'teal',
                metaLine: `${candidate.locationTrack} · ${candidate.duration}`,
                roleLine: candidate.sprintName,
                track: candidate.track,
                primaryAction: 'Send invite',
                primaryTone: 'blue',
              }
            : {
                id: candidateId,
                code: candidateId,
                score: '—',
                statusPill: 'Shortlisted',
                statusTone: 'teal',
                metaLine: 'Verified sprint',
                roleLine: 'Shortlisted candidate',
                track: 'Backend',
                primaryAction: 'Send invite',
                primaryTone: 'blue',
              };
          return [nextRow, ...rows];
        });
        return [...prev, candidateId];
      });
    },
    [vettedCandidates],
  );

  const handleToggleJobAccess = useCallback(
    (jobId: string) => {
      setPostedJobs((prev) => {
        const updated = prev.map((job) => {
          if (job.id !== jobId) return job;
          const nextAccessOpen = !job.accessOpen;
          const nextStatus: 'Live' | 'Closed' = nextAccessOpen
            ? 'Live'
            : 'Closed';
          return {
            ...job,
            accessOpen: nextAccessOpen,
            status: nextStatus,
            sprintBadge: nextAccessOpen ? 'Live · 5 days' : 'Closed · Locked',
          };
        });
        writeEmployerPostedJobs(activeEmployerId, updated);
        return updated;
      });
    },
    [activeEmployerId],
  );

  const handleGenerateSprintDraft = useCallback(() => {
    const baseRole = jobTitle.trim() || 'Backend Engineer';
    setSprintChallenge(`${baseRole} — Practical Micro-Sprint`);
    setObjectiveText(
      `Implement a practical task for ${baseRole} within a ${sprintDurationMinutes}-minute window that enforces clear edge-case handling and returns clear responses.`,
    );
    setApiIntegrationText(
      'Integrate the module cleanly into the service handler with safe fallback behavior.',
    );
    setRoleExpectationsText(
      `${baseRole} candidates should verify edge cases and document key tradeoffs.`,
    );
    setBannerMessage('Generated sprint prompt draft from role details.');
  }, [jobTitle, sprintDurationMinutes]);

  const handleSaveToDraft = useCallback(() => {
    const trimmedTitle = jobTitle.trim() || 'Untitled Role Draft';
    const trimmedSprint =
      sprintChallenge.trim() || `${trimmedTitle} Micro-Sprint Draft`;
    setBannerMessage(`Saved "${trimmedTitle}" (${trimmedSprint}) to draft.`);
  }, [jobTitle, sprintChallenge]);

  const handlePublishJobAndSprint = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const hasAuth = Boolean(
          localStorage.getItem(EMPLOYER_AUTH_KEY) ||
            localStorage.getItem('vettedsprint_auth'),
        );
        const hasStarted =
          sessionStorage.getItem('vettedsprint_started_assessment') === 'true';
        if (!hasAuth && !hasStarted) {
          navigate('/login');
          return;
        }
      } catch {
        // ignore storage errors
      }

      const trimmedTitle = jobTitle.trim() || 'Junior Backend Engineer (Node.js)';
      const trimmedSprint =
        sprintChallenge.trim() || `${trimmedTitle} Micro-Sprint`;
      const resolvedCompany = companyName.trim() || profileCompanyName;
      const resolvedLocation = jobLocation.trim() || 'Remote';
      const resolvedComp = compensationRange.trim() || 'Competitive';

      const jobId = `job-${Date.now()}`;
      const parsedMinutes = Number(sprintDurationMinutes);
      const durationMinutes =
        Number.isFinite(parsedMinutes) && parsedMinutes > 0
          ? parsedMinutes
          : 30;
      setEmployerSprintDuration(jobId, Math.round(durationMinutes * 60));

      const formattedInstructions = requirementsList
        .map((req) => (req.detail ? `${req.title}: ${req.detail}` : req.title))
        .filter(Boolean);
      const deliverableLabels = deliverablesList
        .map((d) => d.label.trim())
        .filter(Boolean);

      writePublishedEmployerJobBrief(jobId, {
        id: jobId,
        sprintId: jobId,
        title: trimmedTitle,
        company: resolvedCompany,
        location: resolvedLocation,
        workType,
        compensation: resolvedComp,
        sprintName: trimmedSprint,
        durationMinutes,
        description: roleSummary.trim() || objectiveText.trim(),
        objective: objectiveText.trim(),
        apiIntegration: apiIntegrationText.trim(),
        roleExpectations: roleExpectationsText.trim(),
        deliverables: deliverableLabels,
        instructions: formattedInstructions,
        requirements: formattedInstructions,
        starterResources: deliverablesList.map((d, idx) => ({
          file: `deliverable_${idx + 1}.md`,
          tag: d.label,
        })),
        rubric: rubricRows.map((r) => ({
          title: r.name,
          weight: `${r.weight}%`,
          description: `Evaluated at ${r.weight}% weight for ${trimmedSprint}.`,
        })),
      });

      const newJob: PostedJobRow = {
        id: jobId,
        title: trimmedTitle,
        company: resolvedCompany,
        location: resolvedLocation,
        compensation: resolvedComp,
        workType,
        sprintName: trimmedSprint,
        sprintBadge: 'Live · 5 days',
        sprintSummary: `Sprint: ${trimmedSprint} · 0 submissions · 0 verified`,
        submissionsCount: 0,
        verifiedCount: 0,
        status: 'Live',
        accessOpen: true,
      };

      setPostedJobs((prev) => {
        const updated = [newJob, ...prev];
        writeEmployerPostedJobs(activeEmployerId, updated);
        return updated;
      });
      setActiveNav('posted-jobs');
      setBannerMessage(`Published "${newJob.title}" and micro-sprint.`);
    },
    [
      activeEmployerId,
      navigate,
      jobTitle,
      companyName,
      profileCompanyName,
      jobLocation,
      compensationRange,
      workType,
      sprintChallenge,
      sprintDurationMinutes,
      requirementsList,
      roleSummary,
      objectiveText,
      apiIntegrationText,
      roleExpectationsText,
      deliverablesList,
      rubricRows,
    ],
  );

  const visibleJobsError = useMemo(() => {
    if (!jobsError || isMissingRouteError(jobsError)) return null;
    return jobsError;
  }, [jobsError]);

  return (
    <div className="flex min-h-screen bg-[#F4F8F7] text-[#0F172A]">
      {/* Sidebar */}
      <aside className="flex w-52 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white">
        <div>
          <div className="flex h-16 items-center border-b border-slate-100 px-5">
            <BrandLogo to="/" />
          </div>

          <nav aria-label="Employer sidebar" className="space-y-1 px-2.5 pt-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#DCE3F8] font-semibold text-[#1F53C4]'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-[#0F172A]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isActive ? 'text-[#1F53C4]' : 'text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 p-3">
          <div className="flex items-center gap-2 px-1">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1F53C4]" />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#0F172A]">
                {hiringLead}
              </p>
              <p className="truncate text-[10px] text-slate-500">
                Hiring Lead · {profileCompanyName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#DCE3F8] py-2 text-xs font-semibold text-[#1F53C4] transition-colors hover:bg-[#CBD5F5]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-6 pt-5 pb-8">
          {jobsLoading && (
            <div className="rounded-lg border border-slate-200/80 bg-white px-4 py-2 text-[11px] font-medium text-slate-500">
              Syncing roles and sprints...
            </div>
          )}

          {visibleJobsError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-[11px] font-medium text-amber-800">
              Showing available roles ({visibleJobsError})
            </div>
          )}

          {bannerMessage && (
            <div className="flex items-center justify-between rounded-lg border border-[#1F53C4]/20 bg-[#E8ECFA] px-4 py-2 text-xs font-medium text-[#1F53C4]">
              <span>{bannerMessage}</span>
              <button
                type="button"
                onClick={() => setBannerMessage(null)}
                className="text-[11px] font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 1. VETTED CANDIDATE POOL */}
          {activeNav === 'vetted-talent' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    Vetted candidate pool
                  </h1>
                  <p className="text-xs text-slate-500">
                    Compare emerging-market talent by verified practical
                    assessment deliverables and rubric scores.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavClick('post-job')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Post job &amp; sprint</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Vetted candidates
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#2B46A8]">
                    {vettedCandidates.length}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {vettedCandidates.length === 0
                      ? 'No candidate submissions yet'
                      : 'Verified workspace submissions'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Median rubric score
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#0B7B71]">
                    {vettedCandidates.length > 0
                      ? vettedCandidates[0].score
                      : '—'}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {vettedCandidates.length > 0
                      ? 'Based on deliverable completion'
                      : 'Appears once sprints are graded'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Avg completion time
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#2B46A8]">
                    {vettedCandidates.length > 0
                      ? vettedCandidates[0].duration
                      : '—'}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {vettedCandidates.length > 0
                      ? 'Recorded in workspace session'
                      : 'No completed sprints recorded'}
                  </p>
                </div>
              </div>

              <section className="rounded-xl border border-slate-200/80 bg-white p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Active sprints &amp; open roles
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Live assessments accepting candidate submissions on the Job
                      Openings feed.
                    </p>
                  </div>
                  {allPostedJobs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleNavClick('posted-jobs')}
                      className="text-[11px] font-semibold text-[#1F53C4] hover:underline"
                    >
                      Manage all ({allPostedJobs.length})
                    </button>
                  )}
                </div>

                {allPostedJobs.filter((j) => j.status === 'Live').length === 0 ? (
                  <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] p-5 text-center">
                    <p className="text-xs font-bold text-[#0F172A]">
                      No active sprints or open roles yet
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Publish a job opening with a practical micro-sprint to
                      start receiving verified submissions.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {allPostedJobs
                      .filter((j) => j.status === 'Live')
                      .slice(0, 2)
                      .map((job) => (
                        <div
                          key={job.id}
                          className="rounded-lg bg-[#F8FAFC] p-3.5"
                        >
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="rounded-full bg-[#DCECE9] px-2 py-0.5 font-semibold text-[#0B7B71]">
                              {job.sprintBadge}
                            </span>
                            <span className="font-semibold text-[#1F53C4]">
                              {job.submissionsCount} submissions
                            </span>
                          </div>
                          <p className="mt-2 text-xs font-bold text-[#0F172A]">
                            {job.title}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            Sprint: {job.sprintName}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-400">
                            <span>{job.location}</span>
                            <button
                              type="button"
                              onClick={() => handleNavClick('post-job')}
                              className="font-semibold text-[#1F53C4] hover:underline"
                            >
                              Edit sprint →
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-slate-200/80 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        'All tracks',
                        'Backend',
                        'Data Analysis',
                        'Product',
                      ] as const
                    ).map((track) => {
                      const active = trackFilter === track;
                      return (
                        <button
                          key={track}
                          type="button"
                          onClick={() => setTrackFilter(track)}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#2B46A8] font-semibold text-white'
                              : 'bg-[#F5F7F9] text-slate-700 hover:bg-slate-200/70'
                          }`}
                        >
                          {track}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={candidateSearch}
                      onChange={(e) => setCandidateSearch(e.target.value)}
                      placeholder="Search candidate or sprint..."
                      className="w-full rounded-[6px] border border-slate-200/90 bg-[#F8FAFC] py-1.5 pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {filteredCandidates.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-8 text-center">
                    <p className="text-xs font-bold text-[#0F172A]">
                      No vetted candidates yet
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-[11px] text-slate-500">
                      Once candidates complete your published micro-sprints, their
                      verified deliverables and rubric scores will show up here.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-100 text-[10px] font-medium text-slate-400">
                          <th className="py-2 pr-4 font-medium">Candidate</th>
                          <th className="px-3 py-2 font-medium">
                            Completed micro-sprint
                          </th>
                          <th className="px-3 py-2 font-medium">Duration</th>
                          <th className="px-3 py-2 font-medium">Score</th>
                          <th className="px-3 py-2 font-medium">Integrity</th>
                          <th className="py-2 pl-3 text-right font-medium">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredCandidates.map((cand) => (
                          <tr key={cand.id} className="align-middle">
                            <td className="py-3 pr-4">
                              <p className="font-bold text-[#0F172A]">
                                {cand.code}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {cand.locationTrack}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-[11px] text-slate-700">
                              {cand.sprintName}
                            </td>
                            <td className="px-3 py-3 text-[11px] text-slate-500">
                              {cand.duration}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white ${
                                  cand.scoreTone === 'teal'
                                    ? 'bg-[#0B7B71]'
                                    : 'bg-[#2B46A8]'
                                }`}
                              >
                                {cand.score}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <span className="inline-block rounded-full bg-[#DCE3F8] px-2.5 py-0.5 text-[10px] font-medium text-[#1F53C4]">
                                {cand.integrity}
                              </span>
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleOpenDossier(cand)}
                                className="rounded-lg bg-[#E8ECFA] px-3 py-1.5 text-[11px] font-semibold text-[#1F53C4] hover:bg-[#DCE3F8]"
                              >
                                Review dossier
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* 2. POSTED JOBS & SPRINTS + ROLE APPLICANTS */}
          {activeNav === 'posted-jobs' && !selectedJobForApplicants && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    Posted jobs &amp; sprints
                  </h1>
                  <p className="text-xs text-slate-500">
                    View every role you have published, monitor sprint
                    submissions, and close access once a candidate is hired.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavClick('post-job')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Post job &amp; sprint</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Total posted roles
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#2B46A8]">
                    {allPostedJobs.length}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {allPostedJobs.length === 0
                      ? 'No roles published yet'
                      : 'Published roles across sprints'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Live &amp; accepting sprints
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#0B7B71]">
                    {liveJobsCount}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Visible on Candidate Job Openings
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Closed / role filled
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#2B46A8]">
                    {closedJobsCount}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Access locked for new applicants
                  </p>
                </div>
              </div>

              <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['All roles', `All roles (${allPostedJobs.length})`],
                        ['Live', `Live (${liveJobsCount})`],
                        ['Closed', `Closed (${closedJobsCount})`],
                      ] as const
                    ).map(([statusKey, label]) => {
                      const active = jobStatusFilter === statusKey;
                      return (
                        <button
                          key={statusKey}
                          type="button"
                          onClick={() => setJobStatusFilter(statusKey)}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#2B46A8] font-semibold text-white'
                              : 'bg-[#F5F7F9] text-slate-700 hover:bg-slate-200/70'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={jobSearch}
                      onChange={(e) => setJobSearch(e.target.value)}
                      placeholder="Search assessment..."
                      className="w-full rounded-[6px] border border-slate-200/90 bg-[#F8FAFC] py-1.5 pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {filteredPostedJobs.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-8 text-center">
                    <p className="text-xs font-bold text-[#0F172A]">
                      No posted jobs or sprints yet
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-[11px] text-slate-500">
                      You have not posted any job openings yet. Publish a role
                      and micro-sprint to start evaluating candidates.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredPostedJobs.map((job) => (
                      <div
                        key={job.id}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3.5 ${
                          job.status === 'Closed' ? 'opacity-85' : ''
                        }`}
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px]">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                job.status === 'Live'
                                  ? 'bg-[#DCECE9] text-[#0B7B71]'
                                  : 'bg-[#E2E8F0] text-slate-600'
                              }`}
                            >
                              {job.sprintBadge}
                            </span>
                            {job.compensation && (
                              <span className="font-semibold text-[#1F53C4]">
                                {job.compensation}
                              </span>
                            )}
                            <span className="text-slate-500">
                              {job.location}
                            </span>
                          </div>

                          <h3 className="mt-1 text-xs font-bold text-[#0F172A]">
                            {job.title}
                          </h3>
                          <p className="text-[10px] text-slate-500">
                            {job.sprintSummary}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {job.status === 'Live' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleNavClick('post-job')}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Edit sprint
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedJobForApplicants(job)}
                                className="rounded-lg bg-[#DCE3F8] px-3 py-1.5 text-[11px] font-semibold text-[#1F53C4] hover:bg-[#CBD5F5]"
                              >
                                View applicants
                              </button>
                              <div className="flex items-center gap-1.5 pl-1 text-[10px] text-slate-500">
                                <span>Access open</span>
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={job.accessOpen}
                                  onClick={() => handleToggleJobAccess(job.id)}
                                  className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition-colors ${
                                    job.accessOpen
                                      ? 'bg-[#2B46A8]'
                                      : 'bg-slate-300'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3 w-3 translate-y-0.5 rounded-full bg-white transition-transform ${
                                      job.accessOpen
                                        ? 'translate-x-3.5'
                                        : 'translate-x-0.5'
                                    }`}
                                  />
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              {vettedCandidates[0] && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenDossier(vettedCandidates[0])
                                  }
                                  className="rounded-lg bg-[#E8ECFA] px-3 py-1.5 text-[11px] font-semibold text-[#1F53C4] hover:bg-[#DCE3F8]"
                                >
                                  View dossier
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleToggleJobAccess(job.id)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Reopen role
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* 2B. ROLE APPLICANTS */}
          {activeNav === 'posted-jobs' && selectedJobForApplicants && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setSelectedJobForApplicants(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F172A]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to posted jobs</span>
              </button>

              <section className="rounded-xl border border-slate-200/80 bg-white p-5">
                <h1 className="text-xl font-bold text-[#0F172A]">
                  {selectedJobForApplicants.title}
                </h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selectedJobForApplicants.sprintName} ·{' '}
                  {selectedJobForApplicants.location}
                </p>

                {vettedCandidates.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-xs text-slate-500">
                    No applicants have submitted this sprint yet.
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {vettedCandidates.map((cand) => (
                      <div
                        key={cand.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3.5"
                      >
                        <div>
                          <p className="text-xs font-bold text-[#0F172A]">
                            {cand.code} · {cand.score}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {cand.sprintName} · {cand.duration}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenDossier(cand)}
                          className="rounded-lg bg-[#E8ECFA] px-3.5 py-1.5 text-xs font-semibold text-[#1F53C4] hover:bg-[#DCE3F8]"
                        >
                          Review dossier
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 3. POST JOB & SPRINT */}
          {activeNav === 'post-job' && (
            <form onSubmit={handlePublishJobAndSprint} className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  Publish a job opening &amp; micro-sprint
                </h1>
                <p className="text-xs text-slate-500">
                  Define the role and attach a practical simulation. Candidates
                  solve the sprint to apply directly to your team.
                </p>
              </div>

              <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  1. Role details
                </h2>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Job title
                  </label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Company name
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Compensation range
                    </label>
                    <input
                      type="text"
                      value={compensationRange}
                      onChange={(e) => setCompensationRange(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Location
                    </label>
                    <input
                      type="text"
                      value={jobLocation}
                      onChange={(e) => setJobLocation(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Work type
                    </label>
                    <input
                      type="text"
                      value={workType}
                      onChange={(e) => setWorkType(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="employer-sprint-duration"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Sprint timer duration (minutes)
                    </label>
                    <input
                      id="employer-sprint-duration"
                      type="number"
                      min={1}
                      required
                      value={sprintDurationMinutes}
                      onChange={(e) => setSprintDurationMinutes(e.target.value)}
                      placeholder="e.g. 45"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Role summary &amp; requirements
                  </label>
                  <textarea
                    rows={3}
                    value={roleSummary}
                    onChange={(e) => setRoleSummary(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                  />
                </div>
              </section>

              <section className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    2. Application micro-sprint
                  </h2>
                  <button
                    type="button"
                    onClick={handleGenerateSprintDraft}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#DCECE9] px-3 py-1.5 text-xs font-semibold text-[#0B7B71] hover:bg-[#CBE3DF]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Generate Sprint</span>
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Micro-sprint challenge
                  </label>
                  <input
                    type="text"
                    value={sprintChallenge}
                    onChange={(e) => setSprintChallenge(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                  />
                </div>

                <div className="space-y-3 rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-4 text-xs text-slate-700">
                  <p className="font-bold text-[#0F172A]">Instructions</p>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A]">
                      Objective
                    </label>
                    <textarea
                      rows={2}
                      value={objectiveText}
                      onChange={(e) => setObjectiveText(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-700 focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A]">
                      API Integration
                    </label>
                    <input
                      type="text"
                      value={apiIntegrationText}
                      onChange={(e) => setApiIntegrationText(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-700 focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#0F172A]">
                        Deliverables
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDeliverablesList((prev) => [
                            ...prev,
                            {
                              id: `del-${Date.now()}`,
                              label: `Deliverable ${prev.length + 1}`,
                            },
                          ])
                        }
                        className="text-[10px] font-semibold text-[#1F53C4] hover:underline"
                      >
                        + Add deliverable
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {deliverablesList.map((del) => (
                        <span
                          key={del.id}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                        >
                          <input
                            type="text"
                            value={del.label}
                            onChange={(e) =>
                              setDeliverablesList((prev) =>
                                prev.map((item) =>
                                  item.id === del.id
                                    ? { ...item, label: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-28 bg-transparent text-[11px] text-slate-700 focus:outline-none"
                          />
                          {deliverablesList.length > 1 && (
                            <button
                              type="button"
                              aria-label="Remove deliverable"
                              onClick={() =>
                                setDeliverablesList((prev) =>
                                  prev.filter((item) => item.id !== del.id),
                                )
                              }
                              className="text-slate-400 hover:text-rose-600"
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A]">
                      Role Expectations
                    </label>
                    <input
                      type="text"
                      value={roleExpectationsText}
                      onChange={(e) => setRoleExpectationsText(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-700 focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#0F172A]">
                        Requirements &amp; Specifications
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRequirementsList((prev) => [
                            ...prev,
                            {
                              id: `req-${Date.now()}`,
                              title: `${prev.length + 1}. Additional Rule`,
                              detail:
                                'Describe expected behavior and edge cases.',
                            },
                          ])
                        }
                        className="text-[10px] font-semibold text-[#1F53C4] hover:underline"
                      >
                        + Add requirement
                      </button>
                    </div>

                    {requirementsList.map((req) => (
                      <div
                        key={req.id}
                        className="grid grid-cols-1 gap-2 rounded-md border border-slate-200/80 bg-white p-2.5 sm:grid-cols-12"
                      >
                        <input
                          type="text"
                          value={req.title}
                          onChange={(e) =>
                            setRequirementsList((prev) =>
                              prev.map((item) =>
                                item.id === req.id
                                  ? { ...item, title: e.target.value }
                                  : item,
                              ),
                            )
                          }
                          className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-800 sm:col-span-4"
                        />
                        <div className="flex items-center gap-1.5 sm:col-span-8">
                          <input
                            type="text"
                            value={req.detail}
                            onChange={(e) =>
                              setRequirementsList((prev) =>
                                prev.map((item) =>
                                  item.id === req.id
                                    ? { ...item, detail: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700"
                          />
                          {requirementsList.length > 1 && (
                            <button
                              type="button"
                              aria-label="Remove requirement"
                              onClick={() =>
                                setRequirementsList((prev) =>
                                  prev.filter((item) => item.id !== req.id),
                                )
                              }
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A]">
                      Evaluation rubric
                    </span>
                    <span className="text-[11px] font-semibold text-[#0B7B71]">
                      Total weight: {totalRubricWeight}%
                    </span>
                  </div>

                  {rubricRows.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-white px-3 py-2 text-xs"
                    >
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) =>
                          setRubricRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id
                                ? { ...r, name: e.target.value }
                                : r,
                            ),
                          )
                        }
                        className="flex-1 text-xs font-medium text-slate-800 focus:outline-none"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={row.weight}
                          onChange={(e) =>
                            setRubricRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? {
                                      ...r,
                                      weight: Number(e.target.value) || 0,
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="w-14 rounded border border-slate-200 px-2 py-0.5 text-right text-xs font-semibold text-[#1F53C4]"
                        />
                        <span className="text-[11px] text-slate-500">%</span>
                      </div>
                      {rubricRows.length > 1 && (
                        <button
                          type="button"
                          aria-label="Remove criterion"
                          onClick={() =>
                            setRubricRows((prev) =>
                              prev.filter((r) => r.id !== row.id),
                            )
                          }
                          className="p-1.5 text-slate-400 hover:text-slate-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <label className="flex items-center justify-between rounded-lg bg-[#F8FAFC] p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#0F172A]">
                      Require anti-malpractice telemetry
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Verify incremental commits and run security checks before
                      scoring.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={antiMalpracticeTelemetry}
                    onChange={(e) =>
                      setAntiMalpracticeTelemetry(e.target.checked)
                    }
                    className="h-4 w-4 accent-[#2B46A8]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <p className="text-[10px] text-slate-500">
                    Ready to publish this role and sprint to Job Openings feed
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveToDraft}
                      className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Save to draft
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A]"
                    >
                      Publish role &amp; sprint
                    </button>
                  </div>
                </div>
              </section>
            </form>
          )}

          {/* 4. CANDIDATE DOSSIER */}
          {activeNav === 'candidate-dossier' && (
            <>
              {!selectedCandidate ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center">
                  <h1 className="text-base font-bold text-[#0F172A]">
                    No candidate dossier selected
                  </h1>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                    Once candidates submit sprints on your open roles, you can
                    inspect their rubric breakdowns, session telemetry, and
                    approach notes here.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#0B7B71] px-2.5 py-0.5 text-[10px] font-bold text-white">
                          {selectedCandidate.score}
                        </span>
                        <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                          Platform-verified report
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {selectedCandidate.submittedDate} ·{' '}
                          {selectedCandidate.duration}
                        </span>
                      </div>
                      <h1 className="mt-1.5 text-lg font-bold text-[#0F172A]">
                        {selectedCandidate.code} Assessment Report
                      </h1>
                      <p className="text-[11px] text-slate-500">
                        {selectedCandidate.locationTrack} ·{' '}
                        {selectedCandidate.sprintName} ·{' '}
                        {selectedCandidate.submissionMethod}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedCandidate.reportId && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/candidate/reports/${selectedCandidate.reportId}`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <span>Full report</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          handleToggleShortlist(selectedCandidate.id);
                          setBannerMessage(
                            `Updated shortlist status for ${selectedCandidate.code}.`,
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A]"
                      >
                        {shortlistedIds.includes(selectedCandidate.id) ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {shortlistedIds.includes(selectedCandidate.id)
                            ? 'Shortlisted for interview'
                            : 'Shortlist for interview'}
                        </span>
                      </button>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-7">
                      <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                        <div className="flex items-center justify-between">
                          <h2 className="text-sm font-bold text-[#0F172A]">
                            Standardised assessment results
                          </h2>
                          <span className="text-[10px] text-slate-400">
                            {selectedCandidate.criteria.length} scored criteria
                          </span>
                        </div>

                        <div className="space-y-3.5">
                          {selectedCandidate.criteria.map((crit, idx) => (
                            <div key={crit.label} className="space-y-1">
                              <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
                                <span>
                                  {crit.label} ({crit.weight})
                                </span>
                                <span
                                  className={
                                    idx === 2
                                      ? 'text-[#2B46A8]'
                                      : 'text-[#0B7B71]'
                                  }
                                >
                                  {crit.score}%
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${
                                    idx === 2 ? 'bg-[#2B46A8]' : 'bg-[#0B7B71]'
                                  }`}
                                  style={{ width: `${crit.score}%` }}
                                />
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {crit.note}
                              </p>
                            </div>
                          ))}
                        </div>
                      </section>

                      <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                        <h2 className="text-sm font-bold text-[#0F172A]">
                          Supporting evidence &amp; approach
                        </h2>
                        <div className="rounded-lg bg-[#F8FAFC] p-3.5">
                          <p className="text-[11px] font-bold text-[#0F172A]">
                            Candidate explanation of approach
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-600">
                            {selectedCandidate.explanation}
                          </p>
                        </div>

                        {selectedCandidate.files.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-bold text-[#0F172A]">
                              Submitted files ({selectedCandidate.files.length})
                            </p>
                            {selectedCandidate.files.map((file) => (
                              <div
                                key={file.name}
                                className="overflow-hidden rounded-lg border border-slate-200/80 bg-[#F8FAFC]"
                              >
                                <div className="flex items-center justify-between border-b border-slate-200/70 bg-white px-3 py-1.5 text-[10px]">
                                  <span className="font-mono font-semibold text-slate-900">
                                    {file.name}
                                  </span>
                                  <span className="text-slate-500">
                                    {file.language}
                                  </span>
                                </div>
                                <pre className="max-h-48 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-800">
                                  {file.content}
                                </pre>
                              </div>
                            ))}
                          </div>
                        )}

                        {selectedCandidate.uxScreens.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-bold text-[#0F172A]">
                              UX artboard states (
                              {selectedCandidate.uxScreens.length})
                            </p>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              {selectedCandidate.uxScreens.map((screen) => (
                                <div
                                  key={screen.id}
                                  className="rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-3"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="rounded-full bg-[#DCECE9] px-2 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                                      {screen.label}
                                    </span>
                                    {screen.stepBadge && (
                                      <span className="text-[10px] text-slate-400">
                                        {screen.stepBadge}
                                      </span>
                                    )}
                                  </div>
                                  {screen.title && (
                                    <p className="mt-1.5 text-xs font-bold text-[#0F172A]">
                                      {screen.title}
                                    </p>
                                  )}
                                  {screen.helper && (
                                    <p className="mt-1 text-[11px] text-slate-600">
                                      {screen.helper}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </section>
                    </div>

                    <div className="space-y-4 lg:col-span-5">
                      <section className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                          <ShieldCheck className="h-4 w-4 text-[#0B7B71]" />
                          <span>Anti-malpractice audit</span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px]">
                          <span className="text-slate-600">
                            Deliverable progress
                          </span>
                          <span className="font-bold text-[#0B7B71]">
                            {selectedCandidate.commits}
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px]">
                          <span className="text-slate-600">
                            Similarity &amp; plagiarism scan
                          </span>
                          <span className="font-bold text-[#0B7B71]">
                            {selectedCandidate.plagiarism}
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px]">
                          <span className="text-slate-600">
                            Original-work declaration
                          </span>
                          <span className="font-bold text-[#0F172A]">
                            {selectedCandidate.declaration}
                          </span>
                        </div>
                      </section>

                      <section className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-5">
                        <div className="flex items-center justify-between">
                          <h2 className="text-xs font-bold text-[#0F172A]">
                            UX state verification
                          </h2>
                          <span className="text-[10px] font-semibold text-[#0B7B71]">
                            {
                              [
                                selectedCandidate.uxChecks.preserveState,
                                selectedCandidate.uxChecks.recoveryCta,
                                selectedCandidate.uxChecks.a11yContrast,
                              ].filter(Boolean).length
                            }
                            /3 checked
                          </span>
                        </div>

                        {(
                          [
                            ['preserveState', 'Preserve state across retries'],
                            ['recoveryCta', 'Error recovery CTA present'],
                            ['a11yContrast', 'Accessibility contrast verified'],
                          ] as const
                        ).map(([key, label]) => {
                          const passed = selectedCandidate.uxChecks[key];
                          return (
                            <div
                              key={key}
                              className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px]"
                            >
                              <span className="text-slate-600">{label}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  passed
                                    ? 'bg-[#DCECE9] text-[#0B7B71]'
                                    : 'bg-slate-200/80 text-slate-500'
                                }`}
                              >
                                {passed ? 'Passed' : 'Unchecked'}
                              </span>
                            </div>
                          );
                        })}
                      </section>

                      <section className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-5">
                        <h2 className="text-xs font-bold text-[#0F172A]">
                          Hiring team notes
                        </h2>
                        <textarea
                          rows={3}
                          value={dossierNote}
                          onChange={(e) => setDossierNote(e.target.value)}
                          placeholder="Add interview focus areas or team feedback..."
                          className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:outline-none"
                        />
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-slate-400">
                            Visible to your hiring team
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSavedNotesByCandidate((prev) => ({
                                ...prev,
                                [selectedCandidate.id]: dossierNote,
                              }));
                              setBannerMessage(
                                `Saved hiring note for ${selectedCandidate.code}.`,
                              );
                            }}
                            className="rounded-lg bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#09645C]"
                          >
                            Save note
                          </button>
                        </div>
                      </section>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* 5. SHORTLISTED FOR INTERVIEW */}
          {activeNav === 'shortlisted' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  Shortlisted for interview
                </h1>
                <p className="text-xs text-slate-500">
                  Review verified finalists you shortlisted across active sprints
                  and schedule interviews.
                </p>
              </div>

              {shortlistedRows.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#A7F3D0] bg-[#E6F7F1] px-4 py-3">
                  <div className="flex items-center gap-2 text-xs">
                    <Calendar className="h-4 w-4 text-[#0B7B71]" />
                    <span className="font-bold text-[#0F172A]">
                      {shortlistedRows[0].code} confirmed availability
                    </span>
                    <span className="text-[11px] text-slate-600">
                      {shortlistedRows[0].score} verified score · Ready to send
                      calendar invite
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setBannerMessage(
                        `Sent calendar invite to ${shortlistedRows[0].code}.`,
                      )
                    }
                    className="rounded-lg bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#09645C]"
                  >
                    Send Invite
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Total shortlisted
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#2B46A8]">
                    {shortlistedRows.length}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {shortlistedRows.length === 0
                      ? 'No candidates shortlisted yet'
                      : 'Active interview finalists'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Confirmed &amp; scheduled
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#0B7B71]">
                    {
                      shortlistedRows.filter((r) =>
                        r.statusPill.toLowerCase().includes('confirm'),
                      ).length
                    }
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Interview slots tracked here
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Awaiting invite
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#2B46A8]">
                    {
                      shortlistedRows.filter(
                        (r) => r.primaryAction === 'Send invite',
                      ).length
                    }
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Ready for next step
                  </p>
                </div>
              </div>

              <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['All tracks', 'Backend', 'Data Analysis'] as const).map(
                    (track) => {
                      const active = shortlistTrack === track;
                      return (
                        <button
                          key={track}
                          type="button"
                          onClick={() => setShortlistTrack(track)}
                          className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#0B7B71] font-semibold text-white'
                              : 'bg-[#F5F7F9] text-slate-700 hover:bg-slate-200/70'
                          }`}
                        >
                          {track}
                        </button>
                      );
                    },
                  )}
                </div>

                {filteredShortlisted.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-8 text-center">
                    <p className="text-xs font-bold text-[#0F172A]">
                      No shortlisted candidates yet
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-[11px] text-slate-500">
                      Review verified sprint submissions in Vetted talent and
                      shortlist top finalists to schedule interviews.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredShortlisted.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3.5"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px]">
                            <span className="rounded-full bg-[#0B7B71] px-2 py-0.5 font-bold text-white">
                              {row.score}
                            </span>
                            <span className="rounded-full bg-[#DCECE9] px-2 py-0.5 font-semibold text-[#0B7B71]">
                              {row.statusPill}
                            </span>
                            <span className="text-slate-500">
                              {row.metaLine}
                            </span>
                          </div>

                          <h3 className="mt-1 text-xs font-bold text-[#0F172A]">
                            {row.code}
                          </h3>
                          <p className="text-[10px] text-slate-500">
                            {row.roleLine}{' '}
                            {row.scheduleLine && (
                              <span className="font-semibold text-[#1F53C4]">
                                {row.scheduleLine}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (row.primaryAction === 'Confirm availability') {
                                setShortlistedRows((prev) =>
                                  prev.map((item) =>
                                    item.id === row.id
                                      ? {
                                          ...item,
                                          statusPill: 'Availability confirmed',
                                          primaryAction: 'Send invite',
                                          primaryTone: 'blue',
                                        }
                                      : item,
                                  ),
                                );
                              }
                              setBannerMessage(
                                `${row.primaryAction} triggered for ${row.code}.`,
                              );
                            }}
                            className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${
                              row.primaryTone === 'blue'
                                ? 'bg-[#2B46A8] text-white hover:bg-[#22388A]'
                                : 'bg-[#DCECE9] text-[#0B7B71] hover:bg-[#CBE3DF]'
                            }`}
                          >
                            {row.primaryAction}
                          </button>
                          {vettedCandidates[0] && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenDossier(vettedCandidates[0])
                              }
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              View dossier
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <EmployerJobsAndShortlistsSection jobs={employerJobOptions} />
            </div>
          )}

          {/* 6. COMPANY PROFILE */}
          {activeNav === 'company-profile' && (
            <div className="space-y-4">
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#2B46A8] text-sm font-bold text-white">
                    {profileCompanyName.slice(0, 2).toUpperCase() || 'KP'}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl font-bold text-[#0F172A]">
                        {profileCompanyName}
                      </h1>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                        <Check className="h-3 w-3" />
                        <span>Verified employer</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {industry} · {hiringRegions}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavClick('post-job')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Post job &amp; sprint</span>
                </button>
              </section>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <section className="rounded-xl border border-slate-200/80 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-[#0F172A]">
                        Active job openings
                      </h2>
                      <button
                        type="button"
                        onClick={() => handleNavClick('posted-jobs')}
                        className="text-[11px] font-semibold text-[#1F53C4] hover:underline"
                      >
                        View all posted jobs
                      </button>
                    </div>

                    {allPostedJobs.filter((j) => j.status === 'Live')
                      .length === 0 ? (
                      <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-center">
                        <p className="text-xs font-bold text-[#0F172A]">
                          No active job openings yet
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Publish a role to make its micro-sprint live for
                          candidates.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {allPostedJobs
                          .filter((j) => j.status === 'Live')
                          .slice(0, 2)
                          .map((job) => (
                            <div
                              key={job.id}
                              className="flex items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3.5"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-[#0F172A]">
                                    {job.title}
                                  </span>
                                  <span className="rounded-full bg-[#DCECE9] px-2 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                                    Live
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[10px] text-slate-500">
                                  Sprint: {job.sprintName} ·{' '}
                                  {job.submissionsCount} applicants
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveNav('posted-jobs');
                                  setSelectedJobForApplicants(job);
                                }}
                                className="rounded-lg bg-[#DCE3F8] px-3 py-1.5 text-[11px] font-semibold text-[#1F53C4] hover:bg-[#CBD5F5]"
                              >
                                View applicants
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </section>

                  <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-bold text-[#0F172A]">
                          Default vetting standards
                        </h2>
                        <p className="text-[10px] text-slate-500">
                          Applied automatically to new roles and micro-sprints
                          you publish.
                        </p>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        Synced
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-lg bg-[#F8FAFC] p-3">
                        <p className="text-[10px] font-medium text-slate-500">
                          Min. rubric score
                        </p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={minRubricScore}
                            onChange={(e) => setMinRubricScore(e.target.value)}
                            className="w-12 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-[#1F53C4]"
                          />
                          <span className="text-[10px] text-slate-400">
                            /100
                          </span>
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#F8FAFC] p-3">
                        <p className="text-[10px] font-medium text-slate-500">
                          Anti-malpractice
                        </p>
                        <input
                          type="text"
                          value={antiMalpracticeMode}
                          onChange={(e) =>
                            setAntiMalpracticeMode(e.target.value)
                          }
                          className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                        />
                      </div>

                      <div className="rounded-lg bg-[#F8FAFC] p-3">
                        <p className="text-[10px] font-medium text-slate-500">
                          Sprint window
                        </p>
                        <input
                          type="text"
                          value={defaultSprintWindow}
                          onChange={(e) =>
                            setDefaultSprintWindow(e.target.value)
                          }
                          className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
                        />
                      </div>
                    </div>
                  </section>
                </div>

                <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 lg:col-span-5">
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Company &amp; team settings
                  </h2>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Company name
                    </label>
                    <input
                      type="text"
                      value={profileCompanyName}
                      onChange={(e) => setProfileCompanyName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Hiring lead
                    </label>
                    <input
                      type="text"
                      value={hiringLead}
                      onChange={(e) => setHiringLead(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Work email
                    </label>
                    <input
                      type="email"
                      value={workEmail}
                      onChange={(e) => setWorkEmail(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Industry
                    </label>
                    <input
                      type="text"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      placeholder="e.g., Fintech, SaaS, E-commerce"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Location
                    </label>
                    <input
                      type="text"
                      value={hiringRegions}
                      onChange={(e) => setHiringRegions(e.target.value)}
                      placeholder="e.g., Lagos, NG"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        persistEmployerProfileRecord(activeEmployerId, {
                          contactName: hiringLead.trim() || 'Hiring Lead',
                          email: workEmail.trim(),
                          companyName:
                            profileCompanyName.trim() || 'Employer Workspace',
                        });
                        if (profileCompanyName.trim()) {
                          setCompanyName(profileCompanyName.trim());
                        }
                        setBannerMessage(
                          'Saved company & hiring lead settings.',
                        );
                      }}
                      className="w-full rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A]"
                    >
                      Save settings
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default EmployerDashboard;