import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  LayoutGrid,
  Briefcase,
  ClipboardCheck,
  Code2,
  FileText,
  User,
  Play,
  Search,
  LogOut,
  ArrowLeft,
  Check,
  Plus,
  Download,
  ThumbsUp,
  TrendingUp,
  ChevronDown,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import {
  ALL_TRACKS,
  getCandidateTracks,
  saveCandidateTracks,
  type TrackOption,
} from '../../../utils/candidateTracks';
import { useAssessmentTelemetry } from '../../../hooks/useAssessmentTelemetry';
import { prepareCandidateSprintLaunch } from '../../../utils/publishedSprintBrief';
import {
  readAllSprintSubmissions,
  saveSprintSubmission,
  SUBMISSIONS_UPDATED_EVENT,
  type SprintSubmissionRecord,
} from '../../../utils/sprintSubmissions';

type NavSection =
  | 'dashboard'
  | 'job-openings'
  | 'assessments'
  | 'workspace'
  | 'feedback-report'
  | 'profile';

interface CandidateNavState {
  section?: NavSection;
  activeTab?: NavSection;
  workspaceBlockedNotice?: string;
}

type TrackFilter =
  | 'All roles'
  | 'Backend'
  | 'Frontend'
  | 'UI/UX'
  | 'Data Analysis'
  | 'Product'
  | 'Cybersecurity'
  | 'DevOps & Cloud'
  | 'Virtual Assistance'
  | 'HR'
  | 'QA & Testing'
  | 'Operations';

type NormalizedTrack = Exclude<TrackFilter, 'All roles'> | 'General';

type AssessmentFilter = 'All' | 'In Progress' | 'In Review' | 'Verified';

interface StoredAuthRecord {
  id?: string;
  candidateId?: string;
  memberId?: string;
  name?: string;
  email?: string;
  track?: string;
  tracks?: string[];
  demonstratedSkills?: string[];
  location?: string;
}

interface CriterionScore {
  label: string;
  weight: string;
  score: number;
  maxScore: number;
  note: string;
  barColor: 'teal' | 'blue';
}

interface FeedbackReportRecord {
  id: string;
  dropdownLabel: string;
  breadcrumbTrail: string;
  overallScore: number;
  badgeText: string;
  title: string;
  metaSummary: string;
  criteriaCountLabel: string;
  criteria: CriterionScore[];
  strengths: string;
  improvements: string;
  submissionMethod: string;
  submissionDetail: string;
  sessionChecks: string[];
  submittedExplanation: string;
}

interface AssessmentHistoryItem {
  id: string;
  reportId: string;
  title: string;
  versionAndDate: string;
  track: string;
  timeSpent: string;
  scoreLabel: string;
  scoreVariant: 'verified-teal' | 'verified-blue' | 'pending';
  status: 'Verified' | 'In Review';
  actionLabel: 'View report' | 'View task';
  summary: string;
}

interface AssessmentRowItem {
  id: string;
  sprintId: string;
  reportId: string;
  status: 'In Progress' | 'In Review' | 'Verified';
  statusPillTone: 'mint' | 'slate' | 'blue';
  categoryAndCompany: string;
  scoreBadge?: string;
  scoreBadgeTone?: 'teal' | 'blue';
  title: string;
  metaLine: string;
  actionLabel: 'Resume sprint' | 'View submission' | 'View feedback';
  actionTone: 'teal' | 'lavender' | 'mint';
  submissionSummary: string;
  submittedAt?: string;
  durationLabel?: string;
  deliverablesNote?: string;
  reviewerNote?: string;
}

interface StarterResource {
  file: string;
  tag: string;
}

interface RubricCriterion {
  title: string;
  weight: string;
  description: string;
}

interface JobOpeningItem {
  id: string;
  sprintId: string;
  title: string;
  companyAndLocation: string;
  compensation: string;
  applicantsCount: number;
  track: NormalizedTrack;
  trackLabel: string;
  trackBadge: string;
  durationLabel: string;
  description: string;
  sprintName: string;
  sprintBadge: string;
  sprintBadgeTone: 'teal' | 'slate';
  instructions: string[];
  starterResources: StarterResource[];
  rubric: RubricCriterion[];
}

interface VerifiedSprintItem {
  id: string;
  reportId: string;
  title: string;
  subtitle: string;
  scoreLabel: string;
  badgeTone: 'teal' | 'blue';
}

interface EmployerPostedListMeta {
  id?: string;
  jobId?: string;
  sprintId?: string;
  status?: string;
  accessOpen?: boolean;
  applicantsCount?: number;
}

interface PublishedEmployerJobBrief {
  id?: string;
  jobId?: string;
  sprintId?: string;
  title?: string;
  roleTitle?: string;
  company?: string;
  companyName?: string;
  location?: string;
  companyAndLocation?: string;
  compensation?: string;
  applicantsCount?: number;
  track?: string;
  trackLabel?: string;
  durationLabel?: string;
  description?: string;
  sprintName?: string;
  sprintBadge?: string;
  sprintBadgeTone?: 'teal' | 'slate';
  status?: string;
  accessOpen?: boolean;
  instructions?: string[];
  starterResources?: StarterResource[];
  rubric?: RubricCriterion[];
}

const LOCATION_TIMEZONE_OPTIONS = [
  'Lagos, Nigeria (UTC+1 / WAT)',
  'Abuja, Nigeria (UTC+1 / WAT)',
  'Nairobi, Kenya (UTC+3 / EAT)',
  'Accra, Ghana (UTC+0 / GMT)',
  'Cape Town, South Africa (UTC+2 / SAST)',
  'London, United Kingdom (UTC+0 / GMT)',
  'Berlin, Germany (UTC+1 / CET)',
  'Toronto, Canada (UTC-5 / EST)',
  'New York, USA (UTC-5 / EST)',
  'San Francisco, USA (UTC-8 / PST)',
] as const;

const EMPLOYER_JOBS_STORAGE_KEY = 'vettedsprint_employer_jobs_by_id';
const EMPLOYER_POSTED_LISTS_STORAGE_KEY =
  'vettedsprint_employer_posted_lists_by_id';
const EMPLOYER_JOBS_UPDATED_EVENT = 'vettedsprint:employer-jobs-updated';

const JOB_OPENINGS: JobOpeningItem[] = [];

const TRACK_FILTERS: TrackFilter[] = [
  'All roles',
  'Backend',
  'Frontend',
  'UI/UX',
  'Data Analysis',
  'Product',
  'Cybersecurity',
  'DevOps & Cloud',
  'Virtual Assistance',
  'HR',
  'QA & Testing',
  'Operations',
];

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'job-openings', label: 'Job openings', icon: Briefcase },
  { id: 'assessments', label: 'Assessments', icon: ClipboardCheck },
  { id: 'workspace', label: 'Workspace', icon: Code2 },
  { id: 'feedback-report', label: 'Feedback Report', icon: FileText },
  { id: 'profile', label: 'Profile', icon: User },
];

function readStoredAuth(): StoredAuthRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('vettedsprint_auth');
    return raw ? (JSON.parse(raw) as StoredAuthRecord) : null;
  } catch {
    return null;
  }
}

function normalizeTrackFilter(rawTrack?: string): NormalizedTrack {
  const value = (rawTrack || '').toLowerCase();
  if (value.includes('backend')) return 'Backend';
  if (value.includes('frontend') || value.includes('react')) return 'Frontend';
  if (value.includes('ui') || value.includes('ux') || value.includes('design')) {
    return 'UI/UX';
  }
  if (value.includes('data') || value.includes('analyst')) return 'Data Analysis';
  if (value.includes('product') || value.includes('pm')) return 'Product';
  if (value.includes('security') || value.includes('cyber')) {
    return 'Cybersecurity';
  }
  if (value.includes('devops') || value.includes('cloud')) {
    return 'DevOps & Cloud';
  }
  if (value.includes('virtual') || value.includes('assistant')) {
    return 'Virtual Assistance';
  }
  if (value.includes('hr') || value.includes('people')) return 'HR';
  if (value.includes('qa') || value.includes('test')) return 'QA & Testing';
  if (value.includes('ops') || value.includes('operation')) return 'Operations';
  return 'General';
}

function readEmployerPostedListsMap(): Record<string, EmployerPostedListMeta> {
  if (typeof window === 'undefined') return {};
  try {
    const raw =
      localStorage.getItem(EMPLOYER_POSTED_LISTS_STORAGE_KEY) ??
      sessionStorage.getItem(EMPLOYER_POSTED_LISTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;

    if (Array.isArray(parsed)) {
      const map: Record<string, EmployerPostedListMeta> = {};
      for (const entry of parsed) {
        if (!entry || typeof entry !== 'object') continue;
        const item = entry as EmployerPostedListMeta;
        const key = (item.jobId || item.id || item.sprintId || '').trim();
        if (key) map[key] = item;
        if (item.sprintId) map[item.sprintId] = item;
      }
      return map;
    }

    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, EmployerPostedListMeta>;
    }
    return {};
  } catch {
    return {};
  }
}

function isEmployerJobOpen(
  brief: PublishedEmployerJobBrief,
  postedListsByKey: Record<string, EmployerPostedListMeta>,
  keysToCheck: string[],
): boolean {
  const inlineStatus = (brief.status || '').trim().toLowerCase();
  if (inlineStatus === 'closed' || brief.accessOpen === false) {
    return false;
  }

  for (const key of keysToCheck) {
    const meta = postedListsByKey[key];
    if (!meta) continue;
    if (meta.accessOpen === false) return false;
    const metaStatus = (meta.status || '').trim().toLowerCase();
    if (metaStatus === 'closed') return false;
  }

  return true;
}

