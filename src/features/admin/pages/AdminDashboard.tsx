import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Briefcase,
  FileText,
  Users,
  BookOpen,
  ClipboardList,
  Inbox,
  CheckCircle2,
  UserCog,
  Activity,
  LogOut,
  Search,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Check,
  Menu,
  X,
} from 'lucide-react';
import { useAuthSession } from '../../../app/providers';
import { BrandLogo } from '../../../components/BrandLogo';
import {
  fetchAdminOverview,
  fetchAdminJobOpenings,
  type AdminQueueSummary,
  type AdminJobRecord,
} from '../../../services/adminApi';
import { getAccessToken } from '../../../services/authApi';
import {
  fetchReviewHelperSuggestions,
  type NormalizedCriterionSuggestion,
  type ScoreLevel,
} from '../../../services/reviewAssistApi';
import { SecondReviewReleaseWorkflow } from '../components/SecondReviewReleaseWorkflow';
import {
  computeWeightedScore100,
  type SubmissionReleaseRecord,
} from '../../../types/secondReviewRelease';

type AdminNavKey =
  | 'overview'
  | 'job-openings'
  | 'job-detail'
  | 'applications'
  | 'employer-requests'
  | 'assessment-library'
  | 'rubrics'
  | 'submissions'
  | 'results-and-release'
  | 'roles'
  | 'audit-log';

type JobOpeningStatus = 'Active' | 'Draft' | 'Closed';

interface JobOpening {
  id: string;
  title: string;
  employer: string;
  location: string;
  type: string;
  salary: string;
  status: JobOpeningStatus;
  applicants: number;
  startedCount: number;
  submittedCount: number;
  summary: string;
  requirements: string[];
  assessmentTitle: string;
  assessmentDuration: string;
  assessmentPassMark: string;
}

interface NormalizedOverviewMetrics {
  activeJobOpenings: number;
  linkedToSprints: number;
  pendingReviews: number;
  submittedToday: number;
  draftOpenings: number;
  resultsReleased: number;
  progress: {
    applications: number;
    assessmentsStarted: number;
    submitted: number;
    scoredAndApproved: number;
  };
}

type ApplicationStage = 'Submitted' | 'In Progress' | 'Eligible' | 'Scored';

interface ApplicationTimelineEvent {
  label: string;
  timestamp: string;
}

interface AdminApplication {
  id: string;
  candidateId: string;
  openingId: string;
  openingTitle: string;
  appliedDate: string;
  stage: ApplicationStage;
  assessmentVersion: string;
  eligibility: 'Confirmed' | 'Pending';
  consentId: string;
  submissionId?: string;
  timeline: ApplicationTimelineEvent[];
}

type ResourceReviewStatus = 'Pending review' | 'Changes requested' | 'Approved';

interface EmployerResourceItem {
  id: string;
  fileName: string;
  resourceType: string;
  sizeLabel: string;
  uploadedAt: string;
  openingId: string;
  openingTitle: string;
  employer: string;
  linkedTaskVersion: string;
  reviewStatus: ResourceReviewStatus;
  employerNote: string;
  reviewNote?: string;
}

type AssessmentStatus = 'Draft' | 'Published' | 'Archived';

interface AssessmentItem {
  id: string;
  taskId: string;
  versionId: string;
  title: string;
  versionLabel: string;
  openingId: string;
  openingTitle: string;
  activeLabel: string;
  status: AssessmentStatus;
  timeLimitMinutes: number;
  passMark: number;
  instructions: string;
  approvedResourcesCount: number;
  rubricWeightTotal: number;
  publicationNotes: string;
  visibilityLabel: string;
  timingLabel: string;
}

type RubricStatus = 'Published' | 'Draft';

interface RubricCriterionConfig {
  id: string;
  name: string;
  weight: number;
  guidance: string;
}

interface RubricDefinition {
  id: string;
  title: string;
  versionLabel: string;
  openingId: string;
  openingTitle: string;
  employer: string;
  status: RubricStatus;
  criteria: RubricCriterionConfig[];
}

type SubmissionReviewStatus =
  | 'Pending review'
  | 'In review'
  | 'Scored'
  | 'Released';

export interface IndividualCriterionScoreRecord {
  submission_id: string;
  candidate_id: string;
  criterion_id: string;
  criterion_name: string;
  score: ScoreLevel;
  weight: number;
  notes: string;
  reviewed_at: string;
}

type ConfidenceLevel = 'high' | 'medium' | 'low';

interface CriterionScoreRow {
  id: string;
  criterionName: string;
  weight: number;
  guidance: string;
  level: ScoreLevel;
  notes: string;
  aiSuggestion: {
    suggestedLevel: ScoreLevel;
    checklist: string[];
    reason: string;
    confidence: ConfidenceLevel;
  };
}

interface SubmissionArtifact {
  label: string;
  meta: string;
}

interface SubmissionItem {
  id: string;
  candidateId: string;
  candidateName: string;
  openingTitle: string;
  versionLabel: string;
  status: SubmissionReviewStatus;
  artifacts: SubmissionArtifact[];
  criteriaScores: CriterionScoreRow[];
}

type AccountRole = 'Administrator' | 'Assessor' | 'Employer' | 'Candidate';
type AccountStatus = 'Active' | 'Invited' | 'Suspended';

interface ManagedAccount {
  id: string;
  accountCode: string;
  displayLabel: string;
  email: string;
  role: AccountRole;
  lastActive: string;
  status: AccountStatus;
  organization: string;
  mfaEnabled: boolean;
  recoveryEmail: string;
  permissions: {
    manageOpenings: boolean;
    scoreSubmissions: boolean;
    releaseResults: boolean;
    manageUsersAndRoles: boolean;
  };
}

interface AuditLogEntry {
  id: string;
  event: string;
  actor: string;
  target: string;
  timeUtc: string;
  category: 'Assessment' | 'Release' | 'Access' | 'Consent';
  details: string;
  originNavKey?: AdminNavKey;
}

interface ActivityFeedItem {
  id: string;
  event: string;
  target: string;
  actor: string;
  time: string;
  status: string;
}

type TimeFilterOption = 'All time' | 'Today' | 'Last 7 days' | 'Last 30 days';

const API_BASE_URL = (
  (import.meta.env?.VITE_API_BASE_URL as string | undefined) ?? ''
).replace(/\/+$/, '');

const DEV_FALLBACK_TOKEN =
  (import.meta.env?.VITE_DEV_ADMIN_TOKEN as string | undefined) ?? '';

export function clearAdminAuthStorage(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('admin_token');
  window.localStorage.removeItem('access_token');
  window.localStorage.removeItem('refresh_token');
  window.localStorage.removeItem('token');
  window.localStorage.removeItem('vettedsprint_auth');
}

function getAuthToken(): string {
  const sessionToken = getAccessToken();
  if (sessionToken && sessionToken.trim()) {
    return sessionToken.trim();
  }
  return DEV_FALLBACK_TOKEN.trim();
}

