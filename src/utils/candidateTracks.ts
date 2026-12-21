import {
  Briefcase,
  ClipboardCheck,
  FileCheck2,
  FolderKanban,
  LayoutDashboard,
  UserCircle2,
  type LucideIcon,
} from 'lucide-react';

export interface TrackOption {
  id: string;
  label: string;
  defaultSprintId: string;
}

export const ALL_TRACKS: TrackOption[] = [
  { id: 'Backend Engineering', label: 'Backend Engineering', defaultSprintId: 'sprint-1' },
  { id: 'Data Analysis', label: 'Data Analysis', defaultSprintId: 'sprint-2' },
  { id: 'Product Management', label: 'Product Management', defaultSprintId: 'sprint-3' },
  { id: 'Cybersecurity', label: 'Cybersecurity', defaultSprintId: 'sprint-4' },
  { id: 'Frontend Engineering', label: 'Frontend Engineering', defaultSprintId: 'sprint-5' },
  { id: 'DevOps & Cloud', label: 'DevOps & Cloud', defaultSprintId: 'sprint-6' },
  { id: 'UI/UX Design', label: 'UI/UX Design', defaultSprintId: 'sprint-7' },
  { id: 'Virtual Assistance', label: 'Virtual Assistance', defaultSprintId: 'sprint-8' },
  { id: 'HR & People Ops', label: 'HR & People Ops', defaultSprintId: 'sprint-9' },
  { id: 'QA & Testing', label: 'QA & Testing', defaultSprintId: 'sprint-10' },
  { id: 'Operations', label: 'Operations', defaultSprintId: 'sprint-11' },
];

export type NavSection =
  | 'dashboard'
  | 'job-openings'
  | 'assessments'
  | 'workspace'
  | 'feedback-report'
  | 'profile';

export interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'job-openings', label: 'Job openings', icon: Briefcase },
  { id: 'assessments', label: 'Assessments', icon: ClipboardCheck },
  { id: 'workspace', label: 'Workspace', icon: FolderKanban },
  { id: 'feedback-report', label: 'Feedback report', icon: FileCheck2 },
  { id: 'profile', label: 'Profile', icon: UserCircle2 },
];

export type AssessmentFilter = 'All' | 'In Progress' | 'In Review' | 'Verified';
export type TrackFilter = string;

export const TRACK_FILTERS: TrackFilter[] = [
  'All roles',
  'Backend Engineering',
  'Data Analysis',
  'Product Management',
  'Cybersecurity',
  'Frontend Engineering',
  'DevOps & Cloud',
  'UI/UX Design',
  'Virtual Assistance',
  'HR & People Ops',
  'QA & Testing',
  'Operations',
];

export const LOCATION_TIMEZONE_OPTIONS = [
  'Lagos, Nigeria (WAT · UTC+1)',
  'London, UK (GMT/BST · UTC+0/+1)',
  'Berlin, Germany (CET/CEST · UTC+1/+2)',
  'Nairobi, Kenya (EAT · UTC+3)',
  'New York, USA (EST/EDT · UTC-5/-4)',
  'Remote · Global (UTC)',
] as const;

export const EMPLOYER_JOBS_UPDATED_EVENT = 'vettedsprint:employer-jobs-updated';
export const SUBMISSIONS_UPDATED_EVENT = 'vettedsprint:submissions-updated';

const TRACK_STORAGE_KEY = 'vettedsprint_candidate_tracks';
const SUBMISSIONS_STORAGE_KEY = 'vettedsprint_sprint_submissions';
const SUBMITTED_SPRINTS_KEY = 'vettedsprint_submitted_sprints';
const AUTH_STORAGE_KEY = 'vettedsprint_auth';
const EMPLOYER_JOB_STORAGE_KEYS = [
  'vettedsprint_employer_jobs_by_id',
  'vettedsprint_published_roles',
  'vettedsprint_employer_jobs',
  'vettedsprint_published_jobs',
  'employer_jobs',
] as const;

export interface CandidateNavState {
  section?: NavSection;
  activeTab?: NavSection;
  workspaceBlockedNotice?: string;
}

export interface StoredAuthRecord {
  id?: string;
  candidateId?: string;
  memberId?: string;
  name?: string;
  email?: string;
  track?: string;
  tracks?: string[];
  location?: string;
  demonstratedSkills?: string[];
}

export interface RubricCriterion {
  title: string;
  weight: string;
  description: string;
}

export interface StarterResource {
  file: string;
  tag: string;
}

export interface JobOpeningItem {
  id: string;
  sprintId: string;
  title: string;
  sprintName: string;
  companyAndLocation: string;
  compensation?: string;
  track: string;
  trackLabel: string;
  durationLabel: string;
  description: string;
  sprintBadge: string;
  sprintBadgeTone: 'teal' | 'blue';
  applicantsCount: number;
  instructions: string[];
  starterResources: StarterResource[];
  rubric: RubricCriterion[];
}