export function mergeEmployerJobOpenings(
  baseOpenings: JobOpeningItem[],
): JobOpeningItem[] {
  if (typeof window === 'undefined') return baseOpenings;

  try {
    const raw =
      localStorage.getItem(EMPLOYER_JOBS_STORAGE_KEY) ??
      sessionStorage.getItem(EMPLOYER_JOBS_STORAGE_KEY);
    if (!raw) return baseOpenings;

    const parsed = JSON.parse(raw) as unknown;
    const entries: Array<[string, PublishedEmployerJobBrief]> = Array.isArray(
      parsed,
    )
      ? parsed
          .filter((item): item is PublishedEmployerJobBrief =>
            Boolean(item && typeof item === 'object'),
          )
          .map((item, idx) => [
            (
              item.id ||
              item.jobId ||
              item.sprintId ||
              `employer-job-${idx}`
            ).trim(),
            item,
          ])
      : parsed && typeof parsed === 'object'
        ? Object.entries(parsed as Record<string, PublishedEmployerJobBrief>)
        : [];

    if (entries.length === 0) return baseOpenings;

    const postedListsByKey = readEmployerPostedListsMap();
    const mergedById = new Map<string, JobOpeningItem>();
    const sprintIdToJobId = new Map<string, string>();

    for (const job of baseOpenings) {
      mergedById.set(job.id, job);
      sprintIdToJobId.set(job.sprintId, job.id);
    }

    for (const [storageKey, brief] of entries) {
      if (!brief || typeof brief !== 'object') continue;

      const jobId = (brief.id || brief.jobId || storageKey).trim();
      const sprintId = (brief.sprintId || jobId).trim();
      if (!jobId) continue;

      const keysToCheck = [storageKey, jobId, sprintId].filter(Boolean);
      const isOpen = isEmployerJobOpen(brief, postedListsByKey, keysToCheck);

      const existingBySprint = sprintIdToJobId.get(sprintId);
      const targetId = mergedById.has(jobId)
        ? jobId
        : (existingBySprint ?? jobId);

      if (!isOpen) {
        if (!baseOpenings.some((job) => job.id === targetId)) {
          mergedById.delete(targetId);
        }
        continue;
      }

      const previous = mergedById.get(targetId);
      const meta =
        keysToCheck.map((k) => postedListsByKey[k]).find(Boolean) ?? undefined;

      const track = normalizeTrackFilter(brief.trackLabel || brief.track);
      const trackLabel =
        brief.trackLabel?.trim() || previous?.trackLabel || track;
      const companyAndLocation =
        brief.companyAndLocation?.trim() ||
        [brief.company || brief.companyName, brief.location]
          .filter(Boolean)
          .join(' · ') ||
        previous?.companyAndLocation ||
        'Remote';

      const normalized: JobOpeningItem = {
        id: targetId,
        sprintId,
        title:
          brief.title?.trim() ||
          brief.roleTitle?.trim() ||
          previous?.title ||
          'Open Role',
        companyAndLocation,
        compensation: brief.compensation ?? previous?.compensation ?? '',
        applicantsCount:
          typeof brief.applicantsCount === 'number'
            ? brief.applicantsCount
            : typeof meta?.applicantsCount === 'number'
              ? meta.applicantsCount
              : (previous?.applicantsCount ?? 0),
        track,
        trackLabel,
        trackBadge: trackLabel,
        durationLabel:
          brief.durationLabel?.trim() ||
          previous?.durationLabel ||
          'Duration ~30 mins',
        description:
          brief.description?.trim() ||
          previous?.description ||
          'Complete the practical sprint to apply directly with the hiring team.',
        sprintName:
          brief.sprintName?.trim() ||
          previous?.sprintName ||
          'Practical Role Sprint',
        sprintBadge:
          brief.sprintBadge?.trim() || previous?.sprintBadge || 'Live',
        sprintBadgeTone:
          brief.sprintBadgeTone ?? previous?.sprintBadgeTone ?? 'teal',
        instructions:
          brief.instructions && brief.instructions.length > 0
            ? brief.instructions
            : (previous?.instructions ?? [
                'Complete the assigned deliverables within the workspace.',
                'Include a concise Explanation of Approach covering key tradeoffs.',
              ]),
        starterResources:
          brief.starterResources && brief.starterResources.length > 0
            ? brief.starterResources
            : (previous?.starterResources ?? [
                { file: 'README.md', tag: 'Sprint brief' },
              ]),
        rubric:
          brief.rubric && brief.rubric.length > 0
            ? brief.rubric
            : (previous?.rubric ?? [
                {
                  title: 'Execution & Edge Cases',
                  weight: '50%',
                  description:
                    'Accuracy, completeness, and handling of edge cases.',
                },
                {
                  title: 'Explanation of Approach',
                  weight: '50%',
                  description: 'Clarity of reasoning and tradeoffs.',
                },
              ]),
      };

      mergedById.set(targetId, normalized);
      sprintIdToJobId.set(sprintId, targetId);
    }

    return Array.from(mergedById.values());
  } catch {
    return baseOpenings;
  }
}

function formatTimer(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationMinutes(elapsedSeconds: number): string {
  const mins = Math.max(1, Math.round((elapsedSeconds || 0) / 60));
  return `${mins} min`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolveTrackOptionLabel(option: TrackOption | string): string {
  if (typeof option === 'string') return option;
  if ('label' in option && typeof option.label === 'string') return option.label;
  if ('name' in option && typeof option.name === 'string') return option.name;
  return String(option);
}

function resolveTrackOptionKey(option: TrackOption | string): string {
  if (typeof option === 'string') return option;
  if (
    'id' in option &&
    (typeof option.id === 'string' || typeof option.id === 'number')
  ) {
    return String(option.id);
  }
  return resolveTrackOptionLabel(option);
}

function resolveNavFromLocation(
  pathname: string,
  reportId: string | undefined,
  state: CandidateNavState | null,
): NavSection {
  if (reportId || pathname.startsWith('/candidate/reports')) {
    return 'feedback-report';
  }
  if (pathname.startsWith('/candidate/openings')) {
    return 'job-openings';
  }
  if (pathname.startsWith('/candidate/assessments')) {
    return 'assessments';
  }
  if (pathname.startsWith('/candidate/profile')) {
    return 'profile';
  }
  if (pathname.startsWith('/candidate/dashboard')) {
    return 'dashboard';
  }

  const hinted = state?.section ?? state?.activeTab;
  if (
    hinted === 'dashboard' ||
    hinted === 'job-openings' ||
    hinted === 'assessments' ||
    hinted === 'feedback-report' ||
    hinted === 'profile'
  ) {
    return hinted;
  }

  return 'dashboard';
}

function getSubmittedSprintIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const submittedListRaw = sessionStorage.getItem(
      'vettedsprint_submitted_sprints',
    );
    const ids = new Set<string>();

    if (submittedListRaw) {
      const parsed = JSON.parse(submittedListRaw) as unknown;
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (typeof entry === 'string' && entry.trim()) {
            ids.add(entry.trim());
          }
        }
      }
    }

    const singleSubmitted = sessionStorage
      .getItem('vettedsprint_submitted_sprint_id')
      ?.trim();
    if (singleSubmitted) {
      ids.add(singleSubmitted);
    }

    if (sessionStorage.getItem('vettedsprint_sprint_submitted') === 'true') {
      const activeId = sessionStorage
        .getItem('vettedsprint_active_sprint_id')
        ?.trim();
      if (activeId) {
        ids.add(activeId);
      }
    }

    for (const record of readAllSprintSubmissions()) {
      if (record.sprintId) ids.add(record.sprintId.trim());
    }

    return Array.from(ids);
  } catch {
    return [];
  }
}

function markSprintSubmittedInStorage(sprintId: string, finalElapsed: number): void {
  try {
    const existing = new Set(getSubmittedSprintIds());
    existing.add(sprintId);
    sessionStorage.setItem(
      'vettedsprint_submitted_sprints',
      JSON.stringify(Array.from(existing)),
    );
    sessionStorage.setItem('vettedsprint_sprint_submitted', 'true');
    sessionStorage.setItem('vettedsprint_submitted_sprint_id', sprintId);
    sessionStorage.setItem(
      `vettedsprint_elapsed_${sprintId}`,
      String(Math.max(0, Math.floor(finalElapsed))),
    );
    sessionStorage.setItem(
      'vettedsprint_elapsed_seconds',
      String(Math.max(0, Math.floor(finalElapsed))),
    );
    sessionStorage.removeItem(`vettedsprint_timer_started_at_${sprintId}`);
    sessionStorage.removeItem('vettedsprint_timer_started_at');
  } catch {
    // ignore storage errors
  }
}

function getStartedSprintId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const submittedIds = new Set(getSubmittedSprintIds());
    const started =
      sessionStorage.getItem('vettedsprint_started_assessment') === 'true';
    const activeId =
      sessionStorage.getItem('vettedsprint_active_sprint_id')?.trim() || '';
    if (!started || !activeId) return null;
    if (submittedIds.has(activeId)) return null;
    return activeId;
  } catch {
    return null;
  }
}