export async function handleUnauthorizedAdminResponse(
  res: Response,
  navigate?: (path: string, options?: { replace?: boolean }) => void,
  onLogout?: () => void,
): Promise<boolean> {
  if (res.status !== 401) return false;
  clearAdminAuthStorage();
  onLogout?.();
  if (navigate) {
    navigate('/admin/login', { replace: true });
  } else if (typeof window !== 'undefined') {
    window.location.assign('/admin/login');
  }
  return true;
}

export async function adminRequest(
  path: string,
  init: RequestInit = {},
  navigate?: (path: string, options?: { replace?: boolean }) => void,
  onLogout?: () => void,
): Promise<Response> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
  const headers = new Headers(init.headers ?? {});

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });

  await handleUnauthorizedAdminResponse(response, navigate, onLogout);
  return response;
}

function normalizeConfidence(
  value: unknown,
  fallback: ConfidenceLevel,
): ConfidenceLevel {
  if (value === 'high' || value === 'medium' || value === 'low') {
    return value;
  }
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'high' || lower === 'medium' || lower === 'low') {
      return lower;
    }
  }
  return fallback;
}

function normalizeJobOpening(record: AdminJobRecord): JobOpening {
  const raw = record as AdminJobRecord & {
    employer?: string;
    location?: string;
    type?: string;
    salary?: string;
    status?: JobOpeningStatus;
    applicants?: number;
    startedCount?: number;
    submittedCount?: number;
    summary?: string;
    requirements?: string[];
    assessmentTitle?: string;
    assessmentDuration?: string;
    assessmentPassMark?: string;
  };

  const mappedStatus: JobOpeningStatus =
    raw.status ??
    (record.moderation_status === 'approved'
      ? 'Active'
      : record.moderation_status === 'rejected'
        ? 'Closed'
        : 'Draft');

  return {
    id: record.id,
    title: record.title,
    employer: raw.employer || record.company_name || 'Partner Employer',
    location: raw.location || 'Remote',
    type: raw.type || 'Full-time',
    salary: raw.salary || 'Not specified',
    status: mappedStatus,
    applicants: raw.applicants ?? 0,
    startedCount: raw.startedCount ?? 0,
    submittedCount: raw.submittedCount ?? 0,
    summary:
      raw.summary ||
      (record.sprint_attached
        ? 'Practical assessment sprint attached to this opening.'
        : 'Awaiting practical assessment sprint attachment.'),
    requirements: raw.requirements ?? [],
    assessmentTitle:
      raw.assessmentTitle ||
      (record.sprint_attached ? 'Attached Sprint Task' : 'Pending Sprint'),
    assessmentDuration: raw.assessmentDuration || 'TBD',
    assessmentPassMark: raw.assessmentPassMark || '70%',
  };
}

function normalizeOverviewMetrics(
  summary: AdminQueueSummary,
  openingsList: JobOpening[],
): NormalizedOverviewMetrics {
  const raw = summary as AdminQueueSummary & Partial<NormalizedOverviewMetrics>;
  const activeFromList = openingsList.filter((j) => j.status === 'Active').length;
  const draftFromList = openingsList.filter((j) => j.status === 'Draft').length;

  return {
    activeJobOpenings: raw.activeJobOpenings ?? activeFromList,
    linkedToSprints: raw.linkedToSprints ?? summary.pending_sprints ?? 0,
    pendingReviews: raw.pendingReviews ?? summary.pending_submissions ?? 0,
    submittedToday: raw.submittedToday ?? 0,
    draftOpenings: raw.draftOpenings ?? (summary.pending_jobs || draftFromList),
    resultsReleased: raw.resultsReleased ?? 0,
    progress: {
      applications: raw.progress?.applications ?? 0,
      assessmentsStarted: raw.progress?.assessmentsStarted ?? 0,
      submitted: raw.progress?.submitted ?? summary.pending_submissions ?? 0,
      scoredAndApproved: raw.progress?.scoredAndApproved ?? 0,
    },
  };
}

const SCORE_LABELS: Record<ScoreLevel, string> = {
  1: '1 · Insufficient',
  2: '2 · Developing',
  3: '3 · Proficient',
  4: '4 · Exemplary',
};

const SUBMISSION_FILTER_PILLS: Array<'All' | SubmissionReviewStatus> = [
  'All',
  'Pending review',
  'In review',
  'Scored',
  'Released',
];

const NAV_GROUPS = [
  {
    label: 'WORKSPACE',
    items: [
      { key: 'overview' as AdminNavKey, label: 'Overview', icon: LayoutGrid },
      { key: 'job-openings' as AdminNavKey, label: 'Job Openings', icon: Briefcase },
      { key: 'applications' as AdminNavKey, label: 'Applications', icon: FileText },
      { key: 'employer-requests' as AdminNavKey, label: 'Employer Requests', icon: Users },
    ],
  },
  {
    label: 'ASSESSMENT',
    items: [
      { key: 'assessment-library' as AdminNavKey, label: 'Assessment Library', icon: BookOpen },
      { key: 'rubrics' as AdminNavKey, label: 'Rubrics', icon: ClipboardList },
      { key: 'submissions' as AdminNavKey, label: 'Submissions', icon: Inbox },
      { key: 'results-and-release' as AdminNavKey, label: 'Results and Release', icon: CheckCircle2 },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { key: 'roles' as AdminNavKey, label: 'Users and roles', icon: UserCog },
      { key: 'audit-log' as AdminNavKey, label: 'Activity log', icon: Activity },
    ],
  },
];

function getSubmissionWeightedScore(sub: SubmissionItem): number {
  return computeWeightedScore100(
    sub.criteriaScores.map((row) => ({
      id: row.id,
      label: row.criterionName,
      score: row.level,
      weight: row.weight,
    })),
  );
}

function getOriginNavKey(entry: AuditLogEntry): AdminNavKey {
  if (entry.originNavKey) return entry.originNavKey;
  const evt = entry.event.toLowerCase();
  if (evt.includes('resource')) return 'employer-requests';
  if (evt.includes('rubric')) return 'rubrics';
  if (evt.includes('assessment')) return 'assessment-library';
  if (evt.includes('submission') || evt.includes('score')) return 'submissions';
  if (evt.includes('release')) return 'results-and-release';
  if (evt.includes('role') || evt.includes('permission') || evt.includes('account')) return 'roles';
  if (evt.includes('application') || evt.includes('consent')) return 'applications';
  if (evt.includes('opening') || evt.includes('job')) return 'job-openings';
  switch (entry.category) {
    case 'Assessment':
      return 'assessment-library';
    case 'Release':
      return 'results-and-release';
    case 'Access':
      return 'roles';
    case 'Consent':
      return 'applications';
    default:
      return 'overview';
  }
}