export interface CriterionScore {
  label: string;
  weight?: string;
  score: number;
  maxScore: number;
  note: string;
  barColor?: 'teal' | 'blue';
}

export interface PublishedReportData {
  reportId?: string;
  overallScore: number;
  badgeText?: string;
  reviewerNote?: string;
  strengths?: string;
  improvements?: string;
  criteria?: CriterionScore[];
}

export interface SprintSubmissionRecord {
  submissionId: string;
  sprintId: string;
  reportId: string;
  roleTitle: string;
  trackLabel: string;
  submittedAt: string;
  elapsedSeconds: number;
  completedDeliverables: number;
  totalDeliverables: number;
  files: unknown[];
  notes?: string;
  approachExplanation?: string;
  reportStatus?: string;
  reportPublished?: boolean;
  publishedReport?: PublishedReportData;
  sprintFingerprint?: string;
}

export interface FeedbackReportRecord {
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

export interface AssessmentHistoryItem {
  id: string;
  reportId: string;
  title: string;
  versionAndDate: string;
  track: string;
  timeSpent: string;
  scoreLabel: string;
  scoreVariant: 'verified-teal' | 'verified-blue' | 'pending';
  status: 'Verified' | 'In Review' | 'Interview' | 'Shortlisted';
  actionLabel: 'View feedback' | 'View report';
  summary: string;
}

export interface AssessmentRowItem {
  id: string;
  sprintId: string;
  reportId: string;
  status: 'In Progress' | 'In Review' | 'Verified';
  statusPillTone: 'mint' | 'blue' | 'slate';
  categoryAndCompany: string;
  scoreBadge?: string;
  scoreBadgeTone?: 'teal' | 'blue';
  title: string;
  metaLine: string;
  actionLabel: 'Resume sprint' | 'View feedback';
  actionTone: 'mint' | 'teal';
  submissionSummary: string;
  submittedAt?: string;
  durationLabel?: string;
  deliverablesNote?: string;
}

export interface VerifiedSprintItem {
  id: string;
  reportId: string;
  title: string;
  subtitle: string;
  scoreLabel: string;
  badgeTone: 'teal' | 'blue';
}

export const JOB_OPENINGS: JobOpeningItem[] = [];

export function resolveTrackOptionKey(option: TrackOption | string): string {
  return typeof option === 'string' ? option : option.id;
}

export function resolveTrackOptionLabel(option: TrackOption | string): string {
  return typeof option === 'string' ? option : option.label;
}

export function normalizeTrackFilter(track: string): string {
  return track.trim().toLowerCase();
}

export function getCandidateTracks(fallbackTrack = 'UI/UX Design'): string[] {
  try {
    const raw = localStorage.getItem(TRACK_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter(
          (item): item is string =>
            typeof item === 'string' && item.trim().length > 0,
        );
        if (cleaned.length > 0) {
          return cleaned;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return fallbackTrack ? [fallbackTrack] : ['UI/UX Design'];
}

export function saveCandidateTracks(tracks: string[]): string[] {
  const unique = Array.from(
    new Set(tracks.map((t) => t.trim()).filter(Boolean)),
  );
  const safeTracks = unique.length > 0 ? unique : ['UI/UX Design'];
  try {
    localStorage.setItem(TRACK_STORAGE_KEY, JSON.stringify(safeTracks));
  } catch {
    // ignore storage errors
  }
  return safeTracks;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationMinutes(totalSeconds: number): string {
  const mins = Math.max(1, Math.round(Math.max(0, totalSeconds) / 60));
  return `${mins} min`;
}

export function resolveNavFromLocation(
  pathname: string,
  reportId: string | undefined,
  locationState: CandidateNavState | null,
): NavSection {
  if (reportId || pathname.includes('/candidate/reports')) {
    return 'feedback-report';
  }
  if (pathname.includes('/candidate/openings')) {
    return 'job-openings';
  }
  if (pathname.includes('/candidate/assessments')) {
    return 'assessments';
  }
  if (pathname.includes('/candidate/profile')) {
    return 'profile';
  }
  if (pathname.includes('/candidate/workspace')) {
    return 'workspace';
  }
  return locationState?.section ?? locationState?.activeTab ?? 'dashboard';
}

export function readStoredAuth(): StoredAuthRecord | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as StoredAuthRecord)
      : null;
  } catch {
    return null;
  }
}

function normalizeEmployerKeyText(value?: string): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isJobClosedOrLocked(raw: Record<string, unknown>): boolean {
  const status =
    typeof raw.status === 'string' ? normalizeEmployerKeyText(raw.status) : '';
  const badge =
    typeof raw.sprintBadge === 'string'
      ? normalizeEmployerKeyText(raw.sprintBadge)
      : '';
  const stateLabel =
    typeof raw.state === 'string' ? normalizeEmployerKeyText(raw.state) : '';

  if (
    raw.published === false ||
    raw.isClosed === true ||
    raw.closed === true ||
    raw.locked === true ||
    raw.isLocked === true
  ) {
    return true;
  }

  return [status, badge, stateLabel].some(
    (val) =>
      val.includes('closed') ||
      val.includes('locked') ||
      val.includes('draft') ||
      val.includes('archived') ||
      val.includes('inactive'),
  );
}

function canonicalizeEmployerName(job: JobOpeningItem): string {
  const raw = (job.companyAndLocation ?? '').split('·')[0] ?? '';
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalizeRoleTitle(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = cleaned
    .split(' ')
    .filter(Boolean)
    .sort();
  return tokens.join(' ');
}

function buildCanonicalJobKey(job: JobOpeningItem): string {
  const employer = canonicalizeEmployerName(job);
  const role = canonicalizeRoleTitle(job.title || job.sprintName);
  return `${employer}::${role}`;
}

function scoreEmployerJobRichness(job: JobOpeningItem): number {
  return (
    (job.description?.trim() ? 3 : 0) +
    (job.compensation?.trim() ? 2 : 0) +
    (job.instructions?.length ?? 0) +
    (job.starterResources?.length ?? 0) +
    (job.rubric?.length ?? 0) +
    (job.applicantsCount ?? 0)
  );
}

function hasJobTitleOrSprint(raw: Record<string, unknown>): boolean {
  const candidates = [raw.title, raw.roleTitle, raw.sprintName];
  return candidates.some(
    (value) => typeof value === 'string' && value.trim().length > 0,
  );
}

function normalizeEmployerJob(
  raw: Record<string, unknown>,
  index: number,
): JobOpeningItem | null {
  if (!hasJobTitleOrSprint(raw)) return null;

  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim()
      : typeof raw.roleTitle === 'string' && raw.roleTitle.trim()
        ? raw.roleTitle.trim()
        : '';
  const sprintName =
    typeof raw.sprintName === 'string' && raw.sprintName.trim()
      ? raw.sprintName.trim()
      : title;
  if (!title && !sprintName) return null;

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `employer-job-${index}`;
  const sprintId =
    typeof raw.sprintId === 'string' && raw.sprintId.trim()
      ? raw.sprintId.trim()
      : id;
  const track =
    typeof raw.track === 'string' && raw.track.trim()
      ? raw.track.trim()
      : typeof raw.trackLabel === 'string' && raw.trackLabel.trim()
        ? raw.trackLabel.trim()
        : 'General';
  const trackLabel =
    typeof raw.trackLabel === 'string' && raw.trackLabel.trim()
      ? raw.trackLabel.trim()
      : track;

  const companyName =
    typeof raw.company === 'string' && raw.company.trim()
      ? raw.company.trim()
      : '';
  const locationName =
    typeof raw.location === 'string' && raw.location.trim()
      ? raw.location.trim()
      : '';
  const companyAndLocation =
    typeof raw.companyAndLocation === 'string' && raw.companyAndLocation.trim()
      ? raw.companyAndLocation.trim()
      : [companyName, locationName].filter(Boolean).join(' · ') ||
        'Employer opening · Remote';

  return {
    id,
    sprintId,
    title: title || sprintName,
    sprintName,
    companyAndLocation,
    compensation:
      typeof raw.compensation === 'string' ? raw.compensation : undefined,
    track,
    trackLabel,
    durationLabel:
      typeof raw.durationLabel === 'string' && raw.durationLabel.trim()
        ? raw.durationLabel.trim()
        : '~30 min sprint',
    description: typeof raw.description === 'string' ? raw.description : '',
    sprintBadge:
      typeof raw.sprintBadge === 'string' && raw.sprintBadge.trim()
        ? raw.sprintBadge.trim()
        : 'Required',
    sprintBadgeTone: raw.sprintBadgeTone === 'blue' ? 'blue' : 'teal',
    applicantsCount:
      typeof raw.applicantsCount === 'number' ? raw.applicantsCount : 0,
    instructions: Array.isArray(raw.instructions)
      ? raw.instructions.filter((s): s is string => typeof s === 'string')
      : [],
    starterResources: Array.isArray(raw.starterResources)
      ? (raw.starterResources as StarterResource[])
      : [],
    rubric: Array.isArray(raw.rubric) ? (raw.rubric as RubricCriterion[]) : [],
  };
}

export function extractEmployerRecords(
  parsed: unknown,
): Record<string, unknown>[] {
  if (!parsed) return [];

  if (Array.isArray(parsed)) {
    return parsed.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object' && hasJobTitleOrSprint(item as Record<string, unknown>)),
    );
  }

  if (typeof parsed !== 'object') return [];
  const obj = parsed as Record<string, unknown>;

  const wrapped = obj.jobs ?? obj.openings ?? obj.items ?? obj.roles;
  if (Array.isArray(wrapped)) {
    return wrapped.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object' && hasJobTitleOrSprint(item as Record<string, unknown>)),
    );
  }

  const records: Record<string, unknown>[] = [];
  for (const [key, value] of Object.entries(obj)) {
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry && typeof entry === 'object') {
          const record = {
            employerId: key,
            ...(entry as Record<string, unknown>),
          };
          if (hasJobTitleOrSprint(record)) records.push(record);
        }
      }
    } else if (value && typeof value === 'object') {
      const entry = value as Record<string, unknown>;
      const record = {
        id: typeof entry.id === 'string' && entry.id.trim() ? entry.id : key,
        ...entry,
      };
      if (hasJobTitleOrSprint(record)) records.push(record);
    }
  }
  return records;
}