function readPersistedElapsedSeconds(sprintId: string | null): {
  seconds: number;
  isTicking: boolean;
} {
  if (typeof window === 'undefined' || !sprintId) {
    return { seconds: 0, isTicking: false };
  }

  try {
    const submittedIds = new Set(getSubmittedSprintIds());
    const isSubmitted = submittedIds.has(sprintId);

    const perSprintRaw =
      sessionStorage.getItem(`vettedsprint_elapsed_${sprintId}`) ??
      sessionStorage.getItem(`vettedsprint_timer_${sprintId}`) ??
      sessionStorage.getItem('vettedsprint_elapsed_seconds');

    let baseSeconds = 0;
    if (perSprintRaw !== null) {
      const parsed = Number(perSprintRaw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        baseSeconds = Math.floor(parsed);
      }
    }

    if (isSubmitted) {
      return { seconds: baseSeconds, isTicking: false };
    }

    const startedAtRaw =
      sessionStorage.getItem(`vettedsprint_timer_started_at_${sprintId}`) ??
      sessionStorage.getItem('vettedsprint_timer_started_at');

    if (startedAtRaw) {
      const startedAtMs = Number(startedAtRaw);
      if (Number.isFinite(startedAtMs) && startedAtMs > 0) {
        const deltaSeconds = Math.max(
          0,
          Math.floor((Date.now() - startedAtMs) / 1000),
        );
        return { seconds: baseSeconds + deltaSeconds, isTicking: true };
      }
    }

    return { seconds: baseSeconds, isTicking: true };
  } catch {
    return { seconds: 0, isTicking: false };
  }
}