function matchesTimeFilter(timeUtc: string, filter: TimeFilterOption): boolean {
  if (filter === 'All time') return true;
  const parsed = Date.parse(timeUtc);
  if (Number.isNaN(parsed)) {
    const lower = timeUtc.toLowerCase();
    return filter === 'Today'
      ? lower.includes('just now') || lower.includes('min') || lower.includes('today') || lower.includes('utc')
      : true;
  }
  const diffMs = Date.now() - parsed;
  const dayMs = 24 * 60 * 60 * 1000;
  if (filter === 'Today') return diffMs <= dayMs;
  if (filter === 'Last 7 days') return diffMs <= 7 * dayMs;
  if (filter === 'Last 30 days') return diffMs <= 30 * dayMs;
  return true;
}

function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-10 text-center">
      <p className="text-xs font-bold text-[#0F172A] sm:text-sm">{title}</p>
      <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-500 sm:text-xs">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center justify-center rounded-lg bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: JobOpeningStatus }) {
  const styles =
    status === 'Active'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'Draft'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${styles}`}>
      {status}
    </span>
  );
}

function ResourceStatusBadge({ status }: { status: ResourceReviewStatus }) {
  const styles =
    status === 'Approved'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'Changes requested'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-amber-50/70 text-amber-800 border-amber-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${styles}`}>
      {status}
    </span>
  );
}

function AssessmentStatusBadge({ status }: { status: AssessmentStatus }) {
  const styles =
    status === 'Published'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'Draft'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${styles}`}>
      {status}
    </span>
  );
}

function AccountStatusBadge({ status }: { status: AccountStatus }) {
  const styles =
    status === 'Active'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'Invited'
        ? 'bg-[#EEF4FF] text-[#1F53C4] border-blue-200'
        : 'bg-amber-50 text-amber-800 border-amber-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${styles}`}>
      {status}
    </span>
  );
}

function submissionStatusBadge(status: SubmissionReviewStatus) {
  if (status === 'Released') {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
        Released
      </span>
    );
  }
  if (status === 'Scored') {
    return (
      <span className="inline-flex items-center rounded-full border border-blue-200 bg-[#EEF4FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#1F53C4]">
        Scored
      </span>
    );
  }
  if (status === 'In review') {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
        In review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
      Pending review
    </span>
  );
}