export function mergeEmployerJobOpenings(
  baseJobs: JobOpeningItem[],
): JobOpeningItem[] {
  const byCanonicalKey = new Map<string, JobOpeningItem>();

  const upsertJob = (candidate: JobOpeningItem) => {
    const key = buildCanonicalJobKey(candidate);
    if (!key || key === '::') return;

    const existing = byCanonicalKey.get(key);
    if (!existing) {
      byCanonicalKey.set(key, candidate);
      return;
    }

    const existingScore = scoreEmployerJobRichness(existing);
    const nextScore = scoreEmployerJobRichness(candidate);
    const preferred = nextScore >= existingScore ? candidate : existing;
    const fallback = nextScore >= existingScore ? existing : candidate;

    byCanonicalKey.set(key, {
      ...fallback,
      ...preferred,
      companyAndLocation: preferred.companyAndLocation.includes('·')
        ? preferred.companyAndLocation
        : fallback.companyAndLocation || preferred.companyAndLocation,
      description: preferred.description || fallback.description,
      compensation: preferred.compensation || fallback.compensation,
      instructions:
        preferred.instructions?.length > 0
          ? preferred.instructions
          : fallback.instructions,
      starterResources:
        preferred.starterResources?.length > 0
          ? preferred.starterResources
          : fallback.starterResources,
      rubric: preferred.rubric?.length > 0 ? preferred.rubric : fallback.rubric,
    });
  };

  for (const job of baseJobs) {
    if (isJobClosedOrLocked(job as unknown as Record<string, unknown>)) {
      continue;
    }
    upsertJob(job);
  }

  for (const key of EMPLOYER_JOB_STORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;

      const parsed: unknown = JSON.parse(raw);
      const records = extractEmployerRecords(parsed);

      records.forEach((record, index) => {
        if (isJobClosedOrLocked(record)) return;

        const normalized = normalizeEmployerJob(record, index);
        if (!normalized) return;

        if (
          isJobClosedOrLocked(normalized as unknown as Record<string, unknown>)
        ) {
          return;
        }

        upsertJob(normalized);
      });
    } catch {
      // ignore malformed JSON or storage errors
    }
  }

  return Array.from(byCanonicalKey.values());
}