function setStartedSprint(sprintId: string): void {
  try {
    const remainingSubmitted = getSubmittedSprintIds().filter(
      (id) => id !== sprintId,
    );
    sessionStorage.setItem(
      'vettedsprint_submitted_sprints',
      JSON.stringify(remainingSubmitted),
    );
    if (
      sessionStorage.getItem('vettedsprint_submitted_sprint_id') === sprintId
    ) {
      sessionStorage.removeItem('vettedsprint_submitted_sprint_id');
    }
    sessionStorage.removeItem('vettedsprint_sprint_submitted');
    sessionStorage.setItem('vettedsprint_started_assessment', 'true');
    sessionStorage.setItem('vettedsprint_active_sprint_id', sprintId);
    sessionStorage.removeItem('vettedsprint_workspace_readonly');
    sessionStorage.removeItem('vettedsprint_viewed_submission_id');
    sessionStorage.setItem(`vettedsprint_elapsed_${sprintId}`, '0');
    sessionStorage.setItem('vettedsprint_elapsed_seconds', '0');
    sessionStorage.setItem(
      `vettedsprint_timer_started_at_${sprintId}`,
      String(Date.now()),
    );
    sessionStorage.setItem('vettedsprint_timer_started_at', String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

function buildFeedbackReportFromSubmission(
  record: SprintSubmissionRecord,
): FeedbackReportRecord {
  const total = Math.max(1, record.totalDeliverables || 1);
  const completed = Math.min(
    total,
    Math.max(0, record.completedDeliverables || 0),
  );
  const overallScore = Math.round((completed / total) * 100);
  const durationLabel = formatDurationMinutes(record.elapsedSeconds);
  const submittedDate = new Date(record.submittedAt).toLocaleDateString();

  return {
    id: record.reportId,
    dropdownLabel: `${record.roleTitle} (${overallScore}/100)`,
    breadcrumbTrail: `Openings > ${record.roleTitle} > Submitted > Feedback Report`,
    overallScore,
    badgeText:
      overallScore >= 70 ? 'Platform-verified sprint' : 'Submitted sprint',
    title: `${record.roleTitle} — Assessment Report`,
    metaSummary: `${record.trackLabel} · ${durationLabel} · Submitted ${submittedDate}`,
    criteriaCountLabel: '1 scored criterion',
    criteria: [
      {
        label: 'Deliverables Completed',
        weight: '100%',
        score: overallScore,
        maxScore: 100,
        note: `${completed} of ${total} deliverables completed in workspace`,
        barColor: overallScore >= 85 ? 'teal' : 'blue',
      },
    ],
    strengths:
      completed === total
        ? 'Completed all requested deliverables and submitted a structured workspace snapshot.'
        : `Completed ${completed} of ${total} deliverables within the sprint window.`,
    improvements:
      completed < total
        ? 'Finish remaining deliverables and expand edge-case notes before final submission.'
        : 'Continue documenting concurrency, failure recovery, and rollout tradeoffs.',
    submissionMethod: 'VettedSprint Workspace',
    submissionDetail: `${record.files.length} file snapshot(s) persisted under submission ${record.submissionId}.`,
    sessionChecks: [
      'Incremental deliverable snapshot recorded',
      'Original-work declaration attached',
    ],
    submittedExplanation:
      record.approachExplanation ||
      record.notes ||
      'No written explanation was attached to this submission.',
  };
}

export function CandidateDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const { reportId } = useParams();
  const locationState = (location.state as CandidateNavState | null) ?? null;

  const [employerJobsRevision, setEmployerJobsRevision] = useState(0);
  const [authRevision, setAuthRevision] = useState(0);
  const [submissions, setSubmissions] = useState<SprintSubmissionRecord[]>(() =>
    readAllSprintSubmissions(),
  );

  useEffect(() => {
    const refreshJobs = () => setEmployerJobsRevision((prev) => prev + 1);
    const refreshSubmissions = () => setSubmissions(readAllSprintSubmissions());
    const refreshAuth = () => setAuthRevision((prev) => prev + 1);

    window.addEventListener('storage', refreshJobs);
    window.addEventListener('focus', refreshJobs);
    window.addEventListener('pageshow', refreshJobs);
    window.addEventListener('visibilitychange', refreshJobs);
    window.addEventListener(EMPLOYER_JOBS_UPDATED_EVENT, refreshJobs);

    window.addEventListener('storage', refreshSubmissions);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, refreshSubmissions);

    window.addEventListener('storage', refreshAuth);
    return () => {
      window.removeEventListener('storage', refreshJobs);
      window.removeEventListener('focus', refreshJobs);
      window.removeEventListener('pageshow', refreshJobs);
      window.removeEventListener('visibilitychange', refreshJobs);
      window.removeEventListener(EMPLOYER_JOBS_UPDATED_EVENT, refreshJobs);

      window.removeEventListener('storage', refreshSubmissions);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, refreshSubmissions);

      window.removeEventListener('storage', refreshAuth);
    };
  }, []);

  const allJobOpenings = useMemo(
    () => mergeEmployerJobOpenings(JOB_OPENINGS),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employerJobsRevision],
  );

  const feedbackReportsMap = useMemo<Record<string, FeedbackReportRecord>>(() => {
    const map: Record<string, FeedbackReportRecord> = {};
    for (const sub of submissions) {
      const report = buildFeedbackReportFromSubmission(sub);
      map[report.id] = report;
      map[sub.submissionId] = report;
    }
    return map;
  }, [submissions]);

  const reportList = useMemo<FeedbackReportRecord[]>(() => {
    const unique = new Map<string, FeedbackReportRecord>();
    for (const report of Object.values(feedbackReportsMap)) {
      unique.set(report.id, report);
    }
    return Array.from(unique.values());
  }, [feedbackReportsMap]);

  const assessmentHistory = useMemo<AssessmentHistoryItem[]>(() => {
    return submissions.map((sub) => {
      const total = Math.max(1, sub.totalDeliverables || 1);
      const pct = Math.round(
        (Math.min(total, sub.completedDeliverables || 0) / total) * 100,
      );
      const isVerified = pct >= 70;
      return {
        id: sub.submissionId,
        reportId: sub.reportId,
        title: sub.roleTitle,
        versionAndDate: `Submitted ${new Date(sub.submittedAt).toLocaleDateString()}`,
        track: sub.trackLabel,
        timeSpent: formatDurationMinutes(sub.elapsedSeconds),
        scoreLabel: `${pct}/100`,
        scoreVariant: pct >= 85 ? 'verified-teal' : 'verified-blue',
        status: isVerified ? 'Verified' : 'In Review',
        actionLabel: 'View report',
        summary:
          sub.approachExplanation ||
          sub.notes ||
          'Submitted via VettedSprint Workspace.',
      };
    });
  }, [submissions]);

  const verifiedMicroSprints = useMemo<VerifiedSprintItem[]>(() => {
    return submissions
      .map((sub) => {
        const total = Math.max(1, sub.totalDeliverables || 1);
        const pct = Math.round(
          (Math.min(total, sub.completedDeliverables || 0) / total) * 100,
        );
        return {
          id: sub.submissionId,
          reportId: sub.reportId,
          title: sub.roleTitle,
          subtitle: `${sub.trackLabel} · ${formatDurationMinutes(sub.elapsedSeconds)}`,
          scoreLabel: `${pct}/100`,
          badgeTone: (pct >= 85 ? 'teal' : 'blue') as 'teal' | 'blue',
        };
      })
      .filter((item) => Number.parseInt(item.scoreLabel, 10) >= 70);
  }, [submissions]);

  const [submittedSprintIds, setSubmittedSprintIds] = useState<string[]>(() =>
    getSubmittedSprintIds(),
  );
  const [activeSprintId, setActiveSprintId] = useState<string | null>(() =>
    getStartedSprintId(),
  );

  const isActiveSprintSubmitted = useMemo(() => {
    if (!activeSprintId) return false;
    return submittedSprintIds.includes(activeSprintId);
  }, [activeSprintId, submittedSprintIds]);

  const hasStartedAssessment = Boolean(
    activeSprintId && !isActiveSprintSubmitted,
  );

  const activeSprintOpening = useMemo(() => {
    if (!hasStartedAssessment || !activeSprintId) return null;
    return (
      allJobOpenings.find((job) => job.sprintId === activeSprintId) ?? null
    );
  }, [hasStartedAssessment, activeSprintId, allJobOpenings]);

  const assessmentItems = useMemo<AssessmentRowItem[]>(() => {
    const rows: AssessmentRowItem[] = [];

    if (activeSprintOpening && !isActiveSprintSubmitted) {
      rows.push({
        id: `active-${activeSprintOpening.sprintId}`,
        sprintId: activeSprintOpening.sprintId,
        reportId: '',
        status: 'In Progress',
        statusPillTone: 'mint',
        categoryAndCompany: activeSprintOpening.companyAndLocation,
        title: activeSprintOpening.sprintName,
        metaLine: `${activeSprintOpening.title} · ${activeSprintOpening.trackLabel}`,
        actionLabel: 'Resume sprint',
        actionTone: 'teal',
        submissionSummary: activeSprintOpening.description,
      });
    }

    for (const sub of submissions) {
      const total = Math.max(1, sub.totalDeliverables || 1);
      const pct = Math.round(
        (Math.min(total, sub.completedDeliverables || 0) / total) * 100,
      );
      const isVerified = pct >= 70;
      rows.push({
        id: sub.submissionId,
        sprintId: sub.sprintId,
        reportId: sub.reportId,
        status: isVerified ? 'Verified' : 'In Review',
        statusPillTone: isVerified ? 'blue' : 'slate',
        categoryAndCompany: sub.trackLabel,
        scoreBadge: `${pct}/100`,
        scoreBadgeTone: pct >= 85 ? 'teal' : 'blue',
        title: sub.roleTitle,
        metaLine: `Submitted ${new Date(sub.submittedAt).toLocaleDateString()} · ${formatDurationMinutes(sub.elapsedSeconds)}`,
        actionLabel: 'View feedback',
        actionTone: 'mint',
        submissionSummary:
          sub.approachExplanation ||
          `${sub.completedDeliverables}/${sub.totalDeliverables} deliverables completed.`,
        submittedAt: sub.submittedAt,
        durationLabel: formatDurationMinutes(sub.elapsedSeconds),
        deliverablesNote: `${sub.completedDeliverables}/${sub.totalDeliverables} deliverables`,
      });
    }

    return rows;
  }, [activeSprintOpening, isActiveSprintSubmitted, submissions]);

  const storedAuth = useMemo<StoredAuthRecord | null>(
    () => readStoredAuth(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [authRevision],
  );

  const candidateId = useMemo(() => {
    const rawId =
      storedAuth?.candidateId || storedAuth?.id || storedAuth?.memberId || '';
    return rawId.trim() || 'Pending ID';
  }, [storedAuth]);

  const [selectedTracks, setSelectedTracks] = useState<string[]>(() =>
    getCandidateTracks(storedAuth?.track || ''),
  );

  const [profileName, setProfileName] = useState(
    () => storedAuth?.name?.trim() || 'Candidate',
  );
  const [profileEmail, setProfileEmail] = useState(
    () => storedAuth?.email?.trim() || '',
  );
  const [profileTrack, setProfileTrack] = useState(
    () => selectedTracks[0] || storedAuth?.track?.trim() || '',
  );
  const [profileLocation, setProfileLocation] = useState<string>(() => {
    if (
      storedAuth?.location &&
      (LOCATION_TIMEZONE_OPTIONS as readonly string[]).includes(
        storedAuth.location,
      )
    ) {
      return storedAuth.location;
    }
    return LOCATION_TIMEZONE_OPTIONS[0];
  });

  useEffect(() => {
    if (!storedAuth) return;
    if (storedAuth.name?.trim()) setProfileName(storedAuth.name.trim());
    if (storedAuth.email?.trim()) setProfileEmail(storedAuth.email.trim());
    if (
      storedAuth.location &&
      (LOCATION_TIMEZONE_OPTIONS as readonly string[]).includes(
        storedAuth.location,
      )
    ) {
      setProfileLocation(storedAuth.location);
    }
  }, [storedAuth]);

  const demonstratedSkills = useMemo<string[]>(() => {
    return Array.isArray(storedAuth?.demonstratedSkills)
      ? storedAuth.demonstratedSkills
      : [];
  }, [storedAuth]);

  const firstName = useMemo(() => {
    const cleaned = profileName.trim().split(/[\s.@]/)[0];
    return cleaned
      ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      : 'Candidate';
  }, [profileName]);

  const avatarInitials = useMemo(() => getInitials(profileName), [profileName]);

  const sidebarLocationLabel = useMemo(() => {
    const cityPart = profileLocation.split(',')[0]?.trim() || 'Local';
    const shortTrack =
      selectedTracks.length > 1
        ? `${selectedTracks.length} tracks`
        : (selectedTracks[0] || profileTrack).split(' ')[0] || 'Track';
    return `${shortTrack} · ${cityPart}`;
  }, [selectedTracks, profileTrack, profileLocation]);

  const [activeNav, setActiveNav] = useState<NavSection>(() =>
    resolveNavFromLocation(location.pathname, reportId, locationState),
  );

  const [selectedReportId, setSelectedReportId] = useState<string>(() => {
    if (reportId && feedbackReportsMap[reportId]) return reportId;
    return reportList[0]?.id ?? '';
  });
  const [assessmentFilter, setAssessmentFilter] =
    useState<AssessmentFilter>('All');
  const [inspectedSubmission, setInspectedSubmission] =
    useState<AssessmentRowItem | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<TrackFilter>('All roles');
  const [searchQuery, setSearchQuery] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [explanationDraft, setExplanationDraft] = useState('');

  const initialTimerState = useMemo(() => {
    const sid = getStartedSprintId();
    return readPersistedElapsedSeconds(sid);
  }, []);

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    initialTimerState.seconds,
  );
  const [timerRunning, setTimerRunning] = useState<boolean>(
    initialTimerState.isTicking,
  );
  const [selectedItem, setSelectedItem] =
    useState<AssessmentHistoryItem | null>(null);
  const [inspectingJob, setInspectingJob] = useState<JobOpeningItem | null>(
    null,
  );
  const [bannerMessage, setBannerMessage] = useState<string | null>(
    () => locationState?.workspaceBlockedNotice || null,
  );

  const persistProfileState = useCallback(
    (
      nextName: string,
      nextEmail: string,
      nextTrack: string,
      nextTracks: string[],
      nextLocation: string,
    ) => {
      const savedTracks = saveCandidateTracks(nextTracks);
      try {
        localStorage.setItem(
          'vettedsprint_auth',
          JSON.stringify({
            ...(storedAuth ?? {}),
            name: nextName.trim(),
            email: nextEmail.trim(),
            track: savedTracks[0] || nextTrack.trim() || '',
            tracks: savedTracks,
            demonstratedSkills,
            location: nextLocation,
          }),
        );
      } catch {
        // ignore storage errors
      }
    },
    [storedAuth, demonstratedSkills],
  );

  const syncSprintSession = useCallback(() => {
    const latestSubmitted = getSubmittedSprintIds();
    setSubmittedSprintIds(latestSubmitted);

    const nextSprintId = getStartedSprintId();
    setActiveSprintId(nextSprintId);

    const timerSnapshot = readPersistedElapsedSeconds(nextSprintId);
    setElapsedSeconds(timerSnapshot.seconds);
    setTimerRunning(Boolean(nextSprintId) && timerSnapshot.isTicking);
  }, []);

  const {
    exitCount: telemetryExitCount,
    pasteCount: telemetryPasteCount,
    elapsedSeconds: telemetryElapsedSeconds,
    resetTelemetry,
    getTelemetrySnapshot,
  } = useAssessmentTelemetry({
    enabled: hasStartedAssessment,
    sprintId: activeSprintId,
    exitDebounceMs: 800,
  });

  const beginSprintSession = useCallback(
    (jobOrSprintId: JobOpeningItem | string) => {
      const targetJob =
        typeof jobOrSprintId === 'string'
          ? allJobOpenings.find(
              (j) => j.sprintId === jobOrSprintId || j.id === jobOrSprintId,
            )
          : jobOrSprintId;

      const fallbackId =
        typeof jobOrSprintId === 'string' ? jobOrSprintId : jobOrSprintId.id;
      const fallbackSprintId =
        typeof jobOrSprintId === 'string' ? undefined : jobOrSprintId.sprintId;

      const sprintId = targetJob
        ? prepareCandidateSprintLaunch({
            id: targetJob.id,
            sprintId: targetJob.sprintId,
          })
        : prepareCandidateSprintLaunch({
            id: fallbackId,
            sprintId: fallbackSprintId,
          });

      setStartedSprint(sprintId);
      setExplanationDraft('');
      resetTelemetry();
      try {
        sessionStorage.removeItem(`vettedsprint_telemetry_${sprintId}`);
      } catch {
        // ignore storage errors
      }
      setSubmittedSprintIds((prev) => prev.filter((id) => id !== sprintId));
      setActiveSprintId(sprintId);
      setElapsedSeconds(0);
      setTimerRunning(true);
      navigate(`/candidate/workspace/${encodeURIComponent(sprintId)}`, {
        state: { readOnly: false },
      });
    },
    [allJobOpenings, navigate, resetTelemetry],
  );

  useEffect(() => {
    const resolved = resolveNavFromLocation(
      location.pathname,
      reportId,
      locationState,
    );
    setActiveNav(resolved);
    if (reportId && feedbackReportsMap[reportId]) {
      setSelectedReportId(reportId);
    } else if (!selectedReportId && reportList[0]) {
      setSelectedReportId(reportList[0].id);
    }
    if (locationState?.workspaceBlockedNotice) {
      setBannerMessage(locationState.workspaceBlockedNotice);
    }
    setEmployerJobsRevision((prev) => prev + 1);
    syncSprintSession();
  }, [
    location.key,
    location.pathname,
    reportId,
    locationState,
    syncSprintSession,
    feedbackReportsMap,
    reportList,
    selectedReportId,
  ]);

  useEffect(() => {
    window.addEventListener('focus', syncSprintSession);
    window.addEventListener('storage', syncSprintSession);
    return () => {
      window.removeEventListener('focus', syncSprintSession);
      window.removeEventListener('storage', syncSprintSession);
    };
  }, [syncSprintSession]);

  useEffect(() => {
    if (!timerRunning || !hasStartedAssessment || isActiveSprintSubmitted) {
      return;
    }

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (activeSprintId) {
          try {
            sessionStorage.setItem(
              `vettedsprint_elapsed_${activeSprintId}`,
              String(next),
            );
            sessionStorage.setItem(
              'vettedsprint_elapsed_seconds',
              String(next),
            );
          } catch {
            // ignore storage errors
          }
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    timerRunning,
    hasStartedAssessment,
    isActiveSprintSubmitted,
    activeSprintId,
  ]);

  useEffect(() => {
    if (!inspectedSubmission && !selectedItem) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setInspectedSubmission(null);
        setSelectedItem(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedSubmission, selectedItem]);

  const candidateTrackJobs = useMemo(() => {
    if (selectedTracks.length === 0) return allJobOpenings;

    const normalizedSelected = new Set(
      selectedTracks.map((t) => normalizeTrackFilter(t)),
    );

    const matched = allJobOpenings.filter(
      (job) =>
        selectedTracks.includes(job.trackLabel) ||
        selectedTracks.includes(job.track) ||
        normalizedSelected.has(job.track) ||
        job.track === 'General',
    );

    return matched.length > 0 ? matched : allJobOpenings;
  }, [allJobOpenings, selectedTracks]);

  const availableTrackFilters = useMemo<TrackFilter[]>(() => {
    return TRACK_FILTERS.filter((filter) => {
      if (filter === 'All roles') return true;
      return candidateTrackJobs.some((job) => job.track === filter);
    });
  }, [candidateTrackJobs]);

  function toggleProfileTrack(trackOption: TrackOption | string) {
    const trackLabel = resolveTrackOptionLabel(trackOption);
    setSelectedTracks((prev) => {
      const exists = prev.includes(trackLabel);
      if (exists && prev.length === 1) {
        setBannerMessage('Select at least one track on your profile.');
        return prev;
      }
      const next = exists
        ? prev.filter((t) => t !== trackLabel)
        : [...prev, trackLabel];
      const nextPrimary = next[0] || '';
      setProfileTrack(nextPrimary);
      setSelectedTrack('All roles');
      setInspectingJob(null);
      persistProfileState(
        profileName,
        profileEmail,
        nextPrimary,
        next,
        profileLocation,
      );
      return next;
    });
  }

  const activeReport = selectedReportId
    ? (feedbackReportsMap[selectedReportId] ?? null)
    : null;

  const filterCounts = useMemo<Record<AssessmentFilter, number>>(
    () => ({
      All: assessmentItems.length,
      'In Progress': assessmentItems.filter((a) => a.status === 'In Progress')
        .length,
      'In Review': assessmentItems.filter((a) => a.status === 'In Review')
        .length,
      Verified: assessmentItems.filter((a) => a.status === 'Verified').length,
    }),
    [assessmentItems],
  );

  const visibleAssessments = useMemo(() => {
    if (assessmentFilter === 'All') return assessmentItems;
    return assessmentItems.filter((a) => a.status === assessmentFilter);
  }, [assessmentFilter, assessmentItems]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return assessmentHistory;
    return assessmentHistory.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.track.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q) ||
        item.versionAndDate.toLowerCase().includes(q),
    );
  }, [assessmentHistory, historySearch]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidateTrackJobs.filter((job) => {
      const matchesTrack =
        selectedTrack === 'All roles' || job.track === selectedTrack;
      if (!matchesTrack) return false;
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.companyAndLocation.toLowerCase().includes(q) ||
        job.track.toLowerCase().includes(q) ||
        job.trackLabel.toLowerCase().includes(q) ||
        job.sprintName.toLowerCase().includes(q) ||
        job.description.toLowerCase().includes(q)
      );
    });
  }, [candidateTrackJobs, selectedTrack, searchQuery]);

  function openWorkspaceForItem(
    sprintId: string,
    options?: {
      readOnly?: boolean;
      submissionId?: string;
    },
  ) {
    const isReadOnly = Boolean(options?.readOnly);

    try {
      sessionStorage.setItem('vettedsprint_active_sprint_id', sprintId);
      sessionStorage.setItem(
        'vettedsprint_workspace_readonly',
        isReadOnly ? 'true' : 'false',
      );
      if (options?.submissionId) {
        sessionStorage.setItem(
          'vettedsprint_viewed_submission_id',
          options.submissionId,
        );
      } else {
        sessionStorage.removeItem('vettedsprint_viewed_submission_id');
      }
    } catch {
      return;
    }

    navigate(`/candidate/workspace/${encodeURIComponent(sprintId)}`, {
      state: {
        readOnly: isReadOnly,
        submissionId: options?.submissionId ?? null,
      },
    });
  }

  function openReport(nextReportId: string) {
    setSelectedReportId(nextReportId);
    setActiveNav('feedback-report');
    if (nextReportId && feedbackReportsMap[nextReportId]) {
      navigate(`/candidate/reports/${encodeURIComponent(nextReportId)}`, {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    } else {
      navigate('/candidate/reports', {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    }
  }

  function handleCompleteSprintSubmission() {
    if (!activeSprintId) return;
    const telemetrySnapshot = getTelemetrySnapshot();
    const submissionId = `sub-${activeSprintId}-${Date.now()}`;
    const submissionReportId = `report-${activeSprintId}-${Date.now()}`;
    const totalDeliverables = activeSprintOpening?.starterResources.length || 1;
    const completedDeliverables = explanationDraft.trim()
      ? totalDeliverables
      : Math.max(1, totalDeliverables - 1);

    setTimerRunning(false);
    markSprintSubmittedInStorage(activeSprintId, elapsedSeconds);
    saveSprintSubmission({
      submissionId,
      sprintId: activeSprintId,
      reportId: submissionReportId,
      roleTitle: activeSprintOpening?.title || activeSprintId,
      trackLabel: activeSprintOpening?.trackLabel || profileTrack || 'General',
      submittedAt: new Date().toISOString(),
      elapsedSeconds,
      completedDeliverables,
      totalDeliverables,
      files: [],
      approachExplanation: explanationDraft.trim() || undefined,
    });

    try {
      sessionStorage.setItem(
        `vettedsprint_telemetry_${activeSprintId}`,
        JSON.stringify(telemetrySnapshot),
      );
      sessionStorage.setItem(
        'vettedsprint_latest_telemetry',
        JSON.stringify(telemetrySnapshot),
      );
      if (explanationDraft.trim()) {
        sessionStorage.setItem(
          `vettedsprint_explanation_${activeSprintId}`,
          explanationDraft,
        );
      }
    } catch {
      // ignore storage errors
    }

    setSubmittedSprintIds(getSubmittedSprintIds());
    setActiveSprintId(null);
    setSelectedReportId(submissionReportId);
    setBannerMessage(
      `Sprint submitted at ${formatTimer(elapsedSeconds)}. Timer stopped.`,
    );
  }

  function handleDownloadSummary() {
    if (!activeReport) return;

    const lines = [
      activeReport.title,
      `Candidate: ${profileName}`,
      `Overall Score: ${activeReport.overallScore}/100 (${activeReport.badgeText})`,
      `Summary: ${activeReport.metaSummary}`,
      '',
      'Skills Assessed & Criterion Scores:',
      ...activeReport.criteria.map(
        (c) => `- ${c.label}: ${c.score}/${c.maxScore} — ${c.note}`,
      ),
      '',
      `Strengths: ${activeReport.strengths}`,
      `Next improvements: ${activeReport.improvements}`,
      `Your submitted explanation: ${activeReport.submittedExplanation}`,
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeReport.id}-feedback-summary.txt`;
    link.click();
    URL.revokeObjectURL(url);

    setBannerMessage(`Downloaded feedback summary for ${activeReport.title}.`);
  }

  function handleNavClick(id: NavSection) {
    setInspectingJob(null);
    setInspectedSubmission(null);
    setBannerMessage(null);

    if (id === 'workspace') {
      const startedSprint = getStartedSprintId();

      if (!startedSprint) {
        setActiveSprintId(null);
        setTimerRunning(false);
        setActiveNav('job-openings');
        navigate('/candidate/openings', {
          state: { section: 'job-openings', activeTab: 'job-openings' },
        });
        setBannerMessage(
          'No unfinished sprint in progress. Choose a role in Job openings and click "Begin assessment" to open the workspace.',
        );
        return;
      }

      setActiveSprintId(startedSprint);
      openWorkspaceForItem(startedSprint, { readOnly: false });
      return;
    }

    if (id === 'feedback-report') {
      setActiveNav('feedback-report');
      const targetId = selectedReportId || reportList[0]?.id || '';
      if (targetId && feedbackReportsMap[targetId]) {
        navigate(`/candidate/reports/${encodeURIComponent(targetId)}`, {
          state: { section: 'feedback-report', activeTab: 'feedback-report' },
        });
      } else {
        navigate('/candidate/reports', {
          state: { section: 'feedback-report', activeTab: 'feedback-report' },
        });
      }
      return;
    }

    const routeMap: Record<
      Exclude<NavSection, 'workspace' | 'feedback-report'>,
      string
    > = {
      dashboard: '/candidate/dashboard',
      'job-openings': '/candidate/openings',
      assessments: '/candidate/assessments',
      profile: '/candidate/profile',
    };

    setActiveNav(id);
    navigate(routeMap[id], { state: { section: id, activeTab: id } });
  }

  function handleAssessmentAction(item: AssessmentRowItem) {
    if (item.actionLabel === 'Resume sprint') {
      setTimerRunning(true);
      openWorkspaceForItem(item.sprintId, { readOnly: false });
      return;
    }
    if (item.actionLabel === 'View feedback') {
      openReport(item.reportId);
      return;
    }
    setInspectedSubmission(item);
  }

  function handleLogout() {
    try {
      localStorage.removeItem('vettedsprint_auth');
      sessionStorage.removeItem('vettedsprint_started_assessment');
      sessionStorage.removeItem('vettedsprint_active_sprint_id');
      sessionStorage.removeItem('vettedsprint_workspace_readonly');
      sessionStorage.removeItem('vettedsprint_viewed_submission_id');
      sessionStorage.removeItem('vettedsprint_sprint_submitted');
      sessionStorage.removeItem('vettedsprint_submitted_sprint_id');
      sessionStorage.removeItem('vettedsprint_submitted_sprints');
      sessionStorage.removeItem('vettedsprint_elapsed_seconds');
      sessionStorage.removeItem('vettedsprint_timer_started_at');
      sessionStorage.removeItem('vettedsprint_latest_telemetry');
      if (activeSprintId) {
        sessionStorage.removeItem(`vettedsprint_telemetry_${activeSprintId}`);
        sessionStorage.removeItem(`vettedsprint_explanation_${activeSprintId}`);
      }
    } catch {
      // ignore storage errors
    }
    resetTelemetry();
    setExplanationDraft('');
    setActiveSprintId(null);
    setSubmittedSprintIds([]);
    setElapsedSeconds(0);
    setTimerRunning(false);
    navigate('/login');
  }

  const pageTitle = useMemo(() => {
    if (activeNav === 'assessments') return 'Assessments';
    if (activeNav === 'workspace') return 'Sprint workspace';
    if (activeNav === 'feedback-report') return 'Feedback Report';
    if (activeNav === 'profile') return 'Candidate profile';
    return `Welcome, ${firstName}`;
  }, [activeNav, firstName]);

  const pageSubtitle = useMemo(() => {
    if (activeNav === 'assessments')
      return 'Track your active in-platform sprints, pending assessor reviews, and verified feedback reports.';
    if (activeNav === 'workspace') return 'Track-specific workspace environment.';
    if (activeNav === 'feedback-report')
      return 'Detailed skill evaluation, rubric breakdown, and submitted work.';
    if (activeNav === 'profile')
      return 'Manage your candidate profile, select one or more tracks, and choose your location and timezone.';
    return 'Pick a role from Job openings to begin your first ~30-minute practical assessment.';
  }, [activeNav]);

  const trackBadgeText =
    selectedTracks.length > 1
      ? `${selectedTracks.length} tracks`
      : selectedTracks[0]
        ? `${selectedTracks[0].split(' ')[0]} track`
        : 'No track selected';

  const scoreRingAngle = activeReport
    ? Math.round((activeReport.overallScore / 100) * 360)
    : 0;

  const isSubmittedInspectedItem = inspectedSubmission
    ? inspectedSubmission.status !== 'In Progress'
    : false;

  const completedAssessmentsTotal = Math.max(
    assessmentHistory.filter((item) => item.status === 'Verified').length +
      submittedSprintIds.length,
    submissions.length,
  );

  const latestVerifiedScore = reportList[0]?.overallScore ?? null;

  return (
    <div className="flex min-h-screen bg-[#F4F8F7] text-[#0F172A]">
      {/* Left Sidebar */}
      <aside className="flex w-56 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white">
        <div>
          <div className="flex h-16 items-center border-b border-slate-100 px-5">
            <BrandLogo to="/" />
          </div>

          <nav aria-label="Candidate navigation" className="space-y-1 px-3 pt-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              const isWorkspaceLocked =
                item.id === 'workspace' && !hasStartedAssessment;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  aria-disabled={isWorkspaceLocked || undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#DCECE9] font-semibold text-[#0B7B71]'
                      : isWorkspaceLocked
                        ? 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-[#0F172A]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-[#0B7B71]'
                          : isWorkspaceLocked
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {isWorkspaceLocked && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                      Locked
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 p-3">
          <div className="flex items-center gap-2 px-2 py-1">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#0B7B71]" />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#0F172A]">
                {profileName}
              </p>
              <p className="truncate text-[10px] font-medium text-slate-600">
                {sidebarLocationLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#DCECE9] py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#CBE3DF]"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-700" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {activeNav !== 'assessments' &&
          activeNav !== 'feedback-report' &&
          activeNav !== 'job-openings' && (
            <header className="flex min-h-16 items-center bg-[#F4F8F7] px-6 pt-4 pb-3">
              <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    {pageTitle}
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {pageSubtitle}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleNavClick('job-openings')}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                  >
                    <Briefcase className="h-3.5 w-3.5" />
                    <span>Browse job openings</span>
                  </button>
                </div>
              </div>
            </header>
          )}

        {/* Body */}
        <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-6 pt-4 pb-8">
          {bannerMessage && (
            <div className="flex items-center justify-between rounded-xl border border-[#0B7B71]/25 bg-[#E6F4F2] px-4 py-2.5 text-xs font-medium text-[#09645C]">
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

          {/* VIEW 1: DASHBOARD */}
          {activeNav === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-700">
                    Completed assessments
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0F172A]">
                    {completedAssessmentsTotal}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {completedAssessmentsTotal === 0
                      ? 'No sprints submitted yet'
                      : `${completedAssessmentsTotal} sprint${
                          completedAssessmentsTotal === 1 ? '' : 's'
                        } submitted`}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-700">
                    Latest verified score
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0B7B71]">
                    {latestVerifiedScore !== null
                      ? `${latestVerifiedScore}/100`
                      : '--/100'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {latestVerifiedScore !== null
                      ? 'Based on latest workspace submission'
                      : 'Awaiting first verified sprint'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-700">
                    Active task timer
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0B7B71]">
                    {hasStartedAssessment
                      ? formatTimer(elapsedSeconds)
                      : '00:00'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {activeSprintOpening
                      ? timerRunning
                        ? `Running · ${activeSprintOpening.sprintName}`
                        : `Paused · ${activeSprintOpening.sprintName}`
                      : 'No active sprint in progress'}
                  </p>
                </div>
              </div>

              {activeSprintOpening && !isActiveSprintSubmitted ? (
                <section className="rounded-xl border border-[#0B7B71]/30 bg-[#F3FAF9] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#0B7B71]" />
                        In progress · {activeSprintOpening.track}
                      </span>
                      <h2 className="mt-2 text-base font-bold text-[#0F172A]">
                        {activeSprintOpening.sprintName}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {activeSprintOpening.title} ·{' '}
                        {activeSprintOpening.companyAndLocation}
                      </p>
                      <p className="mt-1.5 text-[11px] font-medium text-slate-600">
                        Telemetry active · Session{' '}
                        {formatTimer(telemetryElapsedSeconds)} ·{' '}
                        {telemetryExitCount} exits · {telemetryPasteCount}{' '}
                        pastes
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleCompleteSprintSubmission}
                        className="rounded-[6px] border border-[#0B7B71] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B7B71] transition-colors hover:bg-[#E6F4F2]"
                      >
                        Complete &amp; submit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openWorkspaceForItem(activeSprintOpening.sprintId, {
                            readOnly: false,
                          })
                        }
                        className="rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                      >
                        Resume sprint
                      </button>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        Not started
                      </span>
                      <h2 className="mt-2 text-base font-bold text-[#0F172A]">
                        No active sprint in progress
                      </h2>
                      <p className="mt-1 text-xs text-slate-600">
                        Browse open roles in your track and start a practical
                        ~30-minute sprint to verify your skills.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="rounded-[6px] bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3]"
                    >
                      Explore open roles
                    </button>
                  </div>
                </section>
              )}

              <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Assessment history
                    </h2>
                    <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                      {trackBadgeText}
                    </span>
                  </div>

                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="search"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Search assessment..."
                      className="w-full rounded-[6px] border border-slate-200/90 bg-[#F8FAFC] py-1.5 pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-500 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {selectedItem ? (
                  <div className="mt-4 rounded-lg bg-[#F8FAFC] p-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedItem(null)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#0F172A]"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>Back to history</span>
                    </button>
                    <h3 className="mt-2 font-bold text-[#0F172A]">
                      {selectedItem.title}
                    </h3>
                    <p className="mt-1 text-[11px] text-slate-600">
                      {selectedItem.summary}
                    </p>
                  </div>
                ) : filteredHistory.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-10 text-center">
                    <ClipboardCheck className="mx-auto h-6 w-6 text-slate-400" />
                    <h3 className="mt-2.5 text-xs font-bold text-[#0F172A]">
                      No assessments completed yet
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-[11px] text-slate-600">
                      Your submitted sprints, assessor review statuses, and
                      verified scores will appear here once you complete your
                      first task.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Start first assessment</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[620px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-600">
                          <th className="py-2.5 pr-4 font-semibold">
                            Assessment task
                          </th>
                          <th className="px-3 py-2.5 font-semibold">Track</th>
                          <th className="px-3 py-2.5 font-semibold">
                            Time spent
                          </th>
                          <th className="px-3 py-2.5 font-semibold">Score</th>
                          <th className="px-3 py-2.5 font-semibold">Status</th>
                          <th className="py-2.5 pl-3 text-right font-semibold">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredHistory.map((item) => (
                          <tr key={item.id} className="align-middle">
                            <td className="py-3.5 pr-4">
                              <p className="font-bold text-[#0F172A]">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-600">
                                {item.versionAndDate}
                              </p>
                            </td>
                            <td className="px-3 py-3.5 text-slate-700">
                              {item.track}
                            </td>
                            <td className="px-3 py-3.5 text-slate-700">
                              {item.timeSpent}
                            </td>
                            <td className="px-3 py-3.5">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.scoreVariant === 'verified-teal'
                                    ? 'bg-[#0B7B71] text-white'
                                    : item.scoreVariant === 'verified-blue'
                                      ? 'bg-[#1F53C4] text-white'
                                      : 'bg-[#DCECE9] text-[#0B7B71]'
                                }`}
                              >
                                {item.scoreLabel}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-slate-700">
                              {item.status}
                            </td>
                            <td className="py-3.5 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.actionLabel === 'View report') {
                                    openReport(item.reportId);
                                  } else {
                                    setSelectedItem(item);
                                  }
                                }}
                                className="rounded-[6px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50"
                              >
                                {item.actionLabel}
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

          {/* VIEW 2: JOB OPENINGS */}
          {activeNav === 'job-openings' && (
            <div className="space-y-4">
              {!inspectingJob ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                        Open roles · Apply via micro-sprint
                      </h1>
                      <p className="mt-1 max-w-2xl text-xs text-slate-600">
                        Skip the CV queue. Every employer role below includes the
                        exact 3–7 day practical sprint you solve to apply directly
                        to the hiring team.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {availableTrackFilters.map((track) => {
                        const active = selectedTrack === track;
                        return (
                          <button
                            key={track}
                            type="button"
                            onClick={() => {
                              setSelectedTrack(track);
                              setInspectingJob(null);
                            }}
                            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#0B7B71] font-semibold text-white'
                                : 'bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-50'
                            }`}
                          >
                            {track}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full sm:w-52">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search assessment..."
                        className="w-full rounded-[6px] border border-slate-200/90 bg-white py-1.5 pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-500 focus:border-[#0B7B71] focus:outline-none"
                      />
                    </div>
                  </div>

                  {filteredJobs.length === 0 ? (
                    <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-center">
                      <p className="text-xs font-bold text-[#0F172A]">
                        No open employer roles match your current filter
                        {selectedTracks.length > 0
                          ? ` in ${selectedTracks.join(', ')}`
                          : ''}
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() => handleNavClick('profile')}
                        className="mt-3 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
                      >
                        Manage tracks in Profile
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {filteredJobs.map((job) => (
                        <article
                          key={job.id}
                          className="flex flex-col justify-between rounded-xl border border-slate-200/70 bg-white p-5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                                {job.companyAndLocation}
                              </span>
                              {job.compensation && (
                                <span className="text-[11px] font-semibold text-[#1F53C4]">
                                  {job.compensation}
                                </span>
                              )}
                            </div>

                            <h2 className="mt-3 text-base font-bold text-[#0F172A]">
                              {job.title}
                            </h2>

                            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                              {job.description}
                            </p>

                            <div className="mt-4 rounded-lg bg-[#F5F7F9] px-3.5 py-2.5">
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <span className="font-medium text-slate-600">
                                  Required sprint to apply
                                </span>
                                <span
                                  className={
                                    job.sprintBadgeTone === 'teal'
                                      ? 'font-semibold text-[#0B7B71]'
                                      : 'font-semibold text-[#1F53C4]'
                                  }
                                >
                                  {job.sprintBadge}
                                </span>
                              </div>
                              <p className="mt-1 text-xs font-bold text-[#0F172A]">
                                {job.sprintName}
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between pt-1">
                            <span className="text-[10px] font-medium text-slate-600">
                              {job.applicantsCount === 0
                                ? 'Be the first to apply'
                                : `${job.applicantsCount} applicants in sprint`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setInspectingJob(job)}
                              className="rounded-[6px] bg-[#1F53C4] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3]"
                            >
                              view job details
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setInspectingJob(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#0F172A]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to job openings</span>
                  </button>

                  <div className="rounded-xl border border-slate-200/70 bg-white p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                            {inspectingJob.trackLabel}
                          </span>
                          <span className="text-[11px] font-medium text-slate-600">
                            {inspectingJob.durationLabel}
                          </span>
                        </div>

                        <h2 className="mt-2.5 text-xl font-bold text-[#0F172A]">
                          {inspectingJob.sprintName}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {inspectingJob.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => beginSprintSession(inspectingJob)}
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>Begin assessment</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="rounded-xl border border-slate-200/70 bg-white p-6 lg:col-span-7">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Role instructions
                      </h3>

                      <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
                        {inspectingJob.instructions.map((step) => (
                          <li key={step} className="flex items-start gap-2.5">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-6">
                        <h4 className="text-xs font-bold text-[#0F172A]">
                          Starter resources
                        </h4>
                        <div className="mt-2.5 space-y-2">
                          {inspectingJob.starterResources.map((res) => (
                            <div
                              key={res.file}
                              className="flex items-center justify-between rounded-[6px] border border-slate-200/80 bg-[#F8FAFC] px-3 py-2 text-xs"
                            >
                              <span className="font-mono text-[11px] font-medium text-[#0F172A]">
                                {res.file}
                              </span>
                              <span className="text-[10px] font-medium text-slate-600">
                                {res.tag}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/70 bg-white p-6 lg:col-span-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Evaluation rubric
                        </h3>
                        <span className="text-[10px] font-medium text-slate-600">
                          100% transparent
                        </span>
                      </div>

                      <div className="mt-3.5 space-y-3">
                        {inspectingJob.rubric.map((criterion) => (
                          <div
                            key={criterion.title}
                            className="rounded-lg border border-slate-200/70 bg-[#F8FAFC] p-3.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F172A]">
                              <span>{criterion.title}</span>
                              <span className="text-[#0B7B71]">
                                {criterion.weight}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                              {criterion.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: ASSESSMENTS */}
          {activeNav === 'assessments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    Assessments
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Track your active in-platform sprints, pending assessor
                    reviews, and verified feedback reports.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavClick('job-openings')}
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Browse job openings</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    ['All', 'In Progress', 'In Review', 'Verified'] as const
                  ).map((tab) => {
                    const active = assessmentFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setAssessmentFilter(tab);
                          setInspectedSubmission(null);
                        }}
                        className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-[#0B7B71] font-semibold text-white'
                            : 'bg-[#F5F7F9] text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        {tab} ({filterCounts[tab]})
                      </button>
                    );
                  })}
                </div>

                {inspectedSubmission ? (
                  <div className="mt-4 space-y-2 rounded-lg bg-[#F8FAFC] p-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setInspectedSubmission(null)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#0F172A]"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>
                        Back to assessments
                        {isSubmittedInspectedItem ? ' · Submitted' : ''}
                      </span>
                    </button>
                    <h3 className="font-bold text-[#0F172A]">
                      {inspectedSubmission.title}
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      {inspectedSubmission.submissionSummary}
                    </p>
                  </div>
                ) : visibleAssessments.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-12 text-center">
                    <ClipboardCheck className="mx-auto h-6 w-6 text-slate-400" />
                    <h2 className="mt-2.5 text-xs font-bold text-[#0F172A]">
                      {assessmentFilter === 'All'
                        ? 'No assessments yet'
                        : `No ${assessmentFilter.toLowerCase()} assessments`}
                    </h2>
                    <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-slate-600">
                      You have not started or submitted any micro-sprints yet.
                      Select an open role to begin an assessment in the
                      workspace.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Browse job openings</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {visibleAssessments.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/60 bg-[#FAFBFB] px-4 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <h2 className="text-sm font-bold text-[#0F172A]">
                            {item.title}
                          </h2>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {item.metaLine}
                            {hasStartedAssessment &&
                            activeSprintId === item.sprintId
                              ? ` · Active session: ${formatTimer(
                                  telemetryElapsedSeconds,
                                )} · ${telemetryExitCount} exits · ${telemetryPasteCount} pastes`
                              : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAssessmentAction(item)}
                          className="rounded-[6px] bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                        >
                          {item.actionLabel}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 4: FEEDBACK REPORT */}
          {activeNav === 'feedback-report' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] font-medium text-slate-600">
                  {activeReport?.breadcrumbTrail ||
                    'Openings > Sprint > Submitted > Feedback Report'}
                </p>

                {reportList.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[11px] font-medium text-slate-600">
                      Previous reports:
                    </span>
                    <div className="relative">
                      <select
                        aria-label="Previous reports"
                        value={selectedReportId}
                        onChange={(e) => openReport(e.target.value)}
                        className="appearance-none rounded-[6px] border border-slate-200/90 bg-white py-1.5 pr-7 pl-3 text-[11px] font-medium text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                      >
                        {reportList.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.dropdownLabel}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>
                )}
              </div>

              {!activeReport ? (
                <div className="rounded-xl border border-slate-200/70 bg-white p-6 sm:p-8">
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-12 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-slate-200 bg-white">
                      <span className="text-xs font-extrabold text-[#0B7B71]">
                        0/100
                      </span>
                    </div>

                    <h2 className="mt-4 text-base font-bold text-[#0F172A]">
                      No feedback report yet
                    </h2>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                      No assessment has been completed and verified yet. Once you
                      submit a sprint and receive assessor feedback, your
                      detailed rubric breakdown will appear here.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-5 inline-flex items-center gap-2 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Browse job openings</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div
                          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full p-[3px]"
                          style={{
                            background: `conic-gradient(#0B7B71 ${scoreRingAngle}deg, #E2E8F0 ${scoreRingAngle}deg 360deg)`,
                          }}
                        >
                          <div className="flex h-full w-full items-center justify-center rounded-full bg-white text-xs font-bold text-[#0B7B71]">
                            {activeReport.overallScore}/100
                          </div>
                        </div>

                        <div>
                          <span className="inline-block rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                            {activeReport.badgeText}
                          </span>
                          <h1 className="mt-1.5 text-lg font-bold text-[#0F172A]">
                            {activeReport.title}
                          </h1>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {activeReport.metaSummary}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleDownloadSummary}
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download feedback summary</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-7">
                      <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-bold text-[#0F172A]">
                            Skills assessed &amp; criterion scores
                          </h2>
                          <span className="text-[11px] font-medium text-slate-600">
                            {activeReport.criteriaCountLabel}
                          </span>
                        </div>

                        <div className="mt-4 space-y-4">
                          {activeReport.criteria.map((c) => (
                            <div key={c.label}>
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[#0F172A]">
                                  {c.label}
                                </span>
                                <span className="font-bold text-[#0B7B71]">
                                  {c.score} / {c.maxScore}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${
                                    c.barColor === 'blue'
                                      ? 'bg-[#1F53C4]'
                                      : 'bg-[#0B7B71]'
                                  }`}
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      Math.round((c.score / c.maxScore) * 100),
                                    )}%`,
                                  }}
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-slate-600">
                                {c.note}
                              </p>
                            </div>
                          ))}
                        </div>
                      </section>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                            <ThumbsUp className="h-3.5 w-3.5 text-[#0F172A]" />
                            <span>Strengths</span>
                          </div>
                          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                            {activeReport.strengths}
                          </p>
                        </section>

                        <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                            <TrendingUp className="h-3.5 w-3.5 text-[#1F53C4]" />
                            <span>Next improvements</span>
                          </div>
                          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                            {activeReport.improvements}
                          </p>
                        </section>
                      </div>
                    </div>

                    <div className="space-y-4 lg:col-span-5">
                      <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                          <ShieldCheck className="h-4 w-4 text-[#0B7B71]" />
                          <span>Platform Submission &amp; Session Record</span>
                        </div>

                        <p className="mt-3 text-[11px] font-bold text-[#0F172A]">
                          Method: {activeReport.submissionMethod}
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                          {activeReport.submissionDetail}
                        </p>

                        <ul className="mt-3.5 space-y-2 text-[11px] font-medium text-[#0B7B71]">
                          {activeReport.sessionChecks.map((check) => (
                            <li
                              key={check}
                              className="flex items-center gap-2"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7B71]" />
                              <span>{check}</span>
                            </li>
                          ))}
                        </ul>
                      </section>

                      <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                        <h2 className="text-xs font-bold text-[#0F172A]">
                          Your submitted explanation
                        </h2>
                        <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                          {activeReport.submittedExplanation}
                        </p>
                      </section>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* VIEW 5: PROFILE */}
          {activeNav === 'profile' && (
            <div className="space-y-4">
              <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0B7B71] text-sm font-bold text-white">
                    {avatarInitials}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-bold text-[#0F172A]">
                        {profileName}
                      </h2>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        New candidate
                      </span>
                    </div>

                    <div className="mt-1">
                      <span className="inline-block rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        ID: {candidateId}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[11px] text-slate-600">
                      {profileLocation}
                      {selectedTracks.length > 0
                        ? ` · ${selectedTracks.join(', ')}`
                        : ''}{' '}
                      · Open to remote EMEA &amp; global roles
                    </p>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Verified micro-sprints
                      </h3>
                      <span className="text-[11px] font-medium text-slate-600">
                        {verifiedMicroSprints.length} completed
                      </span>
                    </div>

                    {verifiedMicroSprints.length === 0 ? (
                      <div className="mt-3.5 rounded-lg border border-dashed border-slate-200 bg-[#FAFBFB] px-4 py-6 text-center">
                        <p className="text-xs font-semibold text-[#0F172A]">
                          No verified micro-sprints yet
                        </p>
                        <p className="mt-1 text-[11px] text-slate-600">
                          Complete and verify your first practical sprint to
                          earn a verified badge on your profile.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-3.5 space-y-2.5">
                        {verifiedMicroSprints.map((sprint) => (
                          <button
                            key={sprint.id}
                            type="button"
                            onClick={() => openReport(sprint.reportId)}
                            className="flex w-full items-center justify-between gap-3 rounded-lg bg-[#F5F7F9] px-4 py-3 text-left transition-colors hover:bg-[#EDF1F5]"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0F172A]">
                                {sprint.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-600">
                                {sprint.subtitle}
                              </p>
                            </div>

                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white ${
                                sprint.badgeTone === 'teal'
                                  ? 'bg-[#0B7B71]'
                                  : 'bg-[#1F53C4]'
                              }`}
                            >
                              {sprint.scoreLabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Demonstrated skills
                      </h3>
                      <span className="text-[11px] font-medium text-slate-600">
                        {demonstratedSkills.length} verified
                      </span>
                    </div>

                    {demonstratedSkills.length === 0 ? (
                      <p className="mt-2.5 text-xs text-slate-600">
                        Verified skills will appear automatically as you complete
                        micro-sprints.
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {demonstratedSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-full bg-[#DCECE9] px-3 py-1 text-xs font-medium text-[#0F172A]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Preferred sprint tracks
                      </h3>
                      <span className="text-[11px] font-medium text-slate-600">
                        {selectedTracks.length} active
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {ALL_TRACKS.map((trackOption) => {
                        const trackName = resolveTrackOptionLabel(trackOption);
                        const trackKey = resolveTrackOptionKey(trackOption);
                        const active = selectedTracks.includes(trackName);
                        return (
                          <button
                            key={trackKey}
                            type="button"
                            onClick={() => toggleProfileTrack(trackOption)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#0B7B71] font-semibold text-white'
                                : 'bg-[#F5F7F9] text-slate-700 hover:bg-slate-200/70'
                            }`}
                          >
                            {active ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Plus className="h-3 w-3" />
                            )}
                            <span>{trackName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>

                <div className="space-y-3.5 rounded-xl border border-slate-200/70 bg-white p-5 lg:col-span-5">
                  <h3 className="text-sm font-bold text-[#0F172A]">Profile</h3>

                  <div>
                    <label
                      htmlFor="candidate-display-name"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Display name
                    </label>
                    <input
                      id="candidate-display-name"
                      type="text"
                      value={profileName}
                      onChange={(e) => {
                        const nextName = e.target.value;
                        setProfileName(nextName);
                        persistProfileState(
                          nextName,
                          profileEmail,
                          profileTrack,
                          selectedTracks,
                          profileLocation,
                        );
                      }}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="candidate-email"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Email
                    </label>
                    <input
                      id="candidate-email"
                      type="email"
                      value={profileEmail}
                      onChange={(e) => {
                        const nextEmail = e.target.value;
                        setProfileEmail(nextEmail);
                        persistProfileState(
                          profileName,
                          nextEmail,
                          profileTrack,
                          selectedTracks,
                          profileLocation,
                        );
                      }}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="candidate-track"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Primary track
                    </label>
                    <input
                      id="candidate-track"
                      type="text"
                      value={profileTrack}
                      onChange={(e) => {
                        const nextTrack = e.target.value;
                        setProfileTrack(nextTrack);
                        persistProfileState(
                          profileName,
                          profileEmail,
                          nextTrack,
                          selectedTracks,
                          profileLocation,
                        );
                      }}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="candidate-location"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Location &amp; timezone
                    </label>
                    <select
                      id="candidate-location"
                      value={profileLocation}
                      onChange={(e) => {
                        const nextLocation = e.target.value;
                        setProfileLocation(nextLocation);
                        persistProfileState(
                          profileName,
                          profileEmail,
                          profileTrack,
                          selectedTracks,
                          nextLocation,
                        );
                      }}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                    >
                      {LOCATION_TIMEZONE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}