function UsersAndRolesView({
  accounts,
  onUpdateAccounts,
  onLogActivity,
}: {
  accounts: ManagedAccount[];
  onUpdateAccounts: (next: ManagedAccount[]) => void;
  onLogActivity?: (event: string, target: string, details: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All roles' | AccountRole>('All roles');
  const [statusFilter, setStatusFilter] = useState<'All statuses' | AccountStatus>('All statuses');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [draftAccount, setDraftAccount] = useState<ManagedAccount | null>(null);
  const [banner, setBanner] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      const matchesSearch =
        !q ||
        acc.accountCode.toLowerCase().includes(q) ||
        acc.displayLabel.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        acc.role.toLowerCase().includes(q);
      const matchesRole = roleFilter === 'All roles' || acc.role === roleFilter;
      const matchesStatus = statusFilter === 'All statuses' || acc.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [accounts, search, roleFilter, statusFilter]);

  function openPermissionsView(acc: ManagedAccount) {
    setSelectedAccountId(acc.id);
    setDraftAccount({ ...acc, permissions: { ...acc.permissions } });
    setBanner('');
  }

  function handleSavePermissions() {
    if (!draftAccount) return;
    onUpdateAccounts(accounts.map((a) => (a.id === draftAccount.id ? { ...draftAccount } : a)));
    setBanner(`Saved role and permissions for ${draftAccount.accountCode} (${draftAccount.role}).`);
    onLogActivity?.(
      'Role permissions updated',
      draftAccount.displayLabel,
      `Updated role to ${draftAccount.role} and status to ${draftAccount.status}.`,
    );
  }

  if (selectedAccountId && draftAccount) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-[#1F53C4] uppercase">SYSTEM</p>
            <button
              type="button"
              onClick={() => {
                setSelectedAccountId(null);
                setDraftAccount(null);
                setBanner('');
              }}
              className="mt-0.5 mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Users and roles / {draftAccount.accountCode}
            </button>
            <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">Users and Permissions</h1>
            <p className="mt-1 text-xs text-slate-500">
              {draftAccount.displayLabel} · {draftAccount.role} · Last active {draftAccount.lastActive}
            </p>
          </div>
          <AccountStatusBadge status={draftAccount.status} />
        </div>

        {banner && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {banner}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
              <h2 className="mb-3.5 text-sm font-bold text-[#0F172A]">Account details</h2>
              <dl className="space-y-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Account ID</dt>
                  <dd className="font-semibold text-[#0F172A]">{draftAccount.accountCode}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Email / Handle</dt>
                  <dd className="truncate font-semibold text-[#0F172A]">{draftAccount.email}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Last active</dt>
                  <dd className="font-semibold text-[#0F172A]">{draftAccount.lastActive}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
              <h2 className="mb-3.5 text-sm font-bold text-[#0F172A]">Access and assignment</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">Assigned role</label>
                  <select
                    value={draftAccount.role}
                    onChange={(e) => setDraftAccount({ ...draftAccount, role: e.target.value as AccountRole })}
                    className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
                  >
                    <option value="Administrator">Administrator</option>
                    <option value="Assessor">Assessor</option>
                    <option value="Employer">Employer</option>
                    <option value="Candidate">Candidate</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">Account status</label>
                  <select
                    value={draftAccount.status}
                    onChange={(e) => setDraftAccount({ ...draftAccount, status: e.target.value as AccountStatus })}
                    className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
                  >
                    <option value="Active">Active</option>
                    <option value="Invited">Invited</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 text-xs text-slate-700">
                {(
                  [
                    ['manageOpenings', 'Manage job openings and linked tasks'],
                    ['scoreSubmissions', 'Evaluate and score candidate submissions'],
                    ['releaseResults', 'Approve and release dual-reviewed results'],
                    ['manageUsersAndRoles', 'Administer user roles and permissions'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={draftAccount.permissions[key]}
                      onChange={() =>
                        setDraftAccount({
                          ...draftAccount,
                          permissions: { ...draftAccount.permissions, [key]: !draftAccount.permissions[key] },
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#1F53C4]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedAccountId(null);
              setDraftAccount(null);
            }}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSavePermissions}
            className="rounded-lg bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white"
          >
            Save permissions
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">Users and roles</h1>
        <p className="mt-1 text-xs text-slate-500">Manage platform accounts, role assignments, and permission access.</p>
      </div>
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by account, email, or role..."
              className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'All roles' | AccountRole)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="All roles">All roles</option>
            <option value="Administrator">Administrator</option>
            <option value="Assessor">Assessor</option>
            <option value="Employer">Employer</option>
            <option value="Candidate">Candidate</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All statuses' | AccountStatus)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="All statuses">All statuses</option>
            <option value="Active">Active</option>
            <option value="Invited">Invited</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No account activity yet"
            description="No user accounts have been added or matched in this view yet."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-semibold text-[#0F172A]">{acc.displayLabel}</p>
                  <p className="text-slate-500">{acc.role} · {acc.lastActive}</p>
                </div>
                <div className="flex items-center gap-3">
                  <AccountStatusBadge status={acc.status} />
                  <button
                    type="button"
                    onClick={() => openPermissionsView(acc)}
                    className="inline-flex items-center gap-1 font-semibold text-[#1F53C4]"
                  >
                    <span>View permissions</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ActivityLogView({
  logs,
  onNavigate,
}: {
  logs: AuditLogEntry[];
  onNavigate: (targetKey: AdminNavKey) => void;
}) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All events' | AuditLogEntry['category']>('All events');
  const [timeFilter, setTimeFilter] = useState<TimeFilterOption>('All time');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      const matchesSearch =
        !q ||
        entry.event.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q);
      const matchesCategory = categoryFilter === 'All events' || entry.category === categoryFilter;
      const matchesTime = matchesTimeFilter(entry.timeUtc, timeFilter);
      return matchesSearch && matchesCategory && matchesTime;
    });
  }, [logs, search, categoryFilter, timeFilter]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">Activity log</h1>
        <p className="mt-1 text-xs text-slate-500">Audit assessment changes, role updates, and result release actions.</p>
      </div>
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by event, actor, or target"
              className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All events' | AuditLogEntry['category'])}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="All events">All events</option>
            <option value="Assessment">Assessment</option>
            <option value="Release">Release</option>
            <option value="Access">Access</option>
            <option value="Consent">Consent</option>
          </select>
          <select
            value={timeFilter}
            onChange={(e) => setTimeFilter(e.target.value as TimeFilterOption)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="All time">All time</option>
            <option value="Today">Today</option>
            <option value="Last 7 days">Last 7 days</option>
            <option value="Last 30 days">Last 30 days</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No activity recorded yet"
            description="Events will appear here automatically as assessments, role permissions, or result releases are updated."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((row) => (
              <div key={row.id} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-semibold text-[#0F172A]">{row.event}</p>
                  <p className="text-slate-500">{row.actor} · {row.target} · {row.timeUtc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(getOriginNavKey(row))}
                  className="inline-flex items-center gap-1 font-semibold text-[#1F53C4]"
                >
                  <span>View</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ApplicationsView({
  applications,
  onOpenSubmission,
  onViewConsent,
}: {
  applications: AdminApplication[];
  onOpenSubmission?: (submissionId: string) => void;
  onViewConsent?: (consentId: string) => void;
}) {
  const [selectedApp, setSelectedApp] = useState<AdminApplication | null>(null);

  if (selectedApp) {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setSelectedApp(null)}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Applications / {selectedApp.id}
        </button>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-[#0F172A]">
            {selectedApp.candidateId} · {selectedApp.openingTitle}
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-slate-700">
            {selectedApp.timeline.map((ev) => (
              <li key={`${ev.label}-${ev.timestamp}`} className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-slate-500" />
                <span>{ev.label} · {ev.timestamp}</span>
              </li>
            ))}
          </ul>
          {selectedApp.submissionId && (
            <button
              type="button"
              onClick={() => onOpenSubmission?.(selectedApp.submissionId!)}
              className="mt-4 text-xs font-semibold text-[#1F53C4] hover:underline"
            >
              Open submission {selectedApp.submissionId}
            </button>
          )}
          <button
            type="button"
            onClick={() => onViewConsent?.(selectedApp.consentId)}
            className="mt-2 block text-xs font-semibold text-[#1F53C4] hover:underline"
          >
            View consent record ({selectedApp.consentId})
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <h1 className="text-xl font-bold text-[#0F172A]">Applications</h1>
      {applications.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="No applications yet"
            description="Once applicants apply to active openings, records appear here."
          />
        </div>
      ) : (
        <div className="mt-4 divide-y divide-slate-100">
          {applications.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => setSelectedApp(app)}
              className="flex w-full items-center justify-between py-3 text-left text-xs hover:bg-slate-50"
            >
              <span className="font-semibold text-[#0F172A]">{app.id} · {app.candidateId}</span>
              <span className="text-[#1F53C4]">{app.stage}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EmployerResourcesView({
  onLogActivity,
}: {
  onLogActivity?: (event: string, target: string, details: string) => void;
}) {
  const [resources, setResources] = useState<EmployerResourceItem[]>([]);
  const [feedback, setFeedback] = useState('');

  function handleAddResourceRequest() {
    const idx = resources.length + 1;
    const item: EmployerResourceItem = {
      id: `RES-${200 + idx}`,
      fileName: `task_resource_${idx}.ts`,
      resourceType: 'Starter module',
      sizeLabel: '4.2 KB',
      uploadedAt: 'Just now',
      openingId: 'JOB-101',
      openingTitle: 'Unassigned Opening',
      employer: 'Partner Employer',
      linkedTaskVersion: 'Version v1.0',
      reviewStatus: 'Pending review',
      employerNote: 'Submitted for validation prior to candidate release.',
    };
    setResources((prev) => [item, ...prev]);
    setFeedback(`Added ${item.fileName} to queue.`);
    onLogActivity?.('Employer resource queued', item.fileName, item.employerNote);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#0F172A]">Employer Resources</h1>
        <button
          type="button"
          onClick={handleAddResourceRequest}
          className="rounded-lg bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
        >
          Add resource request
        </button>
      </div>
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {feedback}
        </div>
      )}
      {resources.length === 0 ? (
        <EmptyState
          title="No employer resources queued"
          description="Employer-uploaded task resources will appear here for review."
          actionLabel="Add resource request"
          onAction={handleAddResourceRequest}
        />
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {resources.map((item) => (
            <div key={item.id} className="flex items-center justify-between p-4 text-xs">
              <div>
                <p className="font-semibold text-[#0F172A]">{item.fileName}</p>
                <p className="text-slate-500">{item.employer} · {item.linkedTaskVersion}</p>
              </div>
              <ResourceStatusBadge status={item.reviewStatus} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AssessmentLibraryView({
  onLogActivity,
}: {
  onOpenRubrics?: () => void;
  onOpenResources?: () => void;
  onLogActivity?: (event: string, target: string, details: string) => void;
}) {
  const [items, setItems] = useState<AssessmentItem[]>([]);

  function handleCreateAssessment() {
    const item: AssessmentItem = {
      id: `assess-${Date.now()}`,
      taskId: `task-${Math.floor(200 + Math.random() * 700)}`,
      versionId: 'v1.0',
      title: 'Untitled Practical Sprint',
      versionLabel: 'Version v1.0',
      openingId: 'JOB-101',
      openingTitle: 'Unassigned Opening',
      activeLabel: '0 active',
      status: 'Draft',
      timeLimitMinutes: 45,
      passMark: 70,
      instructions: '',
      approvedResourcesCount: 0,
      rubricWeightTotal: 100,
      publicationNotes: '',
      visibilityLabel: 'Verified applicants only',
      timingLabel: 'Opens on publish',
    };
    setItems((prev) => [item, ...prev]);
    onLogActivity?.('Assessment draft created', item.title, item.versionLabel);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#0F172A]">Assessment Library</h1>
        <button
          type="button"
          onClick={handleCreateAssessment}
          className="rounded-lg bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
        >
          + Create assessment
        </button>
      </div>
      {items.length === 0 ? (
        <EmptyState
          title="No assessments created yet"
          description="Create your first assessment to configure instructions and publish."
          actionLabel="+ Create assessment"
          onAction={handleCreateAssessment}
        />
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between p-4 text-xs">
              <div>
                <p className="font-semibold text-[#0F172A]">{item.title}</p>
                <p className="text-slate-500">{item.versionLabel} · Pass mark {item.passMark}%</p>
              </div>
              <AssessmentStatusBadge status={item.status} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RubricsView({
  onLogActivity,
}: {
  onLogActivity?: (event: string, target: string, details: string) => void;
}) {
  const [rubrics, setRubrics] = useState<RubricDefinition[]>([]);

  function handleCreateRubric() {
    const created: RubricDefinition = {
      id: `RUB-${Math.floor(100 + Math.random() * 899)}`,
      title: 'New Role Assessment Rubric',
      versionLabel: 'Version v1.0',
      openingId: 'JOB-101',
      openingTitle: 'Unassigned Opening',
      employer: 'Partner Employer',
      status: 'Draft',
      criteria: [],
    };
    setRubrics((prev) => [created, ...prev]);
    onLogActivity?.('Rubric draft created', created.title, created.id);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#0F172A]">Rubrics</h1>
        <button
          type="button"
          onClick={handleCreateRubric}
          className="rounded-lg bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
        >
          + Create rubric
        </button>
      </div>
      {rubrics.length === 0 ? (
        <EmptyState
          title="No rubrics configured yet"
          description="Create a rubric to define weighted 1–4 evaluation criteria."
          actionLabel="+ Create rubric"
          onAction={handleCreateRubric}
        />
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {rubrics.map((r) => (
            <div key={r.id} className="flex items-center justify-between p-4 text-xs">
              <span className="font-semibold text-[#0F172A]">{r.title}</span>
              <span className="text-slate-500">{r.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SubmissionsView({
  initialSubmissions = [],
  onLogActivity,
}: {
  initialSubmissions?: SubmissionItem[];
  onLogActivity?: (event: string, target: string, details: string) => void;
}) {
  const navigate = useNavigate();
  const { logout } = useAuthSession();

  const [submissions, setSubmissions] = useState<SubmissionItem[]>(initialSubmissions);
  const [activeSub, setActiveSub] = useState<SubmissionItem | null>(null);
  const [pillFilter, setPillFilter] = useState<'All' | SubmissionReviewStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isSavingScores, setIsSavingScores] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((sub) => {
      const matchesPill = pillFilter === 'All' || sub.status === pillFilter;
      const matchesSearch =
        !q ||
        sub.id.toLowerCase().includes(q) ||
        sub.candidateId.toLowerCase().includes(q) ||
        sub.candidateName.toLowerCase().includes(q) ||
        sub.openingTitle.toLowerCase().includes(q);
      return matchesPill && matchesSearch;
    });
  }, [submissions, pillFilter, searchQuery]);

  async function handleLoadAiSuggestions(targetSub: SubmissionItem) {
    setIsLoadingAi(true);
    setAiError(null);
    try {
      const result = await fetchReviewHelperSuggestions({
        assignment_id: targetSub.openingTitle,
        submission_id: targetSub.id,
        version_id: targetSub.versionLabel,
        content_excerpt: targetSub.artifacts.map((a) => `${a.label} (${a.meta})`).join('\n'),
        criteria: targetSub.criteriaScores.map((c) => ({
          id: c.id,
          title: c.criterionName,
          weight: c.weight,
          guidance: c.guidance,
        })),
      });

      setActiveSub((prev) => {
        if (!prev || prev.id !== targetSub.id) return prev;
        return {
          ...prev,
          criteriaScores: prev.criteriaScores.map((row) => {
            const normalized: NormalizedCriterionSuggestion | undefined = result.suggestions[row.id];
            if (!normalized) return row;
            return {
              ...row,
              aiSuggestion: {
                suggestedLevel: normalized.suggestedLevel,
                checklist: normalized.checklist,
                reason: normalized.reason,
                confidence: normalizeConfidence(normalized.confidence, row.aiSuggestion.confidence),
              },
            };
          }),
        };
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to load AI suggestions right now.');
    } finally {
      setIsLoadingAi(false);
    }
  }

  function openSubmission(item: SubmissionItem) {
    setActiveSub(item);
    setStatusBanner('');
    void handleLoadAiSuggestions(item);
  }

  function handleSelectCriterionLevel(criterionId: string, level: ScoreLevel) {
    setActiveSub((prev) =>
      prev
        ? {
            ...prev,
            criteriaScores: prev.criteriaScores.map((row) => (row.id === criterionId ? { ...row, level } : row)),
          }
        : prev,
    );
  }

  function handleApplyAiSuggestion(criterionId: string) {
    setActiveSub((prev) =>
      prev
        ? {
            ...prev,
            criteriaScores: prev.criteriaScores.map((row) =>
              row.id === criterionId ? { ...row, level: row.aiSuggestion.suggestedLevel } : row,
            ),
          }
        : prev,
    );
  }

  function handleCriterionNotesChange(criterionId: string, notes: string) {
    setActiveSub((prev) =>
      prev
        ? {
            ...prev,
            criteriaScores: prev.criteriaScores.map((row) => (row.id === criterionId ? { ...row, notes } : row)),
          }
        : prev,
    );
  }

  async function handleSaveIndividualCriterionScores(
    nextStatus: SubmissionReviewStatus,
    endpoint = '/api/v1/submissions/criterion-scores',
  ) {
    if (!activeSub) return;
    setIsSavingScores(true);
    setStatusBanner('');

    const reviewedAt = new Date().toISOString();
    const individualCriterionScores: IndividualCriterionScoreRecord[] = activeSub.criteriaScores.map((row) => ({
      submission_id: activeSub.id,
      candidate_id: activeSub.candidateId,
      criterion_id: row.id,
      criterion_name: row.criterionName,
      score: row.level,
      weight: row.weight,
      notes: row.notes,
      reviewed_at: reviewedAt,
    }));
    const weightedScore = getSubmissionWeightedScore(activeSub);

    try {
      const response = await adminRequest(
        endpoint,
        {
          method: 'PUT',
          body: JSON.stringify({
            submission_id: activeSub.id,
            candidate_id: activeSub.candidateId,
            status: nextStatus,
            weighted_score_100: weightedScore,
            individual_criterion_scores: individualCriterionScores,
          }),
        },
        navigate,
        logout,
      );

      if (response.status === 401) return;
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Failed to save criterion scores (${response.status}): ${errText || response.statusText}`);
      }

      const updated: SubmissionItem = { ...activeSub, status: nextStatus };
      setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setActiveSub(updated);
      setStatusBanner(`Saved ${individualCriterionScores.length} criterion records (${weightedScore}/100) for ${updated.id}.`);
      onLogActivity?.(
        'Submission criterion scores saved',
        `${updated.id} · ${updated.candidateId}`,
        `Status ${nextStatus}, weighted score ${weightedScore}/100.`,
      );
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Unable to save criterion scores.');
    } finally {
      setIsSavingScores(false);
    }
  }

  const activeWeightedScore = activeSub ? getSubmissionWeightedScore(activeSub) : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">Submissions</h1>
        <p className="mt-1 text-xs text-slate-500">
          Review candidate submissions, evaluate against rubrics, and save criterion scores.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {SUBMISSION_FILTER_PILLS.map((pill) => (
          <button
            key={pill}
            type="button"
            onClick={() => setPillFilter(pill)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              pillFilter === pill
                ? 'bg-[#1F53C4] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {pill}
          </button>
        ))}
      </div>

      {statusBanner && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 shadow-2xs">
          {statusBanner}
        </div>
      )}

      {activeSub ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <button
                type="button"
                onClick={() => {
                  setActiveSub(null);
                  setAiError(null);
                }}
                className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back to submissions queue
              </button>
              <h2 className="text-base font-bold text-[#0F172A]">
                {activeSub.id} · {activeSub.candidateName}
              </h2>
              <p className="text-xs text-slate-500">
                {activeSub.openingTitle} · {activeSub.versionLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F172A]">
                Weighted Score: {activeWeightedScore} / 100
              </span>
              {submissionStatusBadge(activeSub.status)}
              <button
                type="button"
                disabled={isLoadingAi}
                onClick={() => void handleLoadAiSuggestions(activeSub)}
                className="rounded-lg border border-[#1F53C4]/30 bg-[#EEF4FF] px-3 py-1.5 text-xs font-semibold text-[#1F53C4] disabled:opacity-60"
              >
                {isLoadingAi ? 'Refreshing AI...' : 'Refresh AI suggestions'}
              </button>
            </div>
          </div>

          {aiError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
              {aiError}
            </div>
          )}

          {activeSub.criteriaScores.map((row) => (
            <div key={row.id} className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {row.criterionName} <span className="text-xs font-medium text-slate-500">({row.weight}%)</span>
                  </h3>
                  <p className="text-xs text-slate-600">{row.guidance}</p>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
                  {([1, 2, 3, 4] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => handleSelectCriterionLevel(row.id, lvl)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold sm:py-1 ${
                        row.level === lvl
                          ? 'border-[#0B7B71] bg-[#0B7B71] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {SCORE_LABELS[lvl]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">
                    Advisory AI Suggestion: {SCORE_LABELS[row.aiSuggestion.suggestedLevel]} ({row.aiSuggestion.confidence} confidence)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleApplyAiSuggestion(row.id)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    Apply suggestion
                  </button>
                </div>
                <p className="mt-1 text-slate-600">{row.aiSuggestion.reason}</p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">Assessor notes</label>
                <textarea
                  rows={2}
                  value={row.notes}
                  onChange={(e) => handleCriterionNotesChange(row.id, e.target.value)}
                  placeholder="Add reviewer notes for this criterion..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900"
                />
              </div>
            </div>
          ))}

          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
            <button
              type="button"
              disabled={isSavingScores}
              onClick={() => void handleSaveIndividualCriterionScores('In review')}
              className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:w-auto"
            >
              {isSavingScores ? 'Saving...' : 'Save draft'}
            </button>
            <button
              type="button"
              disabled={isSavingScores}
              onClick={() => void handleSaveIndividualCriterionScores('Scored')}
              className="w-full rounded-lg bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3] disabled:opacity-60 sm:w-auto"
            >
              {isSavingScores ? 'Submitting...' : 'Submit final score'}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between px-4 pt-4 pb-3 sm:px-5 sm:pt-5 sm:pb-4">
            <h2 className="text-sm font-bold text-[#0F172A]">Submissions queue</h2>
            <span className="text-[11px] text-slate-400">{filteredSubmissions.length} submissions</span>
          </div>
          <div className="px-4 pb-4 sm:px-5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by submission ID, candidate ID, or assessment..."
                className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="px-4 pb-5 sm:px-5">
              <EmptyState
                title="No submissions yet"
                description="No candidate submissions have arrived in this queue yet. Completed sprints will appear here for criterion scoring."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Submission / Candidate</th>
                    <th className="px-5 py-3">Assessment</th>
                    <th className="px-5 py-3">Version</th>
                    <th className="px-5 py-3">Score</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubmissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#0F172A]">{sub.id}</p>
                        <p className="text-[11px] text-slate-400">{sub.candidateId}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">{sub.openingTitle}</td>
                      <td className="px-5 py-3.5 text-slate-500">{sub.versionLabel}</td>
                      <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                        {getSubmissionWeightedScore(sub)}/100
                      </td>
                      <td className="px-5 py-3.5">{submissionStatusBadge(sub.status)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openSubmission(sub)}
                          className="inline-flex items-center gap-1 font-semibold text-[#1F53C4] hover:underline"
                        >
                          <span>Review</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AdminDashboard() {
  const { logout } = useAuthSession();
  const navigate = useNavigate();

  const [activeNav, setActiveNav] = useState<AdminNavKey>('overview');
  const [openings, setOpenings] = useState<JobOpening[]>([]);
  const [selectedJob, setSelectedJob] = useState<JobOpening | null>(null);
  const [applications] = useState<AdminApplication[]>([]);
  const [releaseRecords, setReleaseRecords] = useState<SubmissionReleaseRecord[]>([]);
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [recentActivity, setRecentActivity] = useState<ActivityFeedItem[]>([]);
  const [metrics, setMetrics] = useState<NormalizedOverviewMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | JobOpeningStatus>('All');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  function appendActivity(
    event: string,
    target: string,
    details: string,
    category: AuditLogEntry['category'] = 'Assessment',
    originNavKey?: AdminNavKey,
  ) {
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const resolvedOrigin = originNavKey ?? activeNav;
    setRecentActivity((prev) => [
      { id: `act-${Date.now()}-${prev.length + 1}`, event, target, actor: 'Lead Assessor', time: nowLabel, status: 'Recorded' },
      ...prev,
    ]);
    setAuditLogs((prev) => [
      {
        id: `AUD-${900 + prev.length + 1}`,
        event,
        actor: 'Lead Assessor',
        target,
        timeUtc: `${nowLabel} UTC`,
        category,
        details,
        originNavKey: resolvedOrigin,
      },
      ...prev,
    ]);
  }

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setIsLoading(true);
      setApiError('');
      try {
        const [overviewData, openingsData] = await Promise.all([
          fetchAdminOverview(),
          fetchAdminJobOpenings(),
        ]);
        if (!active) return;

        const rawJobs = Array.isArray(openingsData)
          ? openingsData
          : openingsData?.items ?? [];
        const normalizedJobs = rawJobs.map(normalizeJobOpening);

        setOpenings(normalizedJobs);
        if (normalizedJobs.length > 0) {
          setSelectedJob(normalizedJobs[0]);
        }
        setMetrics(normalizeOverviewMetrics(overviewData, normalizedJobs));
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error
            ? err.message
            : 'No live activity synced yet. Screens remain empty until activity is recorded.';
        if (message.includes('401') || message.toLowerCase().includes('unauthorized')) {
          clearAdminAuthStorage();
          logout();
          navigate('/admin/login', { replace: true });
          return;
        }
        setApiError(message);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [logout, navigate]);

  const filteredOpenings = useMemo(() => {
    return openings.filter((job) => {
      const matchesSearch =
        job.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        job.employer.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === 'All' || job.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [openings, searchQuery, statusFilter]);

  const progressBars = useMemo(() => {
    const p = metrics?.progress;
    const values = [
      { label: 'Applications', value: p?.applications ?? applications.length },
      { label: 'Assessments started', value: p?.assessmentsStarted ?? 0 },
      { label: 'Submitted', value: p?.submitted ?? releaseRecords.length },
      { label: 'Scored & approved', value: p?.scoredAndApproved ?? 0 },
    ];
    const max = Math.max(10, ...values.map((v) => v.value));
    return values.map((v) => ({ ...v, max }));
  }, [metrics, applications.length, releaseRecords.length]);

  const activeCount = metrics?.activeJobOpenings ?? openings.filter((j) => j.status === 'Active').length;
  const draftCount = metrics?.draftOpenings ?? openings.filter((j) => j.status === 'Draft').length;
  const pendingReviews = metrics?.pendingReviews ?? 0;
  const submittedToday = metrics?.submittedToday ?? 0;
  const resultsReleased = metrics?.resultsReleased ?? 0;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-3 py-5">
      <div>
        <div className="mb-6 flex items-center justify-between px-2">
          <BrandLogo to="/admin" />
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close sidebar"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-2 px-3 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeNav === item.key || (item.key === 'job-openings' && activeNav === 'job-detail');
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveNav(item.key);
                          setMobileSidebarOpen(false);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                          isActive ? 'bg-[#EEF4FF] text-[#1F53C4]' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <div className="mb-3 px-3">
          <p className="text-xs font-semibold text-slate-900">Lead Assessor</p>
          <p className="truncate text-[11px] text-slate-500">admin@vettedsprint.com</p>
        </div>
        <button
          type="button"
          onClick={() => {
            clearAdminAuthStorage();
            logout();
            navigate('/admin/login', { replace: true });
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#EEF4FF] px-3 py-2 text-xs font-semibold text-[#1F53C4] transition-colors hover:bg-[#DFE9FF]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#F8FAFC] text-[#0F172A]">
      <aside className="hidden w-60 shrink-0 border-r border-slate-200/80 bg-white lg:block">
        {sidebarContent}
      </aside>

      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/30" onClick={() => setMobileSidebarOpen(false)} />
          <aside className="relative z-50 w-64 border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-white px-4 py-3 lg:hidden">
          <BrandLogo to="/admin" />
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open menu"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-700"
          >
            <Menu className="h-4 w-4" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-8">
          {isLoading && (
            <div className="mb-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs text-slate-500">
              Checking for recorded activity...
            </div>
          )}

          {apiError && !isLoading && (
            <div className="mb-4 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
              {apiError}
            </div>
          )}

          {activeNav === 'overview' && (
            <div className="space-y-5 sm:space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">Admin Overview</h1>
                  <p className="mt-1 text-xs text-slate-500">
                    Monitor active job openings, assessment progress, and submissions awaiting review.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNav('submissions')}
                  className="w-full rounded-lg bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3] sm:w-auto"
                >
                  Open review queue
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {[
                  { label: 'Active job openings', value: String(activeCount), sub: `${metrics?.linkedToSprints ?? 0} linked to sprints` },
                  { label: 'Pending reviews', value: String(pendingReviews), sub: `${submittedToday} submitted today` },
                  { label: 'Draft openings', value: String(draftCount), sub: 'Awaiting rubric setup' },
                  { label: 'Results released', value: String(resultsReleased), sub: 'In the last 24 hours' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
                    <p className="text-[11px] font-medium text-slate-500">{stat.label}</p>
                    <p className="mt-1.5 text-xl font-bold text-[#1F53C4] sm:mt-2 sm:text-2xl">{stat.value}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{stat.sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5 lg:col-span-7">
                  <h2 className="text-sm font-bold text-[#0F172A]">Needs attention</h2>
                  {pendingReviews === 0 && draftCount === 0 && openings.length === 0 ? (
                    <div className="mt-4">
                      <EmptyState
                        title="No pending action items"
                        description="No openings, submissions, or verification requests require attention yet."
                        actionLabel="Go to Job Openings"
                        onAction={() => setActiveNav('job-openings')}
                      />
                    </div>
                  ) : (
                    <div className="mt-4 divide-y divide-slate-100">
                      {[
                        { title: `${pendingReviews} submissions awaiting review`, action: 'Review queue', target: 'submissions' as AdminNavKey },
                        { title: `${draftCount} draft openings missing rubric weights`, action: 'Open job openings', target: 'job-openings' as AdminNavKey },
                        { title: 'Employer resources awaiting validation', action: 'View resources', target: 'employer-requests' as AdminNavKey },
                      ].map((item) => (
                        <div key={item.title} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                          <span className="text-xs font-medium text-slate-700">{item.title}</span>
                          <button
                            type="button"
                            onClick={() => setActiveNav(item.target)}
                            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1F53C4] hover:underline"
                          >
                            <span>{item.action}</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5 lg:col-span-5">
                  <h2 className="text-sm font-bold text-[#0F172A]">Assessment progress</h2>
                  <div className="mt-4 space-y-3.5">
                    {progressBars.map((bar) => (
                      <div key={bar.label}>
                        <div className="mb-1 flex items-center justify-between text-[11px]">
                          <span className="text-slate-600">{bar.label}</span>
                          <span className="font-semibold text-[#0F172A]">{bar.value}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-[#1F53C4]"
                            style={{ width: `${Math.min(100, Math.round((bar.value / bar.max) * 100))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0F172A]">Recent activity</h2>
                  <button
                    type="button"
                    onClick={() => setActiveNav('audit-log')}
                    className="text-xs font-semibold text-[#1F53C4] hover:underline"
                  >
                    View audit log
                  </button>
                </div>
                {recentActivity.length === 0 ? (
                  <EmptyState
                    title="No recent activity yet"
                    description="Actions across job openings, assessments, scoring, and user roles will appear here as activity happens."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400">
                          <th className="pb-2.5">Event</th>
                          <th className="pb-2.5">Target</th>
                          <th className="pb-2.5">Actor</th>
                          <th className="pb-2.5">Time (WAT)</th>
                          <th className="pb-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recentActivity.map((row) => (
                          <tr key={row.id}>
                            <td className="py-3 font-medium text-[#0F172A]">{row.event}</td>
                            <td className="py-3 text-slate-600">{row.target}</td>
                            <td className="py-3 text-slate-600">{row.actor}</td>
                            <td className="py-3 text-slate-500">{row.time}</td>
                            <td className="py-3 text-right">
                              <span className="rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#1F53C4]">
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeNav === 'job-openings' && (
            <div className="space-y-5 sm:space-y-6">
              <div>
                <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">Job Openings</h1>
                <p className="mt-1 text-xs text-slate-500">
                  Manage active roles, linked practical assessments, and applicant counts.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
                <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by job title or employer..."
                      className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'All' | JobOpeningStatus)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="All">All statuses</option>
                    <option value="Active">Active</option>
                    <option value="Draft">Draft</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>

                {filteredOpenings.length === 0 ? (
                  <EmptyState
                    title="No job openings yet"
                    description="No job openings are currently listed in this workspace."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400">
                          <th className="pb-2.5">Job opening</th>
                          <th className="pb-2.5">Employer</th>
                          <th className="pb-2.5">Applicants</th>
                          <th className="pb-2.5">Status</th>
                          <th className="pb-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredOpenings.map((job) => (
                          <tr key={job.id} className="hover:bg-slate-50/70">
                            <td className="py-3 font-semibold text-[#0F172A]">{job.title}</td>
                            <td className="py-3 text-slate-600">{job.employer}</td>
                            <td className="py-3 text-slate-600">{job.applicants} applicants</td>
                            <td className="py-3"><StatusBadge status={job.status} /></td>
                            <td className="py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedJob(job);
                                  setActiveNav('job-detail');
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-[#1F53C4] hover:underline"
                              >
                                <span>View opening</span>
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeNav === 'job-detail' && (
            <div className="space-y-5 sm:space-y-6">
              {!selectedJob ? (
                <EmptyState
                  title="No job opening selected"
                  description="Select a job opening from the register to inspect its requirements and linked assessment."
                  actionLabel="Back to Job Openings"
                  onAction={() => setActiveNav('job-openings')}
                />
              ) : (
                <>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <button
                        type="button"
                        onClick={() => setActiveNav('job-openings')}
                        className="mb-2 text-[11px] font-medium text-[#1F53C4] hover:underline"
                      >
                        ← Back to Job Openings
                      </button>
                      <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">{selectedJob.title}</h1>
                      <p className="mt-1 text-xs text-slate-500">
                        {selectedJob.employer} · {selectedJob.location} · {selectedJob.type} · {selectedJob.salary}
                      </p>
                    </div>
                    <StatusBadge status={selectedJob.status} />
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
                    <div className="space-y-4 lg:col-span-8">
                      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-6">
                        <h2 className="text-sm font-bold text-[#0F172A]">Role requirements</h2>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">{selectedJob.summary}</p>
                        <ul className="mt-4 list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                          {selectedJob.requirements.map((req) => (
                            <li key={req}>{req}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-6">
                        <h2 className="text-sm font-bold text-[#0F172A]">Linked assessment</h2>
                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="rounded-lg bg-[#F8FAFC] p-3">
                            <p className="text-[10px] font-medium text-slate-400">Sprint Task</p>
                            <p className="mt-1 text-xs font-semibold text-[#0F172A]">{selectedJob.assessmentTitle}</p>
                          </div>
                          <div className="rounded-lg bg-[#F8FAFC] p-3">
                            <p className="text-[10px] font-medium text-slate-400">Duration</p>
                            <p className="mt-1 text-xs font-semibold text-[#0F172A]">{selectedJob.assessmentDuration}</p>
                          </div>
                          <div className="rounded-lg bg-[#F8FAFC] p-3">
                            <p className="text-[10px] font-medium text-slate-400">Pass Mark</p>
                            <p className="mt-1 text-xs font-semibold text-[#0F172A]">{selectedJob.assessmentPassMark}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4 lg:col-span-4">
                      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
                        <h2 className="text-sm font-bold text-[#0F172A]">Application progress</h2>
                        <div className="mt-4 space-y-3 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-600">Applicants</span>
                            <span className="font-bold text-[#0F172A]">{selectedJob.applicants}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">Assessments started</span>
                            <span className="font-bold text-[#0F172A]">{selectedJob.startedCount}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">Submissions received</span>
                            <span className="font-bold text-[#0F172A]">{selectedJob.submittedCount}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeNav === 'applications' && (
            <ApplicationsView
              applications={applications}
              onOpenSubmission={() => setActiveNav('submissions')}
              onViewConsent={() => setActiveNav('audit-log')}
            />
          )}

          {activeNav === 'employer-requests' && (
            <EmployerResourcesView
              onLogActivity={(event, target, details) =>
                appendActivity(event, target, details, 'Assessment', 'employer-requests')
              }
            />
          )}

          {activeNav === 'assessment-library' && (
            <AssessmentLibraryView
              onOpenRubrics={() => setActiveNav('rubrics')}
              onOpenResources={() => setActiveNav('employer-requests')}
              onLogActivity={(event, target, details) =>
                appendActivity(event, target, details, 'Assessment', 'assessment-library')
              }
            />
          )}

          {activeNav === 'rubrics' && (
            <RubricsView
              onLogActivity={(event, target, details) =>
                appendActivity(event, target, details, 'Assessment', 'rubrics')
              }
            />
          )}

          {activeNav === 'submissions' && (
            <SubmissionsView
              onLogActivity={(event, target, details) =>
                appendActivity(event, target, details, 'Assessment', 'submissions')
              }
            />
          )}

          {activeNav === 'results-and-release' && (
            <div className="space-y-4">
              {releaseRecords.length === 0 ? (
                <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                  <EmptyState
                    title="No submissions ready for second review or release"
                    description="Once candidate submissions complete first-pass scoring, they appear here for second review and release."
                  />
                </div>
              ) : (
                <SecondReviewReleaseWorkflow
                  records={releaseRecords}
                  onUpdateRecords={(next) => {
                    setReleaseRecords(next);
                    appendActivity(
                      'Release workflow updated',
                      `${next.length} submission records`,
                      'Updated second review or result release status.',
                      'Release',
                      'results-and-release',
                    );
                  }}
                />
              )}
            </div>
          )}

          {activeNav === 'roles' && (
            <UsersAndRolesView
              accounts={accounts}
              onUpdateAccounts={setAccounts}
              onLogActivity={(event, target, details) =>
                appendActivity(event, target, details, 'Access', 'roles')
              }
            />
          )}

          {activeNav === 'audit-log' && (
            <ActivityLogView
              logs={auditLogs}
              onNavigate={(targetKey) => setActiveNav(targetKey)}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default AdminDashboard;