export function prepareCandidateSprintLaunch(job: {
  id: string;
  sprintId?: string;
}): string {
  const matched = ALL_TRACKS.find(
    (t) => t.defaultSprintId === job.sprintId || t.id === job.id,
  );
  return job.sprintId || matched?.defaultSprintId || job.id;
}

export function getSubmittedSprintIds(): string[] {
  try {
    const raw = sessionStorage.getItem(SUBMITTED_SPRINTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function readAllSprintSubmissions(): SprintSubmissionRecord[] {
  try {
    const raw =
      localStorage.getItem(SUBMISSIONS_STORAGE_KEY) ??
      sessionStorage.getItem(SUBMISSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SprintSubmissionRecord =>
        Boolean(item && typeof item === 'object' && 'submissionId' in item),
    );
  } catch {
    return [];
  }
}

export function saveSprintSubmission(record: SprintSubmissionRecord): void {
  const existing = readAllSprintSubmissions().filter(
    (item) => item.submissionId !== record.submissionId,
  );
  const next = [record, ...existing];
  try {
    localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(SUBMISSIONS_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function isSubmissionReportPublished(
  record: SprintSubmissionRecord,
): boolean {
  return Boolean(
    record.reportPublished ||
      record.reportStatus === 'published' ||
      typeof record.publishedReport?.overallScore === 'number',
  );
}