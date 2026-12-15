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
  { id: 'company-profile', label: 'company profile', icon: Building2 },
];

function resolveInitialSection(pathname: string): EmployerSection {
  if (pathname.includes('/employer/jobs') || pathname.includes('/posted-jobs')) {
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

export function EmployerDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    jobs: backendJobs,
    isLoading: jobsLoading,
    error: jobsError,
    refetch: refetchJobs,
  } = useJobsList();

  const [activeNav, setActiveNav] = useState<EmployerSection>(() =>
    resolveInitialSection(location.pathname),
  );

  // Empty state by default when employers have not posted any job or done any activities
  const [postedJobs, setPostedJobs] = useState<PostedJobRow[]>([]);
  const [vettedCandidates] = useState<VettedCandidateRow[]>([]);
  const [shortlistedRows, setShortlistedRows] = useState<ShortlistedRow[]>(
    [],
  );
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
  const [companyName, setCompanyName] = useState('KoraPay (EMEA)');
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
  const [deliverablesList, setDeliverablesList] = useState<string[]>([
    'Setup Project',
    'Token-Bucket Middleware',
    'Retry-After Headers',
    'Burst-Load Edge Tests',
    'Explanation of Approach',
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

  const [sprintDuration, setSprintDuration] = useState<
    '30 mins' | '45 mins' | '1 hr'
  >('30 mins');
  const [rubricRows, setRubricRows] = useState<RubricRow[]>([
    { id: 'r-1', name: 'Correctness & Edge Cases', weight: 40 },
    { id: 'r-2', name: 'Code Clarity & Modularity', weight: 35 },
    { id: 'r-3', name: 'Explanation of Approach', weight: 25 },
  ]);
  const [antiMalpracticeTelemetry, setAntiMalpracticeTelemetry] =
    useState(true);

  // Company profile state
  const [profileCompanyName, setProfileCompanyName] = useState('KoraPay');
  const [hiringLead, setHiringLead] = useState('Zainab Bello');
  const [workEmail, setWorkEmail] = useState('zainab@korapay.io');
  const [industry, setIndustry] = useState('Payments Infrastructure');
  const [hiringRegions, setHiringRegions] = useState('Lagos, NG');
  const [minRubricScore, setMinRubricScore] = useState('85');
  const [antiMalpracticeMode, setAntiMalpracticeMode] = useState('Required');
  const [defaultSprintWindow, setDefaultSprintWindow] = useState('30 min');

  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    setActiveNav(resolveInitialSection(location.pathname));
  }, [location.pathname]);

  const allPostedJobs = useMemo<PostedJobRow[]>(() => {
    if (postedJobs.length === 0 && backendJobs.length === 0) {
      return [];
    }

    const mappedBackend: PostedJobRow[] = backendJobs.map((item, idx) => {
      const raw = item as unknown as Record<string, unknown>;
      const id = String(raw.id ?? `api-posted-${idx + 1}`);
      const isLive =
        typeof raw.isLive === 'boolean' ? raw.isLive : raw.status !== 'closed';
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
          typeof raw.applicantsCount === 'number' ? raw.applicantsCount : 0,
        verifiedCount: 0,
        status: isLive ? 'Live' : 'Closed',
        accessOpen: isLive,
      };
    });

    const byId = new Map<string, PostedJobRow>();
    for (const j of postedJobs) {
      byId.set(j.id, j);
    }
    for (const j of mappedBackend) {
      byId.set(j.id, { ...(byId.get(j.id) ?? {}), ...j });
    }
    return Array.from(byId.values());
  }, [backendJobs, postedJobs, profileCompanyName]);

  const handleNavClick = useCallback(
    (section: EmployerSection) => {
      setBannerMessage(null);
      setSelectedJobForApplicants(null);
      setActiveNav(section);
      if (section === 'posted-jobs') {
        void refetchJobs();
      }
    },
    [refetchJobs],
  );

  const handleLogout = useCallback(() => {
    try {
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
      const matchesTrack = trackFilter === 'All tracks' || c.track === trackFilter;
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

  const handleToggleShortlist = useCallback((candidateId: string) => {
    setShortlistedIds((prev) =>
      prev.includes(candidateId)
        ? prev.filter((id) => id !== candidateId)
        : [...prev, candidateId],
    );
  }, []);

  const handleToggleJobAccess = useCallback((jobId: string) => {
    setPostedJobs((prev) =>
      prev.map((job) =>
        job.id === jobId ? { ...job, accessOpen: !job.accessOpen } : job,
      ),
    );
  }, []);

  const handleGenerateSprintDraft = useCallback(() => {
    const baseRole = jobTitle.trim() || 'Backend Engineer';
    setSprintChallenge(`${baseRole} — Practical Micro-Sprint`);
    setObjectiveText(
      `Implement a practical task for ${baseRole} within a ${sprintDuration} window that enforces clear edge-case handling and returns clear responses.`,
    );
    setApiIntegrationText(
      `Integrate the module cleanly into the service handler with safe fallback behavior.`,
    );
    setRoleExpectationsText(
      `${baseRole} candidates should verify edge cases and document key tradeoffs.`,
    );
    setBannerMessage('Generated sprint prompt draft from role details.');
  }, [jobTitle, sprintDuration]);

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
        const hasAuth = Boolean(localStorage.getItem('vettedsprint_auth'));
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

      const newJob: PostedJobRow = {
        id: `job-${Date.now()}`,
        title: trimmedTitle,
        company: companyName.trim() || profileCompanyName,
        location: jobLocation.trim() || 'Remote',
        compensation: compensationRange.trim() || 'Competitive',
        workType,
        sprintName: trimmedSprint,
        sprintBadge: 'Live · 5 days',
        sprintSummary: `Sprint: ${trimmedSprint} · 0 submissions · 0 verified`,
        submissionsCount: 0,
        verifiedCount: 0,
        status: 'Live',
        accessOpen: true,
      };
      setPostedJobs((prev) => [newJob, ...prev]);
      setActiveNav('posted-jobs');
      setBannerMessage(`Published "${newJob.title}" and micro-sprint.`);
    },
    [
      navigate,
      jobTitle,
      companyName,
      profileCompanyName,
      jobLocation,
      compensationRange,
      workType,
      sprintChallenge,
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
                    Compare emerging-market talent by verified ~30-minute
                    practical assessment deliverables and rubric scores.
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
                    No candidate submissions yet
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Median rubric score
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#0B7B71]">
                    —
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Appears once sprints are graded
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Avg completion time
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#2B46A8]">
                    —
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    No completed sprints recorded
                  </p>
                </div>
              </div>

              {/* Active sprints & open roles */}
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

                {allPostedJobs.filter((j) => j.status === 'Live').length ===
                0 ? (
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
                              onClick={() => handleNavClick('posted-jobs')}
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

              {/* Candidate Pool Table / Empty State */}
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
                          <th className="py-2 px-3 font-medium">
                            Completed micro-sprint
                          </th>
                          <th className="py-2 px-3 font-medium">Duration</th>
                          <th className="py-2 px-3 font-medium">Score</th>
                          <th className="py-2 px-3 font-medium">Integrity</th>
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
                            <td className="py-3 px-3 text-[11px] text-slate-700">
                              {cand.sprintName}
                            </td>
                            <td className="py-3 px-3 text-[11px] text-slate-500">
                              {cand.duration}
                            </td>
                            <td className="py-3 px-3">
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
                            <td className="py-3 px-3">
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
                    No roles published yet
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
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  View dossier
                                </button>
                              )}
                              <span className="text-[10px] text-slate-400">
                                Closed
                              </span>
                              <span className="inline-block h-4 w-7 rounded-full bg-slate-200" />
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

          {/* Role Applicants Drill-Down */}
          {activeNav === 'posted-jobs' && selectedJobForApplicants && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    Role application
                  </h1>
                  <p className="text-xs text-slate-500">
                    View candidates who applied to posted role.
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

              <section className="rounded-xl border border-slate-200/80 bg-white p-4">
                <button
                  type="button"
                  onClick={() => setSelectedJobForApplicants(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#0F172A]"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span>Back to posted jobs &amp; sprints</span>
                </button>
                <h2 className="mt-2 text-base font-bold text-[#0F172A]">
                  Applicants for {selectedJobForApplicants.title}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {selectedJobForApplicants.location}
                  {selectedJobForApplicants.compensation
                    ? ` · ${selectedJobForApplicants.compensation}`
                    : ''}{' '}
                  · {selectedJobForApplicants.submissionsCount} applicants
                </p>
              </section>

              {vettedCandidates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center">
                  <p className="text-xs font-bold text-[#0F172A]">
                    No applicants yet for this role
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Candidates who complete the attached sprint will appear
                    here for review.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {vettedCandidates.slice(0, 3).map((cand) => (
                    <div
                      key={cand.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#0F172A]">
                          {cand.code}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Location: {cand.locationTrack.split('·')[0].trim()}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Sprint duration: {cand.duration}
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
            </div>
          )}

          {/* 3. POST JOB & SPRINT (Matching screenshot structure with all fields editable) */}
          {activeNav === 'post-job' && (
            <form onSubmit={handlePublishJobAndSprint} className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  Publish a job opening &amp; micro-sprint
                </h1>
                <p className="text-xs text-slate-500">
                  Define the role and attach a 3–7 day practical simulation.
                  Candidates solve the sprint to apply directly to your team.
                </p>
              </div>

              {/* 1. Role details */}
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

              {/* 2. Application micro-sprint */}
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

                {/* Editable Instructions Block */}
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

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-[#0F172A]">
                        Deliverables Checklist
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setDeliverablesList((prev) => [
                            ...prev,
                            `Deliverable ${prev.length + 1}`,
                          ])
                        }
                        className="text-[10px] font-semibold text-[#1F53C4] hover:underline"
                      >
                        + Add item
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {deliverablesList.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="w-4 text-[10px] font-semibold text-slate-500">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            value={item}
                            onChange={(e) =>
                              setDeliverablesList((prev) =>
                                prev.map((d, i) =>
                                  i === idx ? e.target.value : d,
                                ),
                              )
                            }
                            className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 focus:border-[#2B46A8] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDeliverablesList((prev) =>
                                prev.length > 1
                                  ? prev.filter((_, i) => i !== idx)
                                  : prev,
                              )
                            }
                            aria-label="Remove deliverable"
                            className="p-1 text-slate-400 hover:text-slate-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Editable Requirements Block */}
                <div className="space-y-3 rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-4 text-xs text-slate-700">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-[#0F172A]">Requirements</p>
                    <button
                      type="button"
                      onClick={() =>
                        setRequirementsList((prev) => [
                          ...prev,
                          {
                            id: `req-${Date.now()}`,
                            title: `${prev.length + 1}. New Requirement`,
                            detail: 'Specify expected behavior or constraint.',
                          },
                        ])
                      }
                      className="text-[10px] font-semibold text-[#1F53C4] hover:underline"
                    >
                      + Add requirement
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A]">
                      Role Expectations
                    </label>
                    <textarea
                      rows={2}
                      value={roleExpectationsText}
                      onChange={(e) => setRoleExpectationsText(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-700 focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    {requirementsList.map((req) => (
                      <div
                        key={req.id}
                        className="space-y-1.5 rounded-lg border border-slate-200/70 bg-white p-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={req.title}
                            onChange={(e) =>
                              setRequirementsList((prev) =>
                                prev.map((r) =>
                                  r.id === req.id
                                    ? { ...r, title: e.target.value }
                                    : r,
                                ),
                              )
                            }
                            className="flex-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setRequirementsList((prev) =>
                                prev.length > 1
                                  ? prev.filter((r) => r.id !== req.id)
                                  : prev,
                              )
                            }
                            aria-label="Remove requirement"
                            className="p-1 text-slate-400 hover:text-slate-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={req.detail}
                          onChange={(e) =>
                            setRequirementsList((prev) =>
                              prev.map((r) =>
                                r.id === req.id
                                  ? { ...r, detail: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 focus:border-[#2B46A8] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sprint window */}
                <div>
                  <p className="text-[11px] font-semibold text-slate-700">
                    Sprint window
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    {(['30 mins', '45 mins', '1 hr'] as const).map((win) => (
                      <button
                        key={win}
                        type="button"
                        onClick={() => setSprintDuration(win)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          sprintDuration === win
                            ? 'bg-[#2B46A8] text-white'
                            : 'bg-[#F5F7F9] text-slate-600'
                        }`}
                      >
                        {win}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Evaluation rubric & criteria */}
                <div className="space-y-2.5 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-[#0F172A]">
                        Evaluation rubric &amp; criteria
                      </h3>
                      <p className="text-[10px] text-slate-500">
                        Define how automated and rubric checks weight each
                        submission.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                        Total: {totalRubricWeight}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRubricRows((prev) => [
                            ...prev,
                            {
                              id: `r-${Date.now()}`,
                              name: 'New Criterion',
                              weight: 0,
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#E8ECFA] px-2.5 py-1 text-[11px] font-semibold text-[#1F53C4]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Add criterion</span>
                      </button>
                    </div>
                  </div>

                  {rubricRows.map((row) => (
                    <div key={row.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) =>
                          setRubricRows((prev) =>
                            prev.map((item) =>
                              item.id === row.id
                                ? { ...item, name: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                      />
                      <input
                        type="number"
                        value={row.weight}
                        onChange={(e) =>
                          setRubricRows((prev) =>
                            prev.map((item) =>
                              item.id === row.id
                                ? {
                                    ...item,
                                    weight: Number(e.target.value) || 0,
                                  }
                                : item,
                            ),
                          )
                        }
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-xs text-[#0F172A] focus:border-[#2B46A8] focus:outline-none"
                      />
                      <span className="text-[11px] text-slate-400">%</span>
                      <button
                        type="button"
                        onClick={() =>
                          setRubricRows((prev) =>
                            prev.length > 1
                              ? prev.filter((item) => item.id !== row.id)
                              : prev,
                          )
                        }
                        aria-label="Remove criterion"
                        className="p-1.5 text-slate-400 hover:text-slate-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Require anti-malpractice telemetry */}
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
                      <Bookmark className="h-3.5 w-3.5" />
                      <span>
                        {shortlistedIds.includes(selectedCandidate.id)
                          ? 'Shortlisted for interview'
                          : 'Shortlist for interview'}
                      </span>
                    </button>
                  </section>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-7">
                      <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                        <div className="flex items-center justify-between">
                          <h2 className="text-sm font-bold text-[#0F172A]">
                            Standardised assessment results
                          </h2>
                          <span className="text-[10px] text-slate-400">
                            3 scored criteria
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
                          <p className="mt-1 text-[11px] italic leading-relaxed text-slate-600">
                            &ldquo;{selectedCandidate.explanation}&rdquo;
                          </p>
                        </div>
                        <div className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3.5 py-2.5 text-xs">
                          <div>
                            <p className="font-bold text-[#0F172A]">
                              Submitted Code Repository · rate-limiter-task
                            </p>
                            <p className="text-[10px] text-slate-500">
                              Node.js · TypeScript · Verified submission
                            </p>
                          </div>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        </div>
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
                            Incremental commit cadence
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
                    No candidates shortlisted yet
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
                              if (
                                row.primaryAction === 'Confirm availability'
                              ) {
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
                </section>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}