import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Bookmark,
  Briefcase,
  FileText,
  Users,
  UserCheck,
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
  Menu,
  X,
  Building2,
  Mail,
  User,
  MapPin,
  BriefcaseBusiness,
  Clock,
  Globe,
  Phone,
  Lock,
  Play,
  Terminal,
  FileCode2,
  AlertCircle,
  ShieldCheck,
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
import {
  readEmployerAdminSnapshot,
  subscribeEmployerAdminSnapshot,
  type EmployerAdminSnapshot,
} from '../../../services/employerAdminSync';
import {
  CANDIDATE_ADMIN_STORAGE_KEY,
  CANDIDATE_SYNC_EVENT,
  publishCandidateReleasedResult,
  readCandidateAdminSnapshot,
  subscribeCandidateAdminSnapshot,
  type AdminReleaseDecision,
  type CandidateAdminSnapshot,
  type CandidateAssessmentRecordSync,
  type CandidateProfileSync,
  type CandidateSubmissionSync,
  type CandidateWorkspaceSync,
} from '../../../services/candidateAdminSync';
import { computeWeightedScore100 } from '../../../types/secondReviewRelease';

type AdminNavKey =
  | 'overview'
  | 'job-openings'
  | 'job-detail'
  | 'applications'
  | 'shortlist'
  | 'employer-requests'
  | 'employer-profile-detail'
  | 'candidate-profiles'
  | 'candidate-profile-detail'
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

type SubmissionReviewStatus =
  | 'Pending review'
  | 'In review'
  | 'Scored'
  | 'Released';

type CriterionScoreLevel = 0 | ScoreLevel;

export interface IndividualCriterionScoreRecord {
  submission_id: string;
  candidate_id: string;
  criterion_id: string;
  criterion_name: string;
  score: CriterionScoreLevel;
  graded: boolean;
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
  level: CriterionScoreLevel;
  graded: boolean;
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
  url?: string;
}

interface AdminRunnerResult {
  ranAt: string;
  ok: boolean;
  logs: string[];
  errors: string[];
  checksPassed: number;
  checksTotal: number;
}

type WorkspaceFileLike = {
  path?: string;
  name?: string;
  content?: string;
  summary?: string;
  text?: string;
};

type SubmissionCheckInput = {
  status?: string;
  submittedAt?: string;
  completedAt?: string;
  completed?: boolean;
  isCompleted?: boolean;
  artifacts?: ReadonlyArray<unknown>;
  workspace?: CandidateWorkspaceSync & {
    submitted?: boolean;
    submittedAt?: string;
    isSubmitted?: boolean;
    completed?: boolean;
    isCompleted?: boolean;
    completedAt?: string;
    status?: string;
    files?: ReadonlyArray<WorkspaceFileLike>;
  };
};

interface SubmissionItem {
  id: string;
  candidateId: string;
  candidateName: string;
  candidateEmail?: string;
  openingTitle: string;
  jobId?: string;
  rubricId?: string;
  versionLabel: string;
  submittedAt?: string;
  status: SubmissionReviewStatus;
  isGraded?: boolean;
  artifacts: SubmissionArtifact[];
  criteriaScores: CriterionScoreRow[];
  summaryNote?: string;
  profile?: CandidateProfileSync;
  workspace?: CandidateWorkspaceSync;
  assessmentsTaken?: CandidateAssessmentRecordSync[];
}

export type ApprovalStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'changes_requested';

export interface GradingDraftRecord {
  submissionId: string;
  candidateId: string;
  candidateName: string;
  openingTitle: string;
  rubricId: string;
  scores: Record<string, CriterionScoreLevel>;
  notes: Record<string, string>;
  overallFeedback: string;
  decision: AdminReleaseDecision;
  score100: number;
  status: ApprovalStatus;
  updatedAt: string;
  submittedForApprovalAt?: string;
  submittedBy?: string;
  vettedBy?: string;
  vettedAt?: string;
  vettingComment?: string;
}

interface CandidateDirectoryEntry {
  key: string;
  candidateId: string;
  name: string;
  email?: string;
  location?: string;
  roleTrack?: string;
  experienceYears?: string;
  portfolioUrl?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  updatedAt?: string;
  submissionsCount: number;
  assessmentsTaken: CandidateAssessmentRecordSync[];
  submissionIds: string[];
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

type SyncedEmployerProfile = EmployerAdminSnapshot['profiles'][number] & {
  industry?: string;
  location?: string;
  hiringRegions?: string;
  phone?: string;
  website?: string;
};

interface EmployerPostedJobRecord {
  id?: string;
  title?: string;
  company?: string;
  location?: string;
  compensation?: string;
  workType?: string;
  sprintName?: string;
  sprintSummary?: string;
  submissionsCount?: number;
  verifiedCount?: number;
  status?: string;
}

interface PublishedBriefRecord {
  id?: string;
  sprintId?: string;
  title?: string;
  company?: string;
  location?: string;
  workType?: string;
  compensation?: string;
  sprintName?: string;
  description?: string;
  instructions?: string[];
  requirements?: string[];
  rubric?: Array<{ title?: string; weight?: string }>;
}

type AssessmentTrack =
  | 'Frontend'
  | 'Backend'
  | 'Full-Stack'
  | 'UI/UX Design'
  | 'Product & Systems';

type AssessmentDifficulty = 'Junior' | 'Mid-Level' | 'Senior';
type AssessmentTaskStatus = 'Draft' | 'Published' | 'Unpublished';

interface AdminRoleUser {
  id: string;
  name: string;
  email: string;
  role: 'Super Admin' | 'Lead Assessor' | 'Second Assessor' | 'Reviewer';
  status: 'Active' | 'Invited' | 'Suspended';
  lastActive: string;
  permissions: string[];
}

interface RubricCriterionTemplate {
  id: string;
  criterionName: string;
  weight: number;
  guidance: string;
  levelDescriptors: Record<ScoreLevel, string>;
}

interface RubricTemplate {
  id: string;
  name: string;
  roleTrack: AssessmentTrack;
  version: string;
  updatedAt: string;
  passMark: number;
  notes: string;
  criteria: RubricCriterionTemplate[];
}

interface AssessmentSprintTemplate {
  id: string;
  code?: string;
  title: string;
  track: AssessmentTrack;
  difficulty: AssessmentDifficulty;
  durationLabel: string;
  version?: string;
  status?: AssessmentTaskStatus;
  passMark: number;
  rubricId: string;
  summary: string;
  deliverables: string[];
  starterFiles: Array<{ path: string; note: string }>;
  linkedJobIds: string[];
  updatedAt: string;
}

const API_BASE_URL = (
  (import.meta.env?.VITE_API_BASE_URL as string | undefined) ?? ''
).replace(/\/+$/, '');

const DEV_FALLBACK_TOKEN =
  (import.meta.env?.VITE_DEV_ADMIN_TOKEN as string | undefined) ?? '';

const EMPLOYER_POSTED_LISTS_BY_ID_KEY =
  'vettedsprint_employer_posted_lists_by_id';

const PUBLISHED_BRIEF_STORAGE_KEYS = [
  'vettedsprint_published_briefs_v1',
  'vettedsprint_employer_briefs_v1',
  'vettedsprint_published_sprints_v1',
] as const;

const EMPLOYER_SYNC_EVENT = 'vettedsprint:employer-sync';
const EMPLOYER_SYNC_STORAGE_WATCH_REGEX =
  /employer|brief|sprint|shortlist|vettedsprint/i;

const ADMIN_RUBRICS_STORAGE_KEY = 'vettedsprint_admin_rubrics_v1';
const ADMIN_ASSESSMENTS_STORAGE_KEY = 'vettedsprint_admin_assessments_v1';
const DRAFTS_STORAGE_KEY = 'vettedsprint_grading_drafts_v1';
const DRAFTS_SYNC_EVENT = 'vettedsprint:grading-drafts-sync';
const ADMIN_USERS_STORAGE_KEY = 'vettedsprint_admin_users_v1';

const DEFAULT_ACTOR_NAME = 'Lead Assessor';
const DEFAULT_VETTING_ACTOR = 'Senior Assessor (Vetting)';

function readGradingDrafts(): Record<string, GradingDraftRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, GradingDraftRecord>)
      : {};
  } catch {
    return {};
  }
}

function writeGradingDrafts(drafts: Record<string, GradingDraftRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    window.dispatchEvent(new Event(DRAFTS_SYNC_EVENT));
  } catch {
    // ignore quota errors
  }
}

function useLiveGradingDrafts(): {
  drafts: Record<string, GradingDraftRecord>;
  upsertDraft: (record: GradingDraftRecord) => void;
  setVettingDecision: (
    submissionId: string,
    status: 'approved' | 'changes_requested',
    vettedBy: string,
    vettingComment: string,
  ) => void;
} {
  const [drafts, setDrafts] = useState<Record<string, GradingDraftRecord>>(() =>
    readGradingDrafts(),
  );

  useEffect(() => {
    const sync = () => setDrafts(readGradingDrafts());
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === DRAFTS_STORAGE_KEY) sync();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(DRAFTS_SYNC_EVENT, sync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(DRAFTS_SYNC_EVENT, sync);
    };
  }, []);

  const upsertDraft = (record: GradingDraftRecord) => {
    setDrafts((prev) => {
      const next = { ...prev, [record.submissionId]: record };
      writeGradingDrafts(next);
      return next;
    });
  };

  const setVettingDecision = (
    submissionId: string,
    status: 'approved' | 'changes_requested',
    vettedBy: string,
    vettingComment: string,
  ) => {
    setDrafts((prev) => {
      const current = prev[submissionId];
      if (!current) return prev;
      const nowIso = new Date().toISOString();
      const next: Record<string, GradingDraftRecord> = {
        ...prev,
        [submissionId]: {
          ...current,
          status,
          vettedBy,
          vettedAt: nowIso,
          vettingComment: vettingComment.trim(),
          updatedAt: nowIso,
        },
      };
      writeGradingDrafts(next);
      return next;
    });
  };

  return { drafts, upsertDraft, setVettingDecision };
}

const DEFAULT_RUBRICS: RubricTemplate[] = [
  {
    id: 'rubric-frontend-core',
    name: 'Frontend React & State Engineering',
    roleTrack: 'Frontend',
    version: 'v1.2',
    updatedAt: '2026-12-10T09:00:00.000Z',
    passMark: 75,
    notes:
      'Used for React/TypeScript sprints with REST integration and accessibility checks.',
    criteria: [
      {
        id: 'crit-arch',
        criterionName: 'Architecture & State Boundaries',
        weight: 40,
        guidance:
          'Clean component decomposition, derived state, and zero stale sync bugs.',
        levelDescriptors: {
          1: 'Tightly coupled state with regressions or missing guardrails.',
          2: 'Partial separation; some duplicated or unguarded state.',
          3: 'Clear boundaries with predictable updates across views.',
          4: 'Modular architecture, strict invariants, and resilient error handling.',
        },
      },
      {
        id: 'crit-craft',
        criterionName: 'UI Craft & Accessibility',
        weight: 35,
        guidance:
          'Responsive layout, keyboard/ARIA ergonomics, and design-token fidelity.',
        levelDescriptors: {
          1: 'Broken layout or missing focus/contrast basics.',
          2: 'Usable desktop view with minor mobile or a11y gaps.',
          3: 'Clean responsive behavior and solid semantic controls.',
          4: 'Polished micro-interactions, full keyboard support, zero overflow.',
        },
      },
      {
        id: 'crit-comm',
        criterionName: 'Trade-offs & Verification',
        weight: 25,
        guidance:
          'Clear README notes, edge-case coverage, and pragmatic scope control.',
        levelDescriptors: {
          1: 'No explanation of decisions or test coverage.',
          2: 'Brief notes without edge-case reasoning.',
          3: 'Concise rationale covering main failure modes.',
          4: 'Sharp trade-off analysis with reproducible verification steps.',
        },
      },
    ],
  },
  {
    id: 'rubric-ux-systems',
    name: 'Product & UI/UX Sprint Rubric',
    roleTrack: 'UI/UX Design',
    version: 'v1.0',
    updatedAt: '2026-12-12T14:30:00.000Z',
    passMark: 70,
    notes: 'Evaluates flow clarity, edge-case states, and handoff readiness.',
    criteria: [
      {
        id: 'crit-ux-flow',
        criterionName: 'User Flow & Information Architecture',
        weight: 45,
        guidance: 'Low-friction task completion, empty/loading/error states.',
        levelDescriptors: {
          1: 'Dead ends or unclear primary actions.',
          2: 'Happy path works; edge states missing.',
          3: 'Complete flow with clear recovery paths.',
          4: 'Effortless hierarchy with proactive state feedback.',
        },
      },
      {
        id: 'crit-ux-system',
        criterionName: 'Design System Consistency',
        weight: 30,
        guidance: 'Consistent spacing, typography scale, and component variants.',
        levelDescriptors: {
          1: 'Ad-hoc styles throughout.',
          2: 'Mostly consistent with token drift.',
          3: 'Cohesive tokens and reusable patterns.',
          4: 'Spec-ready system with documented tokens.',
        },
      },
      {
        id: 'crit-ux-rationale',
        criterionName: 'Research & Handoff Notes',
        weight: 25,
        guidance: 'Actionable engineering specs and usability trade-offs.',
        levelDescriptors: {
          1: 'Missing handoff context.',
          2: 'Surface-level annotations.',
          3: 'Clear specs for engineers.',
          4: 'Decision log with measurable success criteria.',
        },
      },
    ],
  },
];

const DEFAULT_ASSESSMENTS: AssessmentSprintTemplate[] = [
  {
    id: 'sprint-be-01',
    code: 'BE-01',
    title: 'API Rate-Limiter Middleware',
    track: 'Backend',
    difficulty: 'Junior',
    durationLabel: '30 min',
    version: 'v1.3',
    status: 'Draft',
    passMark: 75,
    rubricId: 'rubric-frontend-core',
    summary:
      'Implement token-bucket middleware with burst guardrails, retry headers, and clean error payloads.',
    deliverables: ['Middleware handler', 'Unit test suite'],
    starterFiles: [{ path: 'src/middleware/rateLimiter.ts', note: 'Core limiter.' }],
    linkedJobIds: [],
    updatedAt: '2026-12-14T11:00:00.000Z',
  },
  {
    id: 'sprint-be-02',
    code: 'BE-02',
    title: 'Webhook Retry Queue',
    track: 'Backend',
    difficulty: 'Mid-Level',
    durationLabel: '30 min',
    version: 'v1.0',
    status: 'Published',
    passMark: 75,
    rubricId: 'rubric-frontend-core',
    summary:
      'Design exponential backoff retry scheduling and dead-letter handling for webhook deliveries.',
    deliverables: ['Retry queue worker', 'DLQ policy notes'],
    starterFiles: [{ path: 'src/workers/webhookQueue.ts', note: 'Retry logic.' }],
    linkedJobIds: [],
    updatedAt: '2026-12-15T10:00:00.000Z',
  },
  {
    id: 'sprint-be-03',
    code: 'BE-03',
    title: 'Idempotent Payment Ledger',
    track: 'Backend',
    difficulty: 'Senior',
    durationLabel: '30 min',
    version: 'v1.1',
    status: 'Published',
    passMark: 80,
    rubricId: 'rubric-frontend-core',
    summary:
      'Ensure duplicate-safe ledger entries with idempotency keys and reconciliation invariants.',
    deliverables: ['Ledger service', 'Idempotency tests'],
    starterFiles: [{ path: 'src/services/ledger.ts', note: 'Idempotency key guard.' }],
    linkedJobIds: [],
    updatedAt: '2026-12-16T09:30:00.000Z',
  },
  {
    id: 'sprint-da-01',
    code: 'DA-01',
    title: 'Checkout Funnel Diagnostics',
    track: 'Product & Systems',
    difficulty: 'Mid-Level',
    durationLabel: '30 min',
    version: 'v1.0',
    status: 'Published',
    passMark: 70,
    rubricId: 'rubric-ux-systems',
    summary:
      'Diagnose drop-off steps across checkout cohorts and propose high-leverage experiments.',
    deliverables: ['Funnel breakdown', 'Experiment brief'],
    starterFiles: [{ path: 'specs/funnel-notes.md', note: 'Cohort query notes.' }],
    linkedJobIds: [],
    updatedAt: '2026-12-16T14:00:00.000Z',
  },
  {
    id: 'sprint-sec-01',
    code: 'SEC-01',
    title: 'OAuth2 Token Rotation Audit',
    track: 'Full-Stack',
    difficulty: 'Senior',
    durationLabel: '30 min',
    version: 'v1.0',
    status: 'Published',
    passMark: 80,
    rubricId: 'rubric-frontend-core',
    summary:
      'Audit refresh-token reuse detection, revocation windows, and cookie security attributes.',
    deliverables: ['Security findings report', 'Remediation patch'],
    starterFiles: [{ path: 'src/auth/tokenRotation.ts', note: 'Rotation handler.' }],
    linkedJobIds: [],
    updatedAt: '2026-12-17T11:20:00.000Z',
  },
  {
    id: 'sprint-pm-01',
    code: 'PM-01',
    title: 'Onboarding Activation PRD',
    track: 'UI/UX Design',
    difficulty: 'Mid-Level',
    durationLabel: '30 min',
    version: 'v1.0',
    status: 'Unpublished',
    passMark: 70,
    rubricId: 'rubric-ux-systems',
    summary:
      'Draft activation milestones, edge-case states, and success metrics for new workspaces.',
    deliverables: ['PRD spec', 'State matrix'],
    starterFiles: [{ path: 'specs/activation-prd.md', note: 'Draft PRD.' }],
    linkedJobIds: [],
    updatedAt: '2026-12-18T16:15:00.000Z',
  },
];

function readStorageList<T>(key: string, fallback: T[]): T[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as T[])
      : fallback;
  } catch {
    return fallback;
  }
}

function writeStorageList<T>(key: string, value: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function buildCriteriaFromRubric(rubric: RubricTemplate): CriterionScoreRow[] {
  return rubric.criteria.map((crit) => ({
    id: crit.id,
    criterionName: crit.criterionName,
    weight: crit.weight,
    guidance: `${crit.guidance} · L3: ${crit.levelDescriptors[3]}`,
    level: 0,
    graded: false,
    notes: '',
    aiSuggestion: {
      suggestedLevel: 3,
      checklist: [
        crit.levelDescriptors[2],
        crit.levelDescriptors[3],
        crit.levelDescriptors[4],
      ],
      reason: `Seeded from rubric "${rubric.name}" (${rubric.version}).`,
      confidence: 'medium',
    },
  }));
}

function resolveRubricForSubmission(
  sub: Pick<SubmissionItem, 'openingTitle' | 'jobId' | 'rubricId' | 'profile'>,
  rubrics: RubricTemplate[],
  assessments: AssessmentSprintTemplate[],
): RubricTemplate | null {
  if (rubrics.length === 0) return null;

  if (sub.rubricId) {
    const direct = rubrics.find((r) => r.id === sub.rubricId);
    if (direct) return direct;
  }

  const openingLower = sub.openingTitle.toLowerCase();
  const matchedSprint = assessments.find(
    (a) =>
      (sub.jobId && a.linkedJobIds.includes(sub.jobId)) ||
      openingLower.includes(a.title.toLowerCase()) ||
      a.title.toLowerCase().includes(openingLower),
  );
  if (matchedSprint) {
    const bySprint = rubrics.find((r) => r.id === matchedSprint.rubricId);
    if (bySprint) return bySprint;
  }

  const trackSource = `${sub.profile?.roleTrack ?? ''} ${sub.openingTitle}`.toLowerCase();
  if (trackSource.includes('ux') || trackSource.includes('design')) {
    return rubrics.find((r) => r.roleTrack === 'UI/UX Design') ?? rubrics[0];
  }
  if (trackSource.includes('backend')) {
    return rubrics.find((r) => r.roleTrack === 'Backend') ?? rubrics[0];
  }
  if (trackSource.includes('full-stack') || trackSource.includes('fullstack')) {
    return rubrics.find((r) => r.roleTrack === 'Full-Stack') ?? rubrics[0];
  }
  return rubrics.find((r) => r.roleTrack === 'Frontend') ?? rubrics[0];
}

function getWorkspaceFileText(file: WorkspaceFileLike): string {
  const record = file as WorkspaceFileLike & {
    content?: unknown;
    summary?: unknown;
    text?: unknown;
  };
  for (const candidate of [record.content, record.summary, record.text]) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate;
    }
  }
  return '';
}

function hasExplicitSubmissionSignal(sub: SubmissionCheckInput): boolean {
  const status = (sub.status ?? '').trim().toLowerCase();
  const wsStatus = (sub.workspace?.status ?? '').trim().toLowerCase();

  if (
    status === 'submitted' ||
    status === 'completed' ||
    status === 'scored' ||
    status === 'released' ||
    status === 'in review' ||
    status === 'under review'
  ) {
    return true;
  }

  if (
    sub.completed ||
    sub.isCompleted ||
    Boolean(sub.completedAt) ||
    Boolean(sub.submittedAt) ||
    sub.workspace?.submitted ||
    sub.workspace?.isSubmitted ||
    Boolean(sub.workspace?.submittedAt) ||
    sub.workspace?.completed ||
    sub.workspace?.isCompleted ||
    Boolean(sub.workspace?.completedAt) ||
    wsStatus.includes('submit') ||
    wsStatus.includes('complet')
  ) {
    return true;
  }

  const files = Array.isArray(sub.workspace?.files)
    ? (sub.workspace.files as ReadonlyArray<WorkspaceFileLike>)
    : [];
  const hasWorkspaceFiles = files.some(
    (file) => getWorkspaceFileText(file).length > 0,
  );
  const hasArtifacts = Array.isArray(sub.artifacts) && sub.artifacts.length > 0;

  return hasWorkspaceFiles || hasArtifacts;
}

export function clearAdminAuthStorage(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('admin_token');
  window.localStorage.removeItem('access_token');
  window.localStorage.removeItem('refresh_token');
  window.localStorage.removeItem('token');
  window.localStorage.removeItem('vettedsprint_auth');
}

function isMissingRouteError(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return (
    normalized === 'route not found' ||
    normalized.includes('route not found') ||
    normalized.includes('404') ||
    normalized.includes('not found')
  );
}

function readLocalEmployerJobRecords(): EmployerPostedJobRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(EMPLOYER_POSTED_LISTS_BY_ID_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    const records: EmployerPostedJobRecord[] = [];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item === 'object') {
          records.push(item as EmployerPostedJobRecord);
        }
      }
    } else if (parsed && typeof parsed === 'object') {
      for (const val of Object.values(parsed as Record<string, unknown>)) {
        if (Array.isArray(val)) {
          for (const item of val) {
            if (item && typeof item === 'object') {
              records.push(item as EmployerPostedJobRecord);
            }
          }
        }
      }
    }
    return records;
  } catch {
    return [];
  }
}

function readPublishedBriefRecords(): PublishedBriefRecord[] {
  if (typeof window === 'undefined') return [];
  const found: PublishedBriefRecord[] = [];
  try {
    for (const key of PUBLISHED_BRIEF_STORAGE_KEYS) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object' && 'title' in item) {
            found.push(item as PublishedBriefRecord);
          }
        }
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if ('title' in obj) {
          found.push(obj as PublishedBriefRecord);
        } else {
          for (const val of Object.values(obj)) {
            if (val && typeof val === 'object' && 'title' in val) {
              found.push(val as PublishedBriefRecord);
            }
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return found;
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

function stripSprintTitle(value?: string): string {
  if (!value) return '';
  return value
    .replace(/\s*[—–-]\s*(practical\s+)?micro-?sprint.*$/i, '')
    .replace(/\s*\(?(practical\s+)?micro-?sprint\)?\s*$/i, '')
    .trim();
}

function resolveCandidateTrack(
  profile?: CandidateProfileSync & { track?: string; role?: string },
  fallbackTitle?: string,
): string {
  const rawTrack =
    profile?.roleTrack ||
    profile?.track ||
    profile?.role ||
    fallbackTitle ||
    '';
  return stripSprintTitle(rawTrack) || 'Not specified';
}

function toIsoDateKey(value?: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().slice(0, 10);
}

function stripTypeScriptForSandbox(source: string): string {
  return source
    .replace(/^\s*import\s+.*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/export\s+interface\s+\w+\s*\{[\s\S]*?\n\}/g, '')
    .replace(/export\s+type\s+\w+\s*=[\s\S]*?;\s*/g, '')
    .replace(/export\s+(class|function|const|let)\s+/g, '$1 ')
    .replace(/\b(private|public|protected|readonly)\s+/g, '')
    .replace(/:\s*RateLimitResult\b/g, '')
    .replace(/:\s*number\b/g, '')
    .replace(/:\s*string\b/g, '')
    .replace(/:\s*boolean\b/g, '')
    .replace(/:\s*void\b/g, '')
    .replace(/\?\s*:/g, ':');
}

function runReadOnlyCandidateWorkspaceChecks(
  sub: SubmissionItem,
  files: Array<{ path: string; content: string }>,
): AdminRunnerResult {
  const ranAt = new Date().toLocaleTimeString();
  const logs: string[] = [];
  const errors: string[] = [];

  const combinedTrack = `${sub.profile?.roleTrack ?? ''} ${sub.openingTitle}`.toLowerCase();
  const isUxTrack =
    combinedTrack.includes('ui/ux') ||
    combinedTrack.includes('ux') ||
    combinedTrack.includes('design');

  if (isUxTrack) {
    const uxCanvas = (
      sub.workspace as CandidateWorkspaceSync & {
        uxCanvas?: {
          screens?: Record<string, { title?: string }>;
          checks?: {
            preserveState?: boolean;
            recoveryCta?: boolean;
            a11yContrast?: boolean;
          };
        };
      }
    )?.uxCanvas;
    const screens = Object.values(uxCanvas?.screens ?? {});
    const titledCount = screens.filter(
      (s) => (s.title ?? '').trim().length > 0,
    ).length;
    const checks = uxCanvas?.checks ?? {};
    const checksTotal = 4;
    let checksPassed = 0;

    if (titledCount >= 2) {
      checksPassed += 1;
      logs.push(`PASS: ${titledCount}/4 UX artboards have titles.`);
    } else {
      errors.push('FAIL: Fewer than 2 UX artboards have titles.');
    }
    if (checks.preserveState) {
      checksPassed += 1;
      logs.push('PASS: State preservation across retries verified.');
    } else {
      errors.push('WARN: State preservation check was not enabled.');
    }
    if (checks.recoveryCta) {
      checksPassed += 1;
      logs.push('PASS: Error recovery CTA check enabled.');
    } else {
      errors.push('WARN: Error recovery CTA check was not enabled.');
    }
    if (checks.a11yContrast) {
      checksPassed += 1;
      logs.push('PASS: Accessibility contrast check enabled.');
    } else {
      errors.push('WARN: Accessibility contrast check was not enabled.');
    }

    return {
      ranAt,
      ok: errors.length === 0,
      logs,
      errors,
      checksPassed,
      checksTotal,
    };
  }

  const codeFiles = files.filter((f) => /\.(ts|tsx|js|jsx)$/i.test(f.path));
  if (codeFiles.length === 0) {
    return {
      ranAt,
      ok: false,
      logs: [],
      errors: ['No JS/TS deliverable files found in candidate workspace.'],
      checksPassed: 0,
      checksTotal: 1,
    };
  }

  const source = codeFiles
    .map((f) => stripTypeScriptForSandbox(f.content))
    .join('\n\n')
    .trim();

  if (!source) {
    return {
      ranAt,
      ok: false,
      logs: [],
      errors: ['Candidate code files are empty.'],
      checksPassed: 0,
      checksTotal: 1,
    };
  }

  let checksTotal = 1;
  let checksPassed = 0;

  try {
    const sandboxLogs: string[] = [];
    const sandboxConsole = {
      log: (...args: unknown[]) =>
        sandboxLogs.push(args.map((a) => String(a)).join(' ')),
      warn: (...args: unknown[]) =>
        sandboxLogs.push(`WARN: ${args.map((a) => String(a)).join(' ')}`),
      error: (...args: unknown[]) =>
        errors.push(args.map((a) => String(a)).join(' ')),
    };

    const runner = new Function(
      'console',
      `${source}\nreturn typeof TokenBucketLimiter === 'function' ? TokenBucketLimiter : null;`,
    );
    const LimiterCtor = runner(sandboxConsole) as
      | (new (cap?: number, refill?: number) => {
          consume: (
            tokens?: number,
            nowMs?: number,
          ) => { allowed: boolean; remaining: number };
        })
      | null;

    logs.push(...sandboxLogs);
    checksPassed += 1;
    logs.push(
      `PASS: Compiled ${codeFiles.length} candidate file(s) in read-only sandbox.`,
    );

    if (LimiterCtor) {
      checksTotal += 2;
      const limiter = new LimiterCtor(3, 1);
      const first = limiter.consume(2, 1000);
      if (first.allowed && first.remaining === 1) {
        checksPassed += 1;
        logs.push('PASS: TokenBucketLimiter allows burst and decrements.');
      } else {
        errors.push(`FAIL: Unexpected limiter output ${JSON.stringify(first)}.`);
      }
      const overflow = limiter.consume(2, 1000);
      if (!overflow.allowed) {
        checksPassed += 1;
        logs.push('PASS: TokenBucketLimiter blocks overflow.');
      } else {
        errors.push('FAIL: TokenBucketLimiter did not block overflow.');
      }
    }
  } catch (err) {
    errors.push(
      `SANDBOX ERROR: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  return {
    ranAt,
    ok: errors.length === 0 && checksPassed === checksTotal,
    logs,
    errors,
    checksPassed,
    checksTotal,
  };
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

function mapSyncedJobToOpening(
  job: EmployerAdminSnapshot['jobs'][number],
  profiles: EmployerAdminSnapshot['profiles'],
  localJobs: EmployerPostedJobRecord[],
  briefs: PublishedBriefRecord[],
): JobOpening {
  const profile = profiles.find((p) => p.id === job.employerId);
  const localMatch = localJobs.find(
    (rec) =>
      (rec.id && rec.id === job.id) ||
      (rec.title &&
        job.title &&
        rec.title.trim().toLowerCase() === job.title.trim().toLowerCase()),
  );
  const briefMatch = briefs.find(
    (b) =>
      (b.id && b.id === job.id) ||
      (b.sprintId && b.sprintId === job.id) ||
      (b.title &&
        job.title &&
        b.title.trim().toLowerCase() === job.title.trim().toLowerCase()),
  );

  const normalizedStatus: JobOpeningStatus =
    localMatch?.status === 'Closed' || job.status.toLowerCase() === 'closed'
      ? 'Closed'
      : job.status.toLowerCase() === 'published' ||
          job.status.toLowerCase() === 'active' ||
          localMatch?.status === 'Live'
        ? 'Active'
        : 'Draft';

  const requirements =
    briefMatch?.requirements && briefMatch.requirements.length > 0
      ? briefMatch.requirements
      : briefMatch?.instructions && briefMatch.instructions.length > 0
        ? briefMatch.instructions
        : [];

  return {
    id: job.id,
    title: briefMatch?.title?.trim() || localMatch?.title?.trim() || job.title,
    employer:
      briefMatch?.company?.trim() ||
      localMatch?.company?.trim() ||
      profile?.companyName ||
      'Partner Employer',
    location:
      briefMatch?.location?.trim() || localMatch?.location?.trim() || 'Remote',
    type:
      briefMatch?.workType?.trim() || localMatch?.workType?.trim() || 'Full-time',
    salary:
      briefMatch?.compensation?.trim() ||
      localMatch?.compensation?.trim() ||
      'Not specified',
    status: normalizedStatus,
    applicants: localMatch?.submissionsCount ?? job.submissionCount ?? 0,
    startedCount: 0,
    submittedCount: localMatch?.submissionsCount ?? job.submissionCount ?? 0,
    summary:
      briefMatch?.description?.trim() ||
      localMatch?.sprintSummary?.trim() ||
      '',
    requirements,
    assessmentTitle:
      briefMatch?.sprintName?.trim() ||
      localMatch?.sprintName?.trim() ||
      job.roleTrack ||
      'Practical Micro-Sprint',
    assessmentDuration: 'Configured in sprint',
    assessmentPassMark: '70%',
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

function buildDefaultCriteriaScores(): CriterionScoreRow[] {
  return [
    {
      id: 'crit-problem-solving',
      criterionName: 'Problem Solving & Architecture',
      weight: 40,
      guidance: 'Clarity of decomposition, edge cases, and practical trade-offs.',
      level: 0,
      graded: false,
      notes: '',
      aiSuggestion: {
        suggestedLevel: 3,
        checklist: ['Covers core requirements', 'Handles edge cases'],
        reason: 'Default baseline rubric seeded for synced shortlist review.',
        confidence: 'medium',
      },
    },
    {
      id: 'crit-execution',
      criterionName: 'Execution & Craft',
      weight: 35,
      guidance: 'Completeness, readability, and adherence to sprint constraints.',
      level: 0,
      graded: false,
      notes: '',
      aiSuggestion: {
        suggestedLevel: 3,
        checklist: ['Clean structure', 'Clear deliverables'],
        reason: 'Default baseline rubric seeded for synced shortlist review.',
        confidence: 'medium',
      },
    },
    {
      id: 'crit-communication',
      criterionName: 'Communication & Rationale',
      weight: 25,
      guidance: 'Concise documentation of decisions and next steps.',
      level: 0,
      graded: false,
      notes: '',
      aiSuggestion: {
        suggestedLevel: 3,
        checklist: ['Explains assumptions', 'States trade-offs'],
        reason: 'Default baseline rubric seeded for synced shortlist review.',
        confidence: 'medium',
      },
    },
  ];
}

function buildHydratedSubmission(
  item: SubmissionItem,
  drafts: Record<string, GradingDraftRecord>,
  rubrics: RubricTemplate[],
  assessments: AssessmentSprintTemplate[],
  preferredRubricId?: string | null,
): { submission: SubmissionItem; rubricId: string } {
  const draft = drafts[item.id];
  const matchedRubric =
    (preferredRubricId
      ? rubrics.find((r) => r.id === preferredRubricId)
      : null) ??
    (draft?.rubricId ? rubrics.find((r) => r.id === draft.rubricId) : null) ??
    resolveRubricForSubmission(item, rubrics, assessments);

  const baseCriteria =
    item.criteriaScores.length > 0
      ? item.criteriaScores
      : matchedRubric
        ? buildCriteriaFromRubric(matchedRubric)
        : buildDefaultCriteriaScores();

  if (!draft) {
    return {
      submission: {
        ...item,
        rubricId: matchedRubric?.id ?? item.rubricId,
        criteriaScores: baseCriteria,
      },
      rubricId: matchedRubric?.id ?? '',
    };
  }

  const hydratedCriteria = baseCriteria.map((row) => {
    const savedLevel = draft.scores[row.id];
    const savedNote = draft.notes[row.id];
    if (savedLevel !== undefined || typeof savedNote === 'string') {
      const resolvedLevel: CriterionScoreLevel =
        savedLevel !== undefined ? savedLevel : row.level;
      return {
        ...row,
        level: resolvedLevel,
        graded: resolvedLevel >= 1 || row.graded,
        notes: typeof savedNote === 'string' ? savedNote : row.notes,
      };
    }
    return row;
  });

  const resolvedRubricId = draft.rubricId || matchedRubric?.id || item.rubricId || '';

  return {
    submission: {
      ...item,
      rubricId: resolvedRubricId,
      isGraded: hydratedCriteria.some((r) => r.graded && r.level >= 1),
      criteriaScores: hydratedCriteria,
    },
    rubricId: resolvedRubricId,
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
      { key: 'shortlist' as AdminNavKey, label: 'Shortlist', icon: Bookmark },
      { key: 'employer-requests' as AdminNavKey, label: 'Employers Profile', icon: Users },
      { key: 'candidate-profiles' as AdminNavKey, label: 'Candidate Profiles', icon: UserCheck },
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
  if (sub.status === 'Pending review' && !sub.isGraded) {
    return 0;
  }
  const gradedRows = sub.criteriaScores.filter(
    (row) => row.graded && row.level >= 1,
  );
  if (gradedRows.length === 0) {
    return 0;
  }
  return computeWeightedScore100(
    gradedRows.map((row) => ({
      id: row.id,
      label: row.criterionName,
      score: row.level as ScoreLevel,
      weight: row.weight,
    })),
  );
}

function mapCandidateStatusToReviewStatus(
  status?: string,
): SubmissionReviewStatus {
  switch (status) {
    case 'Released':
      return 'Released';
    case 'Scored':
      return 'Scored';
    case 'Under review':
    case 'In review':
      return 'In review';
    case 'Submitted':
    case 'Completed':
      return 'Pending review';
    default:
      return 'Pending review';
  }
}

function resolveEffectiveSubmissionStatus(
  baseStatus: SubmissionReviewStatus,
  draft?: GradingDraftRecord,
  isReleasedInSnapshot?: boolean,
): SubmissionReviewStatus {
  if (isReleasedInSnapshot) return 'Released';
  if (draft?.status === 'pending_approval') return 'Scored';
  if (draft?.status === 'draft' || draft?.status === 'changes_requested') {
    return 'In review';
  }
  if (draft?.status === 'approved') {
    return baseStatus === 'Released' ? 'Released' : 'Scored';
  }
  return baseStatus === 'Released' ? 'Scored' : baseStatus;
}

function isSubmittedSprint(sub: SubmissionCheckInput): boolean {
  return hasExplicitSubmissionSignal(sub);
}

interface LiveEmployerSyncState {
  snapshot: EmployerAdminSnapshot;
  revision: number;
}

function useLiveEmployerAdminSync(): LiveEmployerSyncState {
  const [state, setState] = useState<LiveEmployerSyncState>(() => ({
    snapshot: readEmployerAdminSnapshot(),
    revision: 0,
  }));

  useEffect(() => {
    const syncNow = () => {
      setState((prev) => ({
        snapshot: readEmployerAdminSnapshot(),
        revision: prev.revision + 1,
      }));
    };

    syncNow();
    const unsubscribe = subscribeEmployerAdminSnapshot(syncNow);

    const onStorage = (event: StorageEvent) => {
      if (!event.key || EMPLOYER_SYNC_STORAGE_WATCH_REGEX.test(event.key)) {
        syncNow();
      }
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onVisibilityOrFocus);
    window.addEventListener(EMPLOYER_SYNC_EVENT, syncNow);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onVisibilityOrFocus);
      window.removeEventListener(EMPLOYER_SYNC_EVENT, syncNow);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, []);

  return state;
}

function useLiveCandidateAdminSync(): {
  snapshot: CandidateAdminSnapshot;
  revision: number;
} {
  const [state, setState] = useState(() => ({
    snapshot: readCandidateAdminSnapshot(),
    revision: 0,
  }));

  useEffect(() => {
    const syncNow = () => {
      setState((prev) => ({
        snapshot: readCandidateAdminSnapshot(),
        revision: prev.revision + 1,
      }));
    };

    syncNow();
    const unsubscribe = subscribeCandidateAdminSnapshot(syncNow);

    const onStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === CANDIDATE_ADMIN_STORAGE_KEY ||
        /candidate|submission|application/i.test(event.key)
      ) {
        syncNow();
      }
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onVisibilityOrFocus);
    window.addEventListener(CANDIDATE_SYNC_EVENT, syncNow);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onVisibilityOrFocus);
      window.removeEventListener(CANDIDATE_SYNC_EVENT, syncNow);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, []);

  return state;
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

function approvalStatusBadge(status?: ApprovalStatus) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
        Vetted &amp; approved
      </span>
    );
  }
  if (status === 'pending_approval') {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
        Pending approval
      </span>
    );
  }
  if (status === 'changes_requested') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-semibold text-rose-700">
        Changes requested
      </span>
    );
  }
  if (status === 'draft') {
    return (
      <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-semibold text-teal-800">
        Draft saved
      </span>
    );
  }
  return null;
}

function formatUpdatedAt(value?: string): string {
  if (!value) return 'Not recorded';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function assessmentStatusPill(status: AssessmentTaskStatus) {
  if (status === 'Published') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
        Published
      </span>
    );
  }
  if (status === 'Draft') {
    return (
      <span className="inline-flex items-center rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-[11px] font-medium text-[#1F53C4]">
        Draft
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700">
      Unpublished
    </span>
  );
}

function AssessmentLibraryView({
  assessments,
  rubrics,
  openings,
  employerJobs,
  employerProfiles,
  localEmployerJobs,
  publishedBriefs,
  onSaveAssessments,
  onOpenRubric,
  onLogActivity,
}: {
  assessments: AssessmentSprintTemplate[];
  rubrics: RubricTemplate[];
  openings: JobOpening[];
  employerJobs: EmployerAdminSnapshot['jobs'];
  employerProfiles: EmployerAdminSnapshot['profiles'];
  localEmployerJobs: EmployerPostedJobRecord[];
  publishedBriefs: PublishedBriefRecord[];
  onSaveAssessments: (next: AssessmentSprintTemplate[]) => void;
  onOpenRubric: (rubricId: string) => void;
  onLogActivity: (event: string, target: string, details: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | AssessmentTaskStatus>(
    'All',
  );
  const [openingFilter, setOpeningFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [banner, setBanner] = useState('');

  const [code, setCode] = useState('BE-04');
  const [title, setTitle] = useState('');
  const [track, setTrack] = useState<AssessmentTrack>('Backend');
  const [difficulty, setDifficulty] = useState<AssessmentDifficulty>('Mid-Level');
  const [durationLabel, setDurationLabel] = useState('30 min');
  const [version, setVersion] = useState('v1.0');
  const [status, setStatus] = useState<AssessmentTaskStatus>('Draft');
  const [passMark, setPassMark] = useState(75);
  const [rubricId, setRubricId] = useState(rubrics[0]?.id ?? '');
  const [summary, setSummary] = useState('');
  const [deliverablesText, setDeliverablesText] = useState('');
  const [linkedJobIds, setLinkedJobIds] = useState<string[]>([]);

  const employerSprintRows = useMemo(() => {
    const profileById = new Map(employerProfiles.map((p) => [p.id, p]));
    const rows: Array<{
      id: string;
      sprintName: string;
      employerName: string;
      roleTitle: string;
      roleTrack: string;
      location: string;
      workType: string;
      compensation: string;
      status: string;
      submissionsCount: number;
      summary: string;
      deliverables: string[];
      rubricItems: Array<{ title: string; weight: string }>;
      source: 'Brief' | 'Employer Job';
    }> = [];

    const seenKeys = new Set<string>();

    for (const brief of publishedBriefs) {
      const sprintName = (brief.sprintName || brief.title || '').trim();
      if (!sprintName) continue;
      const roleTitle = (brief.title || 'Role opening').trim();
      const employerName = (brief.company || 'Partner Employer').trim();
      const key = `${sprintName.toLowerCase()}::${roleTitle.toLowerCase()}::${employerName.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const deliverables =
        brief.instructions && brief.instructions.length > 0
          ? brief.instructions
          : brief.requirements && brief.requirements.length > 0
            ? brief.requirements
            : [];

      const rubricItems = Array.isArray(brief.rubric)
        ? brief.rubric
            .filter((r) => r && (r.title || r.weight))
            .map((r) => ({
              title: (r.title ?? 'Criterion').trim(),
              weight: (r.weight ?? '').trim(),
            }))
        : [];

      rows.push({
        id: brief.id || brief.sprintId || key,
        sprintName,
        employerName,
        roleTitle,
        roleTrack: brief.workType || 'Sprint Brief',
        location: brief.location || 'Remote',
        workType: brief.workType || 'Full-time',
        compensation: brief.compensation || 'Not specified',
        status: 'Published',
        submissionsCount: 0,
        summary: (brief.description || '').trim(),
        deliverables,
        rubricItems,
        source: 'Brief',
      });
    }

    for (const job of employerJobs) {
      const profile = profileById.get(job.employerId);
      const localMatch = localEmployerJobs.find(
        (rec) =>
          (rec.id && rec.id === job.id) ||
          (rec.title &&
            job.title &&
            rec.title.trim().toLowerCase() === job.title.trim().toLowerCase()),
      );
      const sprintName = (
        localMatch?.sprintName ||
        job.roleTrack ||
        job.title ||
        ''
      ).trim();
      const roleTitle = (localMatch?.title || job.title || 'Role opening').trim();
      const employerName = (
        localMatch?.company ||
        profile?.companyName ||
        'Partner Employer'
      ).trim();
      const key = `${sprintName.toLowerCase()}::${roleTitle.toLowerCase()}::${employerName.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      rows.push({
        id: job.id,
        sprintName: sprintName || 'Practical Micro-Sprint',
        employerName,
        roleTitle,
        roleTrack: job.roleTrack || 'Practical Sprint',
        location: localMatch?.location || 'Remote',
        workType: localMatch?.workType || 'Full-time',
        compensation: localMatch?.compensation || 'Not specified',
        status: localMatch?.status || job.status || 'Published',
        submissionsCount: localMatch?.submissionsCount ?? job.submissionCount ?? 0,
        summary: (localMatch?.sprintSummary || '').trim(),
        deliverables: [],
        rubricItems: [],
        source: 'Employer Job',
      });
    }

    return rows;
  }, [employerJobs, employerProfiles, localEmployerJobs, publishedBriefs]);

  const [expandedSprintId, setExpandedSprintId] = useState<string | null>(null);

  const pageSize = 6;

  const postedOpeningOptions = useMemo(
    () =>
      Array.from(new Set(employerSprintRows.map((s) => s.roleTitle))).sort(
        (a, b) => a.localeCompare(b),
      ),
    [employerSprintRows],
  );

  const filteredPostedAssessments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employerSprintRows.filter((sprint) => {
      const normalizedStatus: AssessmentTaskStatus =
        sprint.status.toLowerCase() === 'live' ||
        sprint.status.toLowerCase() === 'published' ||
        sprint.status.toLowerCase() === 'active'
          ? 'Published'
          : sprint.status.toLowerCase() === 'closed'
            ? 'Unpublished'
            : 'Draft';

      const matchesStatus =
        statusFilter === 'All' || normalizedStatus === statusFilter;
      const matchesOpening =
        openingFilter === 'all' || sprint.roleTitle === openingFilter;
      const matchesQuery =
        !q ||
        sprint.sprintName.toLowerCase().includes(q) ||
        sprint.roleTitle.toLowerCase().includes(q) ||
        sprint.employerName.toLowerCase().includes(q) ||
        sprint.location.toLowerCase().includes(q);
      return matchesStatus && matchesOpening && matchesQuery;
    });
  }, [employerSprintRows, search, statusFilter, openingFilter]);

  const totalPostedPages = Math.max(
    1,
    Math.ceil(filteredPostedAssessments.length / pageSize),
  );
  const safePostedPage = Math.min(page, totalPostedPages);
  const pagedPostedAssessments = filteredPostedAssessments.slice(
    (safePostedPage - 1) * pageSize,
    safePostedPage * pageSize,
  );

  function startCreate() {
    setIsCreating(true);
    setEditingId(null);
    setCode(`AS-${String(assessments.length + 1).padStart(2, '0')}`);
    setTitle('');
    setTrack('Backend');
    setDifficulty('Mid-Level');
    setDurationLabel('30 min');
    setVersion('v1.0');
    setStatus('Draft');
    setPassMark(75);
    setRubricId(rubrics[0]?.id ?? '');
    setSummary('');
    setDeliverablesText('Core implementation\nVerification notes');
    setLinkedJobIds(openings[0] ? [openings[0].id] : []);
    setBanner('');
  }

  function toggleLinkedJob(jobId: string) {
    setLinkedJobIds((prev) =>
      prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId],
    );
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setBanner('Please enter an assessment title before saving.');
      return;
    }

    const deliverables = deliverablesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const nextItem: AssessmentSprintTemplate = {
      id: editingId ?? `sprint-${Date.now()}`,
      code: code.trim() || 'AS-01',
      title: cleanTitle,
      track,
      difficulty,
      durationLabel: durationLabel.trim() || '30 min',
      version: version.trim() || 'v1.0',
      status,
      passMark: Math.min(100, Math.max(0, Number(passMark) || 70)),
      rubricId: rubricId || rubrics[0]?.id || '',
      summary: summary.trim(),
      deliverables,
      starterFiles:
        assessments.find((a) => a.id === editingId)?.starterFiles ?? [
          { path: 'src/solution.ts', note: 'Primary candidate deliverable.' },
        ],
      linkedJobIds,
      updatedAt: new Date().toISOString(),
    };

    const nextList = editingId
      ? assessments.map((a) => (a.id === editingId ? nextItem : a))
      : [nextItem, ...assessments];

    onSaveAssessments(nextList);
    setIsCreating(false);
    setEditingId(null);
    setBanner(
      `${editingId ? 'Updated' : 'Created'} "${cleanTitle}" (${nextItem.version} · ${nextItem.status}).`,
    );
    onLogActivity(
      editingId ? 'Assessment version updated' : 'Assessment created',
      `${cleanTitle} · ${nextItem.code}`,
      `${nextItem.version} · ${nextItem.status}`,
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[10px] font-bold tracking-wider text-[#1F53C4] uppercase">
            ASSESSMENT SETUP
          </p>
          <h1 className="mt-0.5 text-2xl font-bold text-[#0F172A]">
            Assessment library
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Manage versioned assessment tasks and link them to job openings.
          </p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#1F53C4] px-5 text-xs font-semibold whitespace-nowrap text-white shadow-2xs hover:bg-[#1944A3]"
        >
          Create assessment
        </button>
      </div>
      {banner && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 shadow-2xs">
          {banner}
        </div>
      )}

      {isCreating && (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A]">
              {editingId ? 'Edit assessment task' : 'Create assessment task'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setEditingId(null);
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
            <label className="block text-xs sm:col-span-3">
              <span className="font-medium text-slate-700">Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. API Rate-Limiter Middleware"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Code</span>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Version</span>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Status</span>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as AssessmentTaskStatus)
                }
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="Draft">Draft</option>
                <option value="Published">Published</option>
                <option value="Unpublished">Unpublished</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Duration</span>
              <input
                type="text"
                value={durationLabel}
                onChange={(e) => setDurationLabel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Track</span>
              <select
                value={track}
                onChange={(e) => setTrack(e.target.value as AssessmentTrack)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="Backend">Backend</option>
                <option value="Frontend">Frontend</option>
                <option value="Full-Stack">Full-Stack</option>
                <option value="UI/UX Design">UI/UX Design</option>
                <option value="Product & Systems">Product &amp; Systems</option>
              </select>
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Pass mark (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={passMark}
                onChange={(e) => setPassMark(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Linked rubric</span>
              <select
                value={rubricId}
                onChange={(e) => setRubricId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                {rubrics.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.version})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Brief summary</span>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">
                Deliverables (one per line)
              </span>
              <textarea
                rows={2}
                value={deliverablesText}
                onChange={(e) => setDeliverablesText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs"
              />
            </label>
          </div>

          {openings.length > 0 && (
            <div>
              <p className="text-xs font-medium text-slate-700">
                Link to job openings
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {openings.map((job) => {
                  const checked = linkedJobIds.includes(job.id);
                  return (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => toggleLinkedJob(job.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                        checked
                          ? 'border-[#1F53C4] bg-[#EEF4FF] text-[#1F53C4]'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {checked ? '✓ ' : ''}
                      {job.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            {rubrics[0] ? (
              <button
                type="button"
                onClick={() => onOpenRubric(rubrics[0].id)}
                className="text-xs font-semibold text-[#1F53C4] hover:underline"
              >
                Open rubrics →
              </button>
            ) : (
              <span />
            )}
            <button
              type="submit"
              className="inline-flex h-9 items-center justify-center rounded-xl bg-[#1F53C4] px-4 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#1944A3]"
            >
              Save assessment
            </button>
          </div>
        </form>
      )}

      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Assessments from posted jobs
            </h2>
            <p className="text-xs text-slate-500">
              Live sprint assessments derived from employer-posted job openings.
            </p>
          </div>
          <span className="text-xs text-slate-400">
            {filteredPostedAssessments.length} records shown
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 px-5 pb-4 sm:grid-cols-12">
          <div className="relative sm:col-span-8">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by job title, sprint name, or employer"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-10 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'All' | AssessmentTaskStatus);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 sm:col-span-2"
          >
            <option value="All">All statuses</option>
            <option value="Published">Published</option>
            <option value="Draft">Draft</option>
            <option value="Unpublished">Unpublished</option>
          </select>
          <select
            aria-label="Filter by opening"
            value={openingFilter}
            onChange={(e) => {
              setOpeningFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 sm:col-span-2"
          >
            <option value="all">All openings</option>
            {postedOpeningOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {pagedPostedAssessments.length === 0 ? (
          <div className="px-5 pb-5">
            <EmptyState
              title="No posted-job assessments found"
              description="Once employers publish job openings with sprints, they will appear in this table."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="px-5 py-3">Assessment / Sprint</th>
                  <th className="px-5 py-3">Posted job opening</th>
                  <th className="px-5 py-3">Details</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedPostedAssessments.map((sprint) => {
                  const isExpanded = expandedSprintId === sprint.id;
                  const normalizedStatus: AssessmentTaskStatus =
                    sprint.status.toLowerCase() === 'live' ||
                    sprint.status.toLowerCase() === 'published' ||
                    sprint.status.toLowerCase() === 'active'
                      ? 'Published'
                      : sprint.status.toLowerCase() === 'closed'
                        ? 'Unpublished'
                        : 'Draft';

                  return (
                    <React.Fragment key={sprint.id}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-[#0F172A]">
                            {sprint.sprintName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {sprint.employerName}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-slate-700">
                          <p className="font-medium text-[#0F172A]">
                            {sprint.roleTitle}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {sprint.location} · {sprint.workType}
                          </p>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-slate-700">
                          {sprint.compensation} · {sprint.submissionsCount}{' '}
                          submissions
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          {assessmentStatusPill(normalizedStatus)}
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSprintId(isExpanded ? null : sprint.id)
                            }
                            className="font-semibold text-[#1F53C4] hover:underline"
                          >
                            {isExpanded ? 'Hide details' : 'View details →'}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/60">
                          <td colSpan={5} className="px-5 py-4">
                            <div className="space-y-3 text-xs">
                              {sprint.summary && (
                                <div>
                                  <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                    Sprint brief &amp; scope
                                  </p>
                                  <p className="mt-1 leading-relaxed text-slate-700">
                                    {sprint.summary}
                                  </p>
                                </div>
                              )}
                              {sprint.deliverables.length > 0 && (
                                <div>
                                  <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                    Deliverables / Instructions
                                  </p>
                                  <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-700">
                                    {sprint.deliverables.map((line, i) => (
                                      <li key={`${sprint.id}-tbl-del-${i}`}>
                                        {line}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              {sprint.rubricItems.length > 0 && (
                                <div>
                                  <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                                    Employer rubric breakdown
                                  </p>
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {sprint.rubricItems.map((item, i) => (
                                      <span
                                        key={`${sprint.id}-tbl-rub-${i}`}
                                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700"
                                      >
                                        {item.title}
                                        {item.weight ? ` · ${item.weight}` : ''}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
          <span>
            Synced live from employer-posted job openings and published sprint
            briefs.
          </span>
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <button
              type="button"
              disabled={safePostedPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="disabled:opacity-40"
            >
              ‹
            </button>
            <span>{safePostedPage}</span>
            <button
              type="button"
              disabled={safePostedPage >= totalPostedPages}
              onClick={() => setPage((p) => Math.min(totalPostedPages, p + 1))}
              className="disabled:opacity-40"
            >
              ›
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function RubricsView({
  rubrics,
  selectedRubricId,
  onSaveRubrics,
  onGradeWithRubric,
  onLogActivity,
}: {
  rubrics: RubricTemplate[];
  selectedRubricId: string | null;
  onSaveRubrics: (next: RubricTemplate[]) => void;
  onGradeWithRubric: (rubricId: string) => void;
  onLogActivity: (event: string, target: string, details: string) => void;
}) {
  const [activeId, setActiveId] = useState<string>(
    selectedRubricId ?? rubrics[0]?.id ?? '',
  );
  const [banner, setBanner] = useState('');

  useEffect(() => {
    if (selectedRubricId) {
      setActiveId(selectedRubricId);
    }
  }, [selectedRubricId]);

  const activeRubric = useMemo(
    () => rubrics.find((r) => r.id === activeId) ?? rubrics[0] ?? null,
    [rubrics, activeId],
  );

  const totalWeight = useMemo(
    () =>
      activeRubric
        ? activeRubric.criteria.reduce(
            (sum, c) => sum + (Number(c.weight) || 0),
            0,
          )
        : 0,
    [activeRubric],
  );

  function updateActive(updater: (current: RubricTemplate) => RubricTemplate) {
    if (!activeRubric) return;
    const next = rubrics.map((r) =>
      r.id === activeRubric.id
        ? { ...updater(r), updatedAt: new Date().toISOString() }
        : r,
    );
    onSaveRubrics(next);
  }

  function handleCreateRubric() {
    const id = `rubric-${Date.now()}`;
    const created: RubricTemplate = {
      id,
      name: 'New Role Rubric',
      roleTrack: 'Full-Stack',
      version: 'v1.0',
      updatedAt: new Date().toISOString(),
      passMark: 75,
      notes: '',
      criteria: [
        {
          id: `crit-${Date.now()}-1`,
          criterionName: 'Core Implementation',
          weight: 60,
          guidance: 'Meets functional requirements reliably.',
          levelDescriptors: {
            1: 'Incomplete or broken.',
            2: 'Partial coverage.',
            3: 'Meets expectations.',
            4: 'Exceeds expectations.',
          },
        },
        {
          id: `crit-${Date.now()}-2`,
          criterionName: 'Code Quality & Notes',
          weight: 40,
          guidance: 'Maintainable structure and clear rationale.',
          levelDescriptors: {
            1: 'Unclear or unverified.',
            2: 'Basic structure.',
            3: 'Clean and documented.',
            4: 'Exemplary craft.',
          },
        },
      ],
    };
    onSaveRubrics([created, ...rubrics]);
    setActiveId(id);
    setBanner('Created a new rubric template.');
    onLogActivity('Rubric created', created.name, created.version);
  }

  function handleAddCriterion() {
    updateActive((r) => ({
      ...r,
      criteria: [
        ...r.criteria,
        {
          id: `crit-${Date.now()}`,
          criterionName: 'New Criterion',
          weight: 0,
          guidance: 'Describe what assessors look for.',
          levelDescriptors: {
            1: 'Insufficient',
            2: 'Developing',
            3: 'Proficient',
            4: 'Exemplary',
          },
        },
      ],
    }));
  }

  function handleSaveSnapshot() {
    if (!activeRubric) return;
    if (totalWeight !== 100) {
      setBanner(
        `Warning: criterion weights currently sum to ${totalWeight}% (recommended: 100%). Saved locally anyway.`,
      );
    } else {
      setBanner(`Saved rubric "${activeRubric.name}" (${activeRubric.version}).`);
    }
    onLogActivity(
      'Rubric saved',
      `${activeRubric.name} · ${activeRubric.version}`,
      `Total weight: ${totalWeight}% · Pass mark: ${activeRubric.passMark}%`,
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
            Rubrics
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Configure weighted scoring criteria, pass marks, and 1–4 level
            descriptors used during submission review.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          {activeRubric && (
            <button
              type="button"
              onClick={() => onGradeWithRubric(activeRubric.id)}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[#1F53C4] bg-[#EEF4FF] px-3.5 text-xs font-semibold whitespace-nowrap text-[#1F53C4] hover:bg-[#DFE9FF]"
            >
              Grade submissions with this rubric →
            </button>
          )}
          <button
            type="button"
            onClick={handleCreateRubric}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#1F53C4] px-4 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#1944A3]"
          >
            + New rubric
          </button>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 shadow-2xs">
          {banner}
        </div>
      )}

      {!activeRubric ? (
        <EmptyState
          title="No rubrics configured"
          description="Create a rubric to define weighted criteria for sprint grading."
          actionLabel="+ New rubric"
          onAction={handleCreateRubric}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <aside className="space-y-2 lg:col-span-4">
            {rubrics.map((r) => {
              const sum = r.criteria.reduce((acc, c) => acc + c.weight, 0);
              const selected = r.id === activeRubric.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setActiveId(r.id);
                    setBanner('');
                  }}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-[#1F53C4] bg-[#EEF4FF]/60'
                      : 'border-slate-200/80 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A]">
                      {r.name}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                      {r.version}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {r.roleTrack} · Pass {r.passMark}% · Weight{' '}
                    <span
                      className={
                        sum === 100
                          ? 'font-semibold text-emerald-700'
                          : 'font-semibold text-amber-700'
                      }
                    >
                      {sum}%
                    </span>
                  </p>
                </button>
              );
            })}
          </aside>

          <section className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs lg:col-span-8">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem]">
                <input
                  type="text"
                  aria-label="Rubric name"
                  value={activeRubric.name}
                  onChange={(e) =>
                    updateActive((r) => ({ ...r, name: e.target.value }))
                  }
                  className="h-9 min-w-0 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-[#0F172A]"
                />
                <input
                  type="text"
                  aria-label="Rubric version"
                  value={activeRubric.version}
                  onChange={(e) =>
                    updateActive((r) => ({ ...r, version: e.target.value }))
                  }
                  className="h-9 min-w-0 rounded-lg border border-slate-200 px-2.5 font-mono text-xs"
                />
                <input
                  type="number"
                  aria-label="Pass mark percentage"
                  min={0}
                  max={100}
                  value={activeRubric.passMark}
                  onChange={(e) =>
                    updateActive((r) => ({
                      ...r,
                      passMark: Number(e.target.value),
                    }))
                  }
                  className="h-9 min-w-0 rounded-lg border border-slate-200 px-2.5 text-xs"
                />
              </div>

              <span
                className={`inline-flex h-9 shrink-0 items-center rounded-full px-3 text-xs font-semibold whitespace-nowrap ${
                  totalWeight === 100
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                Total weight: {totalWeight}%
              </span>
            </div>

            <div className="space-y-3">
              {activeRubric.criteria.map((crit, idx) => (
                <div
                  key={crit.id}
                  className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={crit.criterionName}
                      onChange={(e) =>
                        updateActive((r) => ({
                          ...r,
                          criteria: r.criteria.map((c, i) =>
                            i === idx
                              ? { ...c, criterionName: e.target.value }
                              : c,
                          ),
                        }))
                      }
                      className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold"
                    />
                    <div className="flex shrink-0 items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={crit.weight}
                        onChange={(e) =>
                          updateActive((r) => ({
                            ...r,
                            criteria: r.criteria.map((c, i) =>
                              i === idx
                                ? { ...c, weight: Number(e.target.value) }
                                : c,
                            ),
                          }))
                        }
                        className="h-9 w-20 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                      />
                      <span className="text-xs whitespace-nowrap text-slate-500">
                        %
                      </span>
                      {activeRubric.criteria.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActive((r) => ({
                              ...r,
                              criteria: r.criteria.filter((_, i) => i !== idx),
                            }))
                          }
                          className="ml-1 text-xs font-medium whitespace-nowrap text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={crit.guidance}
                    onChange={(e) =>
                      updateActive((r) => ({
                        ...r,
                        criteria: r.criteria.map((c, i) =>
                          i === idx ? { ...c, guidance: e.target.value } : c,
                        ),
                      }))
                    }
                    placeholder="Assessor guidance..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {([1, 2, 3, 4] as const).map((lvl) => (
                      <label key={lvl} className="block text-[11px]">
                        <span className="font-semibold text-slate-600">
                          Level {lvl} descriptor
                        </span>
                        <input
                          type="text"
                          value={crit.levelDescriptors[lvl]}
                          onChange={(e) =>
                            updateActive((r) => ({
                              ...r,
                              criteria: r.criteria.map((c, i) =>
                                i === idx
                                  ? {
                                      ...c,
                                      levelDescriptors: {
                                        ...c.levelDescriptors,
                                        [lvl]: e.target.value,
                                      },
                                    }
                                  : c,
                              ),
                            }))
                          }
                          className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-xs"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={handleAddCriterion}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50"
              >
                + Add criterion
              </button>
              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="inline-flex h-9 items-center justify-center rounded-lg bg-[#1F53C4] px-4 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#1944A3]"
              >
                Save rubric
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

type ReleaseQueueStatus = 'Not ready' | 'Ready to release' | 'Released';

interface ReleaseQueueRow {
  submissionId: string;
  anonymousId: string;
  candidateName: string;
  openingTitle: string;
  assessmentTitle: string;
  reviewGate: string;
  releaseStatus: ReleaseQueueStatus;
  approvalStatus?: ApprovalStatus;
  submittedBy?: string;
  vettedBy?: string;
  vettingComment?: string;
  score100: number;
  decision: AdminReleaseDecision;
  reportSummary: string;
  releasedAt?: string;
  criteriaBreakdown: Array<{
    criterionId: string;
    criterionName: string;
    score: ScoreLevel;
    weight: number;
    notes: string;
  }>;
}

function ResultsAndReleaseView({
  releasedResults,
  submissions,
  shortlisted,
  drafts,
  currentActor = DEFAULT_ACTOR_NAME,
  onSetVettingDecision,
  onOpenSubmissionInQueue,
  onLogActivity,
}: {
  releasedResults: CandidateAdminSnapshot['releasedResults'];
  submissions: CandidateSubmissionSync[];
  shortlisted: EmployerAdminSnapshot['shortlisted'];
  drafts: Record<string, GradingDraftRecord>;
  currentActor?: string;
  onSetVettingDecision: (
    submissionId: string,
    status: 'approved' | 'changes_requested',
    vettedBy: string,
    vettingComment: string,
  ) => void;
  onOpenSubmissionInQueue: (submissionId: string) => void;
  onLogActivity: (event: string, target: string, details: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReleaseQueueStatus>(
    'all',
  );
  const [openingFilter, setOpeningFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [inspectingRow, setInspectingRow] = useState<ReleaseQueueRow | null>(
    null,
  );
  const [drawerDecision, setDrawerDecision] =
    useState<AdminReleaseDecision>('Passed');
  const [drawerSummary, setDrawerSummary] = useState('');
  const [vettingComment, setVettingComment] = useState('');
  const [banner, setBanner] = useState('');

  const pageSize = 6;

  const queueRows = useMemo<ReleaseQueueRow[]>(() => {
    const releasedMap = new Map(releasedResults.map((r) => [r.submissionId, r]));
    const byId = new Map<string, ReleaseQueueRow>();

    for (const sub of submissions) {
      if (!isSubmittedSprint(sub)) continue;
      const released = releasedMap.get(sub.id);
      const draft = drafts[sub.id];
      const isReleased = Boolean(released) || sub.status === 'Released';
      const approvalStatus = draft?.status;
      const isApproved = approvalStatus === 'approved';
      const score100 = released?.score100 ?? draft?.score100 ?? 0;

      let reviewGate = 'Second score required';
      let releaseStatus: ReleaseQueueStatus = 'Not ready';
      if (isReleased) {
        reviewGate = 'Released & synced';
        releaseStatus = 'Released';
      } else if (isApproved) {
        reviewGate = `Vetted by ${draft?.vettedBy || DEFAULT_VETTING_ACTOR}`;
        releaseStatus = 'Ready to release';
      } else if (approvalStatus === 'pending_approval') {
        reviewGate = 'Pending second-assessor approval';
        releaseStatus = 'Not ready';
      } else if (approvalStatus === 'changes_requested') {
        reviewGate = 'Changes requested by assessor';
        releaseStatus = 'Not ready';
      } else if (approvalStatus === 'draft') {
        reviewGate = 'Draft saved · Submit for approval';
        releaseStatus = 'Not ready';
      }

      byId.set(sub.id, {
        submissionId: sub.id,
        anonymousId: `VS-${sub.candidateId.slice(-4).toUpperCase() || '0001'}`,
        candidateName: sub.candidateName,
        openingTitle: sub.openingTitle || 'Assessment Sprint',
        assessmentTitle: sub.versionLabel || 'Practical Micro-Sprint',
        reviewGate,
        releaseStatus,
        approvalStatus,
        submittedBy: draft?.submittedBy,
        vettedBy: draft?.vettedBy,
        vettingComment: draft?.vettingComment,
        score100,
        decision: released?.decision ?? draft?.decision ?? 'Passed',
        reportSummary:
          released?.reportSummary ??
          draft?.overallFeedback ??
          released?.feedback ??
          '',
        releasedAt: released?.releasedAt,
        criteriaBreakdown: released?.criteriaBreakdown ?? [],
      });
    }

    for (const rel of releasedResults) {
      if (byId.has(rel.submissionId)) continue;
      byId.set(rel.submissionId, {
        submissionId: rel.submissionId,
        anonymousId: `VS-${rel.candidateId.slice(-4).toUpperCase() || '0001'}`,
        candidateName: rel.candidateName,
        openingTitle: rel.openingTitle || 'Assessment Sprint',
        assessmentTitle: 'Rubric Release',
        reviewGate: 'Released & synced',
        releaseStatus: 'Released',
        approvalStatus: 'approved',
        score100: rel.score100,
        decision: rel.decision,
        reportSummary: rel.reportSummary ?? rel.feedback ?? '',
        releasedAt: rel.releasedAt,
        criteriaBreakdown: rel.criteriaBreakdown ?? [],
      });
    }

    for (const row of shortlisted) {
      if (byId.has(row.submissionId)) continue;
      const draft = drafts[row.submissionId];
      const isApproved = draft?.status === 'approved';
      byId.set(row.submissionId, {
        submissionId: row.submissionId,
        anonymousId: 'VS-SYNC',
        candidateName: row.candidateName,
        openingTitle: 'Synced Shortlist',
        assessmentTitle: row.stage || 'Pending submission',
        reviewGate: isApproved
          ? `Vetted by ${draft?.vettedBy || DEFAULT_VETTING_ACTOR}`
          : 'Moderation required',
        releaseStatus: isApproved ? 'Ready to release' : 'Not ready',
        approvalStatus: draft?.status,
        submittedBy: draft?.submittedBy,
        vettedBy: draft?.vettedBy,
        vettingComment: draft?.vettingComment,
        score100: draft?.score100 ?? 0,
        decision: draft?.decision ?? 'Hold',
        reportSummary: draft?.overallFeedback ?? '',
        criteriaBreakdown: [],
      });
    }

    return Array.from(byId.values());
  }, [releasedResults, submissions, shortlisted, drafts]);

  const counts = useMemo(() => {
    let notReady = 0;
    let released = 0;
    let readyToRelease = 0;
    for (const row of queueRows) {
      if (row.releaseStatus === 'Released') released += 1;
      else if (row.releaseStatus === 'Ready to release') readyToRelease += 1;
      else notReady += 1;
    }
    return { notReady, released, readyToRelease };
  }, [queueRows]);

  const openingOptions = useMemo(
    () =>
      Array.from(new Set(queueRows.map((r) => r.openingTitle))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [queueRows],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return queueRows.filter((row) => {
      const matchesStatus =
        statusFilter === 'all' || row.releaseStatus === statusFilter;
      const matchesOpening =
        openingFilter === 'all' || row.openingTitle === openingFilter;
      const matchesSearch =
        !q ||
        row.submissionId.toLowerCase().includes(q) ||
        row.anonymousId.toLowerCase().includes(q) ||
        row.candidateName.toLowerCase().includes(q) ||
        row.openingTitle.toLowerCase().includes(q) ||
        row.assessmentTitle.toLowerCase().includes(q);
      return matchesStatus && matchesOpening && matchesSearch;
    });
  }, [queueRows, searchQuery, statusFilter, openingFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  function openDrawer(row: ReleaseQueueRow) {
    setInspectingRow(row);
    setDrawerDecision(row.decision);
    setDrawerSummary(row.reportSummary);
    setVettingComment(row.vettingComment ?? '');
    setBanner('');
  }

  function handleVet(status: 'approved' | 'changes_requested') {
    if (
      !inspectingRow ||
      inspectingRow.releaseStatus === 'Released' ||
      Boolean(inspectingRow.releasedAt)
    ) {
      return;
    }
    const vetterName =
      currentActor.trim() === (inspectingRow.submittedBy ?? '').trim()
        ? DEFAULT_VETTING_ACTOR
        : currentActor;

    onSetVettingDecision(
      inspectingRow.submissionId,
      status,
      vetterName,
      vettingComment,
    );
    onLogActivity(
      status === 'approved'
        ? 'Second-assessor vetting approved'
        : 'Second-assessor requested changes',
      `${inspectingRow.submissionId} · ${inspectingRow.candidateName}`,
      vettingComment.trim() || `Score ${inspectingRow.score100}/100 · by ${vetterName}`,
    );
    setBanner(
      status === 'approved'
        ? `Approved ${inspectingRow.candidateName}'s score for release (${vetterName}).`
        : `Sent changes requested back to assessor for ${inspectingRow.candidateName}.`,
    );
    setInspectingRow((prev) =>
      prev
        ? {
            ...prev,
            approvalStatus: status,
            releaseStatus:
              status === 'approved' ? 'Ready to release' : 'Not ready',
            reviewGate:
              status === 'approved'
                ? `Vetted by ${vetterName}`
                : 'Changes requested by assessor',
            vettedBy: vetterName,
            vettingComment: vettingComment.trim(),
          }
        : null,
    );
  }

  function handleConfirmRelease(row: ReleaseQueueRow) {
    if (row.approvalStatus !== 'approved') {
      setBanner(
        'Release is blocked until a second assessor approves this score.',
      );
      return;
    }
    const finalSummary =
      drawerSummary.trim() ||
      `Vetted rubric evaluation completed (${row.score100}/100).`;

    publishCandidateReleasedResult({
      submissionId: row.submissionId,
      candidateId: row.anonymousId,
      candidateName: row.candidateName,
      openingTitle: row.openingTitle,
      score100: row.score100,
      decision: drawerDecision,
      reportSummary: finalSummary,
      criteriaBreakdown: row.criteriaBreakdown,
      releasedAt: new Date().toISOString(),
      feedback: finalSummary,
    });

    onLogActivity(
      'Result report released',
      `${row.submissionId} · ${row.candidateName}`,
      `Decision: ${drawerDecision}, score: ${row.score100}/100.`,
    );
    setBanner(
      `Released report for ${row.candidateName} (${row.submissionId}) to Candidate & Employer dashboards.`,
    );
    const releasedTimestamp = new Date().toISOString();
    setInspectingRow((prev) =>
      prev && prev.submissionId === row.submissionId
        ? { ...prev, releaseStatus: 'Released', releasedAt: releasedTimestamp }
        : prev,
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <p className="text-[10px] font-bold tracking-wider text-[#1F53C4] uppercase">
          RESULTS
        </p>
        <h1 className="mt-0.5 text-2xl font-bold text-[#0F172A]">
          Results and release
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Vet submitted scores with a second assessor, then release candidate and
          employer reports with controlled access.
        </p>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: 'Not ready', value: counts.notReady },
          { label: 'Released', value: counts.released },
          { label: 'Ready to release', value: counts.readyToRelease },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200/90 bg-white px-5 py-4 shadow-2xs"
          >
            <p className="text-xs font-medium text-slate-600">{card.label}</p>
            <p className="mt-2 text-2xl font-bold text-[#1F53C4]">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 pb-3">
          <h2 className="text-base font-bold text-[#0F172A]">Results queue</h2>
          <span className="text-xs text-slate-400">
            {filteredRows.length} records shown
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 px-5 pb-4 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by result, report, or anonymous ID"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-10 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter release states"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | ReleaseQueueStatus);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 sm:col-span-3"
          >
            <option value="all">All release states</option>
            <option value="Not ready">Not ready</option>
            <option value="Ready to release">Ready to release</option>
            <option value="Released">Released</option>
          </select>
          <select
            aria-label="Filter openings"
            value={openingFilter}
            onChange={(e) => {
              setOpeningFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 sm:col-span-3"
          >
            <option value="all">All openings</option>
            {openingOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {pagedRows.length === 0 ? (
          <div className="px-5 pb-5">
            <EmptyState
              title="No release records match"
              description="Adjust your search or release-state filters to inspect results."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="px-5 py-3">Submission</th>
                  <th className="px-5 py-3">Job opening/Assessment</th>
                  <th className="px-5 py-3">Review gate</th>
                  <th className="px-5 py-3">Release status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRows.map((row) => (
                  <tr key={row.submissionId} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4 font-semibold whitespace-nowrap text-[#0F172A]">
                      {row.submissionId} · {row.anonymousId}
                    </td>
                    <td className="px-5 py-4 text-slate-700">
                      <p className="font-medium text-[#0F172A]">
                        {row.openingTitle}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.assessmentTitle}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-slate-700">
                      {row.reviewGate}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      {row.releaseStatus === 'Released' ? (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                          Released
                        </span>
                      ) : row.releaseStatus === 'Ready to release' ? (
                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                          Ready to release
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-[#EEF4FF] px-2.5 py-1 text-[11px] font-medium text-[#1F53C4]">
                          Blocked
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDrawer(row)}
                        className="inline-flex items-center gap-1 font-semibold text-[#1F53C4] hover:underline"
                      >
                        <span>
                          {row.releaseStatus === 'Ready to release'
                            ? 'Release report →'
                            : 'View reviews →'}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
          <span>
            Release is blocked while second-assessor vetting or approval is
            outstanding
          </span>
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="disabled:opacity-40"
            >
              ‹
            </button>
            <span>{safePage}</span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="disabled:opacity-40"
            >
              ›
            </button>
          </div>
        </div>
      </section>

      {inspectingRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-[#1F53C4]">
                  {inspectingRow.submissionId} · {inspectingRow.anonymousId}
                </p>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {inspectingRow.candidateName} — {inspectingRow.openingTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  Gate: {inspectingRow.reviewGate} · Score:{' '}
                  <strong>{inspectingRow.score100}/100</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Second-assessor vetting</span>
                </div>
                <textarea
                  rows={2}
                  value={vettingComment}
                  onChange={(e) => setVettingComment(e.target.value)}
                  placeholder="Vetting note for the primary assessor..."
                  className="w-full rounded-lg border border-amber-200 bg-white p-2 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={
                      inspectingRow.releaseStatus === 'Released' ||
                      Boolean(inspectingRow.releasedAt)
                    }
                    onClick={() => handleVet('approved')}
                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Approve score for release
                  </button>
                  <button
                    type="button"
                    disabled={
                      inspectingRow.releaseStatus === 'Released' ||
                      Boolean(inspectingRow.releasedAt)
                    }
                    onClick={() => handleVet('changes_requested')}
                    className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Request changes
                  </button>
                </div>
              </div>

              <label className="block">
                <span className="font-semibold text-slate-700">Decision</span>
                <select
                  value={drawerDecision}
                  onChange={(e) =>
                    setDrawerDecision(e.target.value as AdminReleaseDecision)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <option value="Passed">Passed</option>
                  <option value="Hold">Hold</option>
                  <option value="Not selected">Not selected</option>
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">
                  Release report summary
                </span>
                <textarea
                  rows={3}
                  value={drawerSummary}
                  onChange={(e) => setDrawerSummary(e.target.value)}
                  placeholder="Add final rubric notes for Candidate & Employer..."
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2.5"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const targetId = inspectingRow.submissionId;
                  setInspectingRow(null);
                  onOpenSubmissionInQueue(targetId);
                }}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open in Submissions rubric
              </button>
              <div className="flex gap-2">
                {(() => {
                  const isReportPublished =
                    inspectingRow.releaseStatus === 'Released' ||
                    Boolean(inspectingRow.releasedAt);

                  return (
                    <button
                      type="button"
                      disabled={
                        isReportPublished ||
                        inspectingRow.approvalStatus !== 'approved'
                      }
                      onClick={() => handleConfirmRelease(inspectingRow)}
                      className={
                        isReportPublished
                          ? 'rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 disabled:cursor-not-allowed disabled:opacity-100'
                          : 'rounded-lg bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3] disabled:cursor-not-allowed disabled:opacity-45'
                      }
                    >
                      {isReportPublished ? 'Published' : 'Release report'}
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function buildCandidateDirectory(
  snapshot: CandidateAdminSnapshot,
): CandidateDirectoryEntry[] {
  const map = new Map<string, CandidateDirectoryEntry>();

  for (const sub of snapshot.submissions) {
    const key = (sub.candidateEmail || sub.candidateId || sub.id).toLowerCase();
    const prev = map.get(key);
    const assessments =
      sub.assessmentsTaken && sub.assessmentsTaken.length > 0
        ? sub.assessmentsTaken
        : prev?.assessmentsTaken ?? [];
    const subIds = prev ? [...prev.submissionIds] : [];
    if (!subIds.includes(sub.id)) subIds.push(sub.id);

    const rawProfile = sub.profile as
      | (CandidateProfileSync & {
          updatedAt?: string;
          track?: string;
          role?: string;
        })
      | undefined;

    const resolvedTrack = resolveCandidateTrack(
      rawProfile,
      prev?.roleTrack || sub.openingTitle,
    );

    map.set(key, {
      key,
      candidateId: sub.candidateId,
      name: sub.candidateName,
      email: sub.candidateEmail ?? sub.profile?.email ?? prev?.email,
      location: sub.profile?.location ?? prev?.location,
      roleTrack: resolvedTrack,
      experienceYears: sub.profile?.experienceYears ?? prev?.experienceYears,
      portfolioUrl: sub.profile?.portfolioUrl ?? prev?.portfolioUrl,
      githubUrl: sub.profile?.githubUrl ?? prev?.githubUrl,
      linkedinUrl: sub.profile?.linkedinUrl ?? prev?.linkedinUrl,
      updatedAt:
        rawProfile?.updatedAt ?? sub.workspace?.lastSavedAt ?? prev?.updatedAt,
      submissionsCount: subIds.length,
      assessmentsTaken: assessments,
      submissionIds: subIds,
    });
  }

  for (const app of snapshot.applications) {
    const key = (app.candidateEmail || app.candidateId || app.id).toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        key,
        candidateId: app.candidateId,
        name: app.candidateName,
        email: app.candidateEmail,
        roleTrack: resolveCandidateTrack(undefined, app.jobTitle),
        submissionsCount: 0,
        assessmentsTaken: [],
        submissionIds: [],
      });
    }
  }

  return Array.from(map.values());
}

function CandidateProfileDetailView({
  profile,
  submissions,
  onBack,
  onInspectSubmission,
}: {
  profile: CandidateDirectoryEntry;
  submissions: CandidateSubmissionSync[];
  onBack: () => void;
  onInspectSubmission: (submissionId: string) => void;
}) {
  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back to Candidate Profiles
          </button>
          <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
            {profile.name}
          </h1>
          <p className="mt-1 font-mono text-xs text-slate-400">
            Candidate ID: {profile.candidateId}
          </p>
        </div>
        <div className="flex items-center gap-3 text-center">
          <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-2">
            <p className="text-[10px] font-medium text-slate-400">Submissions</p>
            <p className="text-base font-bold text-[#1F53C4]">
              {profile.submissionsCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-2">
            <p className="text-[10px] font-medium text-slate-400">Assessments</p>
            <p className="text-base font-bold text-[#0B7B71]">
              {profile.assessmentsTaken.length}
            </p>
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
        <h2 className="text-sm font-bold text-[#0F172A]">
          Candidate profile details
        </h2>
        <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <User className="h-3.5 w-3.5" />
              Candidate
            </dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {profile.name || 'Not specified'}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <Mail className="h-3.5 w-3.5" />
              Email
            </dt>
            <dd className="mt-1 break-all font-semibold text-[#0F172A]">
              {profile.email || 'Not provided'}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <BriefcaseBusiness className="h-3.5 w-3.5" />
              Role Track
            </dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {resolveCandidateTrack(
                profile as CandidateProfileSync,
                profile.roleTrack,
              )}
              {profile.experienceYears ? ` · ${profile.experienceYears}` : ''}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <MapPin className="h-3.5 w-3.5" />
              Location
            </dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {profile.location || 'Not specified'}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <Clock className="h-3.5 w-3.5" />
              Last Synced
            </dt>
            <dd className="mt-1 font-medium text-slate-700">
              {formatUpdatedAt(profile.updatedAt)}
            </dd>
          </div>
        </dl>

        {submissions.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              Submitted workspaces ({submissions.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {submissions.map((sub) => {
                const canInspect = isSubmittedSprint(sub);
                if (!canInspect) {
                  return (
                    <span
                      key={sub.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-400"
                    >
                      <span>{sub.openingTitle || sub.id}</span>
                      <span className="text-[10px]">· Not submitted</span>
                    </span>
                  );
                }
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onInspectSubmission(sub.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#1F53C4] hover:text-[#1F53C4]"
                  >
                    <span>{sub.openingTitle || sub.id}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function CandidateProfilesView({
  snapshot,
  onOpenProfile,
}: {
  snapshot: CandidateAdminSnapshot;
  onOpenProfile: (candidateKey: string) => void;
}) {
  const [query, setQuery] = useState('');

  const profiles = useMemo(() => {
    const list = buildCandidateDirectory(snapshot);
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.email ?? '').toLowerCase().includes(q) ||
        (p.roleTrack ?? '').toLowerCase().includes(q) ||
        p.candidateId.toLowerCase().includes(q),
    );
  }, [snapshot, query]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
            Candidate Profiles
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Select a candidate from the list to open their full profile,
            submitted workspaces, and assessment history.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search candidate, email, or track..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:outline-none"
          />
        </div>
      </div>

      {profiles.length === 0 ? (
        <EmptyState
          title="No candidate profiles synced yet"
          description="Candidate profiles and assessment history will appear here once candidates apply or submit sprints."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-400">
                <tr>
                  <th className="px-5 py-3">Candidate</th>
                  <th className="px-5 py-3">Role Track</th>
                  <th className="px-5 py-3 text-right">Submissions</th>
                  <th className="px-5 py-3 text-right">Assessments</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profiles.map((profile) => (
                  <tr
                    key={profile.key}
                    onClick={() => onOpenProfile(profile.key)}
                    className="cursor-pointer hover:bg-slate-50/80"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FF] text-[#1F53C4]">
                          <UserCheck className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0F172A]">
                            {profile.name}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            {profile.email || profile.candidateId}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {profile.roleTrack || 'Not specified'}
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-[#1F53C4]">
                      {profile.submissionsCount}
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-[#0B7B71]">
                      {profile.assessmentsTaken.length}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenProfile(profile.key);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#1F53C4] hover:underline"
                      >
                        <span>View profile</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function CandidateInspectionPanel({ sub }: { sub: SubmissionItem }) {
  const workspace = sub.workspace ?? {};
  const workspaceFiles = useMemo(() => {
    const rawSub = sub as SubmissionItem & {
      files?: ReadonlyArray<WorkspaceFileLike>;
      submittedFiles?: ReadonlyArray<WorkspaceFileLike>;
    };
    const rawWorkspaceFiles = (
      workspace as CandidateWorkspaceSync & {
        files?: ReadonlyArray<WorkspaceFileLike>;
      }
    ).files;

    const candidateFiles =
      (Array.isArray(rawWorkspaceFiles) && rawWorkspaceFiles.length > 0
        ? rawWorkspaceFiles
        : null) ??
      (Array.isArray(rawSub.files) && rawSub.files.length > 0
        ? rawSub.files
        : null) ??
      (Array.isArray(rawSub.submittedFiles) && rawSub.submittedFiles.length > 0
        ? rawSub.submittedFiles
        : null);

    if (candidateFiles) {
      return candidateFiles.map((f, idx) => {
        const text = getWorkspaceFileText(f);
        return {
          path: f.path || f.name || `deliverable_${idx + 1}.ts`,
          content:
            text || '// No source code attached to this file snapshot.',
          summary: f.summary,
        };
      });
    }

    if (sub.artifacts.length > 0) {
      return sub.artifacts.map((art) => ({
        path: art.label,
        content: art.url || `// Artifact: ${art.label} (${art.meta})`,
        summary: art.meta,
      }));
    }

    return [
      {
        path: 'submission.ts',
        content: '// No candidate code files synced for this submission.',
        summary: undefined,
      },
    ];
  }, [workspace, sub]);

  const rawSub = sub as SubmissionItem & {
    answers?: Record<string, unknown>;
    responses?: unknown;
    submittedAnswers?: unknown;
  };
  const sprintNotes =
    sub.summaryNote ||
    (workspace as CandidateWorkspaceSync & { summaryNote?: string; notes?: string })
      .summaryNote ||
    (workspace as CandidateWorkspaceSync & { notes?: string }).notes ||
    '';
  const structuredAnswers =
    rawSub.answers ?? rawSub.responses ?? rawSub.submittedAnswers ?? null;

  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [runnerResult, setRunnerResult] = useState<AdminRunnerResult | null>(
    null,
  );
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    setActiveFileIndex(0);
    setRunnerResult(null);
  }, [sub.id]);

  const activeFile =
    workspaceFiles[Math.min(activeFileIndex, workspaceFiles.length - 1)];

  function handleRunCandidateCode() {
    setIsRunning(true);
    const result = runReadOnlyCandidateWorkspaceChecks(sub, workspaceFiles);
    setRunnerResult(result);
    setIsRunning(false);
  }

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            Submission &amp; Workspace (Read-Only)
          </h3>
          <p className="text-[11px] text-slate-500">
            Inspect the code and deliverables submitted by the candidate.
            Editing is disabled; admins can run the code.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
            <Lock className="h-3.5 w-3.5 text-slate-500" />
            Read-only
          </span>
          <button
            type="button"
            disabled={isRunning}
            onClick={handleRunCandidateCode}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#09645C] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{isRunning ? 'Running...' : 'Run candidate code'}</span>
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-3 text-xs">
        {(sprintNotes || structuredAnswers) && (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
            <p className="font-bold text-[#0F172A]">Candidate sprint response</p>
            {sprintNotes && (
              <p className="mt-1.5 whitespace-pre-wrap text-slate-700">
                {sprintNotes}
              </p>
            )}
            {structuredAnswers && (
              <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-800">
                {JSON.stringify(structuredAnswers, null, 2)}
              </pre>
            )}
          </div>
        )}

        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <FileCode2 className="h-4 w-4 text-[#0B7B71]" />
              <span>Submitted candidate code</span>
            </div>
            <div className="flex max-w-full gap-1.5 overflow-x-auto pb-1">
              {workspaceFiles.map((file, idx) => (
                <button
                  key={`${file.path}-${idx}`}
                  type="button"
                  onClick={() => setActiveFileIndex(idx)}
                  className={`shrink-0 rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    idx === activeFileIndex
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {file.path}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={10}
            readOnly
            aria-label={`Read-only submitted code for ${activeFile.path}`}
            value={activeFile.content}
            className="mt-3 block w-full cursor-not-allowed rounded-lg border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 focus:outline-none"
          />
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <Terminal className="h-4 w-4 text-[#0B7B71]" />
              <span>Code runner output</span>
            </div>
            {runnerResult && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  runnerResult.ok
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {runnerResult.checksPassed}/{runnerResult.checksTotal} checks
                passed · {runnerResult.ranAt}
              </span>
            )}
          </div>

          {!runnerResult ? (
            <p className="mt-2 text-xs text-slate-500">
              Click <strong>Run candidate code</strong> to execute the
              candidate&apos;s submitted code in read-only mode.
            </p>
          ) : (
            <div className="mt-2.5 space-y-1.5 overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px]">
              {runnerResult.logs.map((line, i) => (
                <p key={`log-${i}`} className="text-emerald-300">
                  {line}
                </p>
              ))}
              {runnerResult.errors.map((err, i) => (
                <p
                  key={`err-${i}`}
                  className="flex items-start gap-1.5 text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{err}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function EmployerProfileDetailView({
  profile,
  jobs,
  shortlisted,
  submittedSubmissionIds,
  onBack,
  onSelectJob,
  onSelectSubmission,
}: {
  profile: SyncedEmployerProfile;
  jobs: EmployerAdminSnapshot['jobs'];
  shortlisted: EmployerAdminSnapshot['shortlisted'];
  submittedSubmissionIds: ReadonlySet<string>;
  onBack: () => void;
  onSelectJob?: (jobId: string) => void;
  onSelectSubmission?: (submissionId: string) => void;
}) {
  const locationLabel =
    profile.location || profile.hiringRegions || 'Not specified';

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back to Employers Profile
          </button>
          <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
            {profile.companyName}
          </h1>
          <p className="mt-1 font-mono text-xs text-slate-400">
            Employer ID: {profile.id}
          </p>
        </div>
        <div className="flex items-center gap-3 text-center">
          <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-2">
            <p className="text-[10px] font-medium text-slate-400">Jobs</p>
            <p className="text-base font-bold text-[#1F53C4]">{jobs.length}</p>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-2">
            <p className="text-[10px] font-medium text-slate-400">Shortlisted</p>
            <p className="text-base font-bold text-[#0B7B71]">
              {shortlisted.length}
            </p>
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
        <h2 className="text-sm font-bold text-[#0F172A]">
          Employer profile details
        </h2>
        <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <User className="h-3.5 w-3.5" />
              Hiring Lead
            </dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {profile.contactName || 'Not specified'}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <Mail className="h-3.5 w-3.5" />
              Work Email
            </dt>
            <dd className="mt-1 break-all font-semibold text-[#0F172A]">
              {profile.email || 'Not provided'}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <BriefcaseBusiness className="h-3.5 w-3.5" />
              Industry
            </dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {profile.industry || 'Not specified'}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <MapPin className="h-3.5 w-3.5" />
              Location / Regions
            </dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {locationLabel}
            </dd>
          </div>
          {profile.phone && (
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                <Phone className="h-3.5 w-3.5" />
                Phone
              </dt>
              <dd className="mt-1 font-semibold text-[#0F172A]">
                {profile.phone}
              </dd>
            </div>
          )}
          {profile.website && (
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <dt className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                <Globe className="h-3.5 w-3.5" />
                Website
              </dt>
              <dd className="mt-1 truncate font-semibold text-[#1F53C4]">
                {profile.website}
              </dd>
            </div>
          )}
        </dl>

        {jobs.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              Posted jobs ({jobs.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {jobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => onSelectJob?.(job.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#1F53C4] hover:text-[#1F53C4]"
                >
                  <span>{job.title}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          </div>
        )}

        {shortlisted.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              Shortlisted candidates ({shortlisted.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {shortlisted.map((row) => {
                const canInspect = submittedSubmissionIds.has(row.submissionId);
                if (!onSelectSubmission || !canInspect) {
                  return (
                    <span
                      key={row.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500"
                    >
                      <span>{row.candidateName}</span>
                      <span className="text-[10px] text-slate-400">
                        · {row.stage} · Not submitted
                      </span>
                    </span>
                  );
                }
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => onSelectSubmission(row.submissionId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#1F53C4] hover:text-[#1F53C4]"
                  >
                    <span>{row.candidateName}</span>
                    <span className="text-[10px] text-slate-400">
                      · {row.stage}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function EmployerRequestsView({
  snapshot,
  onOpenProfile,
}: {
  snapshot: EmployerAdminSnapshot;
  onOpenProfile: (employerId: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const profiles = snapshot.profiles as SyncedEmployerProfile[];

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (profile) =>
        profile.companyName.toLowerCase().includes(q) ||
        profile.contactName.toLowerCase().includes(q) ||
        (profile.email ?? '').toLowerCase().includes(q) ||
        (profile.industry ?? '').toLowerCase().includes(q) ||
        (profile.location ?? '').toLowerCase().includes(q),
    );
  }, [profiles, searchQuery]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
            Employers Profile
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Select an employer from the list to open their full profile, posted
            jobs, and shortlisted candidates.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search company, contact, or email..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:outline-none"
          />
        </div>
      </div>

      {filteredProfiles.length === 0 ? (
        <EmptyState
          title="No employer profiles synced yet"
          description="Save a company profile in EmployerDashboard to see it in this list."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-400">
                <tr>
                  <th className="px-5 py-3">Employer</th>
                  <th className="px-5 py-3">Hiring Lead</th>
                  <th className="px-5 py-3 text-right">Jobs</th>
                  <th className="px-5 py-3 text-right">Shortlisted</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProfiles.map((profile) => {
                  const jobCount = snapshot.jobs.filter(
                    (j) => j.employerId === profile.id,
                  ).length;
                  const shortlistedCount = snapshot.shortlisted.filter(
                    (s) => s.employerId === profile.id,
                  ).length;

                  return (
                    <tr
                      key={profile.id}
                      onClick={() => onOpenProfile(profile.id)}
                      className="cursor-pointer hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FF] text-[#1F53C4]">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#0F172A]">
                              {profile.companyName}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">
                              {profile.email || profile.id}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {profile.contactName || 'Not specified'}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-[#1F53C4]">
                        {jobCount}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-[#0B7B71]">
                        {shortlistedCount}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenProfile(profile.id);
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#1F53C4] hover:underline"
                        >
                          <span>View profile</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function EmployerActivityMonitor({
  snapshot,
  submittedSubmissionIds,
  onSelectSubmission,
  onSelectJob,
}: {
  snapshot: EmployerAdminSnapshot;
  submittedSubmissionIds: ReadonlySet<string>;
  onSelectSubmission?: (submissionId: string) => void;
  onSelectJob?: (jobId: string) => void;
}) {
  const [selectedEmployerId, setSelectedEmployerId] = useState<string>('all');

  const filteredJobs = useMemo(
    () =>
      selectedEmployerId === 'all'
        ? snapshot.jobs
        : snapshot.jobs.filter((job) => job.employerId === selectedEmployerId),
    [snapshot.jobs, selectedEmployerId],
  );

  const filteredShortlisted = useMemo(
    () =>
      selectedEmployerId === 'all'
        ? snapshot.shortlisted
        : snapshot.shortlisted.filter(
            (row) => row.employerId === selectedEmployerId,
          ),
    [snapshot.shortlisted, selectedEmployerId],
  );

  const hasAnyData =
    snapshot.jobs.length > 0 || snapshot.shortlisted.length > 0;

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#0F172A]">
            Employer activity (synced)
          </h2>
          <p className="text-xs text-slate-500">
            Posted jobs and shortlisted candidates synced from EmployerDashboard.
          </p>
        </div>

        <select
          aria-label="Filter synced activity by employer"
          value={selectedEmployerId}
          onChange={(e) => setSelectedEmployerId(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="all">All employers ({snapshot.profiles.length})</option>
          {snapshot.profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.companyName}
            </option>
          ))}
        </select>
      </div>

      {!hasAnyData ? (
        <EmptyState
          title="No employer activity synced yet"
          description="Publish a sprint or shortlist a candidate in EmployerDashboard to populate this monitor."
        />
      ) : (
        <>
          <div>
            <h3 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
              Posted jobs ({filteredJobs.length})
            </h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="py-2 pr-3">Role</th>
                    <th className="px-3 py-2">Sprint / Track</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Submissions</th>
                    {onSelectJob && (
                      <th className="py-2 pl-3 text-right">Details</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredJobs.map((job) => (
                    <tr
                      key={job.id}
                      onClick={() => onSelectJob?.(job.id)}
                      className={
                        onSelectJob ? 'cursor-pointer hover:bg-slate-50' : undefined
                      }
                    >
                      <td className="py-2.5 pr-3 font-semibold text-[#0F172A]">
                        {job.title}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {job.roleTrack}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {job.status}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-slate-700">
                        {job.submissionCount}
                      </td>
                      {onSelectJob && (
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectJob(job.id);
                            }}
                            className="font-semibold text-[#1F53C4] hover:underline"
                          >
                            View details →
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
              Shortlisted candidates ({filteredShortlisted.length})
            </h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400">
                    <th className="py-2 pr-3">Candidate</th>
                    <th className="px-3 py-2">Stage</th>
                    <th className="py-2 pl-3 text-right">Scoring</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredShortlisted.map((row) => {
                    const canGrade = submittedSubmissionIds.has(
                      row.submissionId,
                    );
                    return (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-3 font-semibold text-[#0F172A]">
                          {row.candidateName}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {row.stage}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          {!canGrade ? (
                            <span className="text-[11px] text-slate-400">
                              Awaiting submission
                            </span>
                          ) : onSelectSubmission ? (
                            <button
                              type="button"
                              onClick={() =>
                                onSelectSubmission(row.submissionId)
                              }
                              className="font-semibold text-[#1F53C4] hover:underline"
                            >
                              Open rubric →
                            </button>
                          ) : (
                            <Link
                              to={`/admin/score/${row.submissionId}`}
                              className="font-semibold text-[#1F53C4] hover:underline"
                            >
                              Open rubric →
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function SubmissionsView({
  rubrics = [],
  assessments = [],
  initialSubmissions = [],
  syncedShortlisted = [],
  syncedCandidateSubmissions = [],
  releasedSubmissionIds,
  currentActor = DEFAULT_ACTOR_NAME,
  drafts,
  onUpsertDraft,
  selectedSubmissionId = null,
  preferredRubricId = null,
  onClearSelectedSubmission,
  onLogActivity,
}: {
  rubrics?: RubricTemplate[];
  assessments?: AssessmentSprintTemplate[];
  initialSubmissions?: SubmissionItem[];
  syncedShortlisted?: EmployerAdminSnapshot['shortlisted'];
  syncedCandidateSubmissions?: CandidateSubmissionSync[];
  releasedSubmissionIds?: ReadonlySet<string>;
  currentActor?: string;
  drafts: Record<string, GradingDraftRecord>;
  onUpsertDraft: (record: GradingDraftRecord) => void;
  selectedSubmissionId?: string | null;
  preferredRubricId?: string | null;
  onClearSelectedSubmission?: () => void;
  onLogActivity?: (event: string, target: string, details: string) => void;
}) {
  const navigate = useNavigate();
  const { logout } = useAuthSession();

  const [submissions, setSubmissions] =
    useState<SubmissionItem[]>(initialSubmissions);
  const [activeSub, setActiveSub] = useState<SubmissionItem | null>(null);
  const [activeRubricId, setActiveRubricId] = useState<string>('');
  const [pillFilter, setPillFilter] = useState<'All' | SubmissionReviewStatus>(
    'All',
  );
  const [assessmentFilter, setAssessmentFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [isSavingScores, setIsSavingScores] = useState(false);
  const [decision, setDecision] = useState<AdminReleaseDecision>('Passed');
  const [reportSummary, setReportSummary] = useState('');
  const [statusBanner, setStatusBanner] = useState('');
  const lastAutoOpenedIdRef = useRef<string | null>(null);

  const allSubmissions = useMemo(() => {
    const byId = new Map<string, SubmissionItem>();
    for (const sub of submissions) {
      byId.set(sub.id, sub);
    }

    for (const cSub of syncedCandidateSubmissions) {
      if (!isSubmittedSprint(cSub)) continue;
      const rawSub = cSub as CandidateSubmissionSync & {
        submittedAt?: string;
        createdAt?: string;
      };
      const draft = drafts[cSub.id];
      const mappedStatus = mapCandidateStatusToReviewStatus(cSub.status);
      const existing = byId.get(cSub.id);
      const isReleased =
        Boolean(releasedSubmissionIds?.has(cSub.id)) ||
        existing?.status === 'Released' ||
        cSub.status === 'Released';
      const resolvedStatus = resolveEffectiveSubmissionStatus(
        mappedStatus,
        draft,
        isReleased,
      );
      byId.set(cSub.id, {
        id: cSub.id,
        candidateId: cSub.candidateId,
        candidateName: cSub.candidateName,
        candidateEmail: cSub.candidateEmail ?? existing?.candidateEmail,
        openingTitle: cSub.openingTitle,
        jobId: cSub.jobId ?? existing?.jobId,
        rubricId: existing?.rubricId,
        versionLabel: cSub.versionLabel,
        submittedAt:
          rawSub.submittedAt ??
          cSub.workspace?.lastSavedAt ??
          rawSub.createdAt ??
          existing?.submittedAt,
        status: resolvedStatus,
        isGraded:
          existing?.isGraded ??
          (resolvedStatus === 'Scored' || resolvedStatus === 'Released'),
        artifacts: cSub.artifacts,
        criteriaScores: existing?.criteriaScores ?? [],
        summaryNote: cSub.summaryNote,
        profile: cSub.profile,
        workspace: cSub.workspace,
        assessmentsTaken: cSub.assessmentsTaken,
      });
    }

    for (const row of syncedShortlisted) {
      const extra = row as typeof row & {
        candidateId?: string;
        jobTitle?: string;
        roleTitle?: string;
      };
      const nextTitle =
        extra.jobTitle ?? extra.roleTitle ?? 'Synced Employer Shortlist';
      const nextVersion = row.stage || 'Shortlisted';
      const existing = byId.get(row.submissionId);
      if (existing) {
        byId.set(row.submissionId, {
          ...existing,
          candidateName: row.candidateName || existing.candidateName,
          openingTitle: existing.openingTitle || nextTitle,
          versionLabel:
            existing.status === 'Pending review' || existing.status === 'In review'
              ? nextVersion
              : existing.versionLabel,
        });
      }
    }

    return Array.from(byId.values()).filter(isSubmittedSprint);
  }, [
    submissions,
    syncedShortlisted,
    syncedCandidateSubmissions,
    releasedSubmissionIds,
    drafts,
  ]);

  const assessmentOptions = useMemo(() => {
    const titles = new Set<string>();
    for (const sub of allSubmissions) {
      if (sub.openingTitle) titles.add(sub.openingTitle);
    }
    return Array.from(titles).sort((a, b) => a.localeCompare(b));
  }, [allSubmissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSubmissions.filter((sub) => {
      const matchesPill = pillFilter === 'All' || sub.status === pillFilter;
      const matchesAssessment =
        assessmentFilter === 'all' || sub.openingTitle === assessmentFilter;
      const subDateKey = toIsoDateKey(
        sub.submittedAt ?? sub.workspace?.lastSavedAt,
      );
      const matchesDate = !dateFilter || subDateKey === dateFilter;
      const matchesSearch =
        !q ||
        sub.id.toLowerCase().includes(q) ||
        sub.candidateId.toLowerCase().includes(q) ||
        sub.candidateName.toLowerCase().includes(q) ||
        sub.openingTitle.toLowerCase().includes(q);
      return matchesPill && matchesAssessment && matchesDate && matchesSearch;
    });
  }, [allSubmissions, pillFilter, assessmentFilter, dateFilter, searchQuery]);

  const hasActiveFilters =
    pillFilter !== 'All' ||
    assessmentFilter !== 'all' ||
    dateFilter.length > 0 ||
    searchQuery.trim().length > 0;

  function resetSubmissionFilters() {
    setPillFilter('All');
    setAssessmentFilter('all');
    setDateFilter('');
    setSearchQuery('');
  }

  async function handleLoadAiSuggestions(targetSub: SubmissionItem) {
    if (targetSub.criteriaScores.length === 0) return;
    setIsLoadingAi(true);
    setAiError(null);
    setAiNotice(null);
    try {
      const result = await fetchReviewHelperSuggestions({
        assignment_id: targetSub.openingTitle,
        submission_id: targetSub.id,
        version_id: targetSub.versionLabel,
        content_excerpt: targetSub.artifacts
          .map((a) => `${a.label} (${a.meta})`)
          .join('\n'),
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
            const normalized: NormalizedCriterionSuggestion | undefined =
              result.suggestions[row.id];
            if (!normalized) return row;
            return {
              ...row,
              aiSuggestion: {
                suggestedLevel: normalized.suggestedLevel,
                checklist: normalized.checklist,
                reason: normalized.reason,
                confidence: normalizeConfidence(
                  normalized.confidence,
                  row.aiSuggestion.confidence,
                ),
              },
            };
          }),
        };
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (isMissingRouteError(msg)) {
        setAiNotice(
          'Review helper endpoint is not deployed yet; using rubric-seeded baseline suggestions.',
        );
      } else {
        setAiError(msg || 'Unable to load AI suggestions right now.');
      }
    } finally {
      setIsLoadingAi(false);
    }
  }

  function openSubmission(item: SubmissionItem) {
    if (!isSubmittedSprint(item)) {
      setStatusBanner(
        `${item.candidateName || item.candidateId} has not completed or submitted this sprint yet — grading stays locked until submission.`,
      );
      return;
    }

    const draft = drafts[item.id];
    const { submission: seededItem, rubricId: resolvedRubricId } =
      buildHydratedSubmission(
        item,
        drafts,
        rubrics,
        assessments,
        preferredRubricId,
      );

    lastAutoOpenedIdRef.current = item.id;
    setActiveRubricId(resolvedRubricId);
    setActiveSub(seededItem);
    setDecision(draft?.decision ?? 'Passed');
    setReportSummary(draft?.overallFeedback ?? '');
    setStatusBanner('');
    void handleLoadAiSuggestions(seededItem);
  }

  useEffect(() => {
    if (!selectedSubmissionId) {
      lastAutoOpenedIdRef.current = null;
      return;
    }
    if (lastAutoOpenedIdRef.current === selectedSubmissionId) return;

    const match = allSubmissions.find((s) => s.id === selectedSubmissionId);
    if (!match) {
      lastAutoOpenedIdRef.current = null;
      onClearSelectedSubmission?.();
      return;
    }

    if (!isSubmittedSprint(match)) {
      lastAutoOpenedIdRef.current = null;
      setStatusBanner(
        `${match.candidateName || match.candidateId} has not completed or submitted this sprint yet — grading stays locked until submission.`,
      );
      onClearSelectedSubmission?.();
      return;
    }

    const draft = drafts[match.id];
    const { submission: seededMatch, rubricId: resolvedRubricId } =
      buildHydratedSubmission(
        match,
        drafts,
        rubrics,
        assessments,
        preferredRubricId,
      );

    lastAutoOpenedIdRef.current = match.id;
    setActiveRubricId(resolvedRubricId);
    setActiveSub(seededMatch);
    setDecision(draft?.decision ?? 'Passed');
    setReportSummary(draft?.overallFeedback ?? '');
    setStatusBanner('');
    void handleLoadAiSuggestions(seededMatch);
  }, [
    selectedSubmissionId,
    preferredRubricId,
    rubrics,
    assessments,
    allSubmissions,
    drafts,
    onClearSelectedSubmission,
  ]);

  function handleSwitchRubric(nextRubricId: string) {
    if (!activeSub) return;
    const nextRubric = rubrics.find((r) => r.id === nextRubricId);
    if (!nextRubric) return;

    const hasGraded = activeSub.criteriaScores.some(
      (r) => r.graded || r.level > 0,
    );
    if (
      hasGraded &&
      !window.confirm(
        `Switch to "${nextRubric.name}" (${nextRubric.version})? Existing scores will be reset to match the new criteria.`,
      )
    ) {
      return;
    }

    const nextSub: SubmissionItem = {
      ...activeSub,
      rubricId: nextRubric.id,
      criteriaScores: buildCriteriaFromRubric(nextRubric),
    };
    setActiveRubricId(nextRubric.id);
    setActiveSub(nextSub);
    setSubmissions((prev) => {
      const exists = prev.some((s) => s.id === nextSub.id);
      return exists
        ? prev.map((s) => (s.id === nextSub.id ? nextSub : s))
        : [nextSub, ...prev];
    });
    onLogActivity?.(
      'Rubric switched',
      `${nextSub.id} · ${nextSub.candidateName}`,
      `Applied ${nextRubric.name} (${nextRubric.version})`,
    );
  }

  const activeRubric = useMemo(() => {
    if (!activeSub) return null;
    if (activeRubricId) {
      const found = rubrics.find((r) => r.id === activeRubricId);
      if (found) return found;
    }
    return resolveRubricForSubmission(activeSub, rubrics, assessments);
  }, [activeSub, activeRubricId, rubrics, assessments]);

  const activeDraft = activeSub ? drafts[activeSub.id] : undefined;
  const isApprovedForPublish = activeDraft?.status === 'approved';
  const isActiveReleased = Boolean(
    activeSub &&
      (activeSub.status === 'Released' ||
        releasedSubmissionIds?.has(activeSub.id)),
  );
  const activeWeightedScore = activeSub
    ? getSubmissionWeightedScore(activeSub)
    : 0;
  const activePassMark = activeRubric?.passMark ?? 70;

  function handleSelectCriterionLevel(criterionId: string, level: ScoreLevel) {
    if (isActiveReleased) return;
    setActiveSub((prev) =>
      prev
        ? {
            ...prev,
            isGraded: true,
            criteriaScores: prev.criteriaScores.map((row) =>
              row.id === criterionId ? { ...row, level, graded: true } : row,
            ),
          }
        : prev,
    );
  }

  function handleApplyAiSuggestion(criterionId: string) {
    if (isActiveReleased) return;
    setActiveSub((prev) =>
      prev
        ? {
            ...prev,
            isGraded: true,
            criteriaScores: prev.criteriaScores.map((row) =>
              row.id === criterionId
                ? {
                    ...row,
                    level: row.aiSuggestion.suggestedLevel,
                    graded: true,
                  }
                : row,
            ),
          }
        : prev,
    );
  }

  function handleCriterionNotesChange(criterionId: string, notes: string) {
    if (isActiveReleased) return;
    setActiveSub((prev) =>
      prev
        ? {
            ...prev,
            criteriaScores: prev.criteriaScores.map((row) =>
              row.id === criterionId ? { ...row, notes } : row,
            ),
          }
        : prev,
    );
  }

  function persistDraftRecord(
    sub: SubmissionItem,
    approvalStatus: 'draft' | 'pending_approval',
    weightedScore: number,
  ) {
    const existing = drafts[sub.id];
    const scoresMap: Record<string, CriterionScoreLevel> = {};
    const notesMap: Record<string, string> = {};
    for (const row of sub.criteriaScores) {
      scoresMap[row.id] = row.graded ? row.level : 0;
      notesMap[row.id] = row.notes;
    }

    const nowIso = new Date().toISOString();
    onUpsertDraft({
      submissionId: sub.id,
      candidateId: sub.candidateId,
      candidateName: sub.candidateName,
      openingTitle: sub.openingTitle,
      rubricId: activeRubric?.id ?? sub.rubricId ?? '',
      scores: scoresMap,
      notes: notesMap,
      overallFeedback: reportSummary.trim(),
      decision,
      score100: weightedScore,
      status:
        existing?.status === 'approved' && approvalStatus === 'draft'
          ? 'approved'
          : approvalStatus,
      updatedAt: nowIso,
      submittedForApprovalAt:
        approvalStatus === 'pending_approval'
          ? nowIso
          : existing?.submittedForApprovalAt,
      submittedBy:
        approvalStatus === 'pending_approval'
          ? currentActor
          : existing?.submittedBy,
      vettedBy: existing?.vettedBy,
      vettedAt: existing?.vettedAt,
      vettingComment: existing?.vettingComment,
    });
  }

  async function handleSaveOrSubmitForApproval(
    mode: 'draft' | 'pending_approval',
    endpoint = '/api/v1/submissions/criterion-scores',
  ) {
    if (!activeSub) return;
    setIsSavingScores(true);
    setStatusBanner('');

    const nextReviewStatus: SubmissionReviewStatus =
      mode === 'draft' ? 'In review' : 'Scored';
    const reviewedAt = new Date().toISOString();
    const individualCriterionScores: IndividualCriterionScoreRecord[] =
      activeSub.criteriaScores.map((row) => ({
        submission_id: activeSub.id,
        candidate_id: activeSub.candidateId,
        criterion_id: row.id,
        criterion_name: row.criterionName,
        score: row.graded && row.level >= 1 ? row.level : 0,
        graded: row.graded,
        weight: row.weight,
        notes: row.notes,
        reviewed_at: reviewedAt,
      }));
    const weightedScore = getSubmissionWeightedScore(activeSub);

    persistDraftRecord(activeSub, mode, weightedScore);

    try {
      const response = await adminRequest(
        endpoint,
        {
          method: 'PUT',
          body: JSON.stringify({
            submission_id: activeSub.id,
            candidate_id: activeSub.candidateId,
            rubric_id: activeRubric?.id ?? activeSub.rubricId ?? null,
            rubric_version: activeRubric?.version ?? null,
            status: nextReviewStatus,
            approval_status: mode,
            weighted_score_100: weightedScore,
            decision,
            report_summary: reportSummary.trim(),
            individual_criterion_scores: individualCriterionScores,
          }),
        },
        navigate,
        logout,
      );

      if (response.status === 401) return;
      if (!response.ok && !isMissingRouteError(response.statusText)) {
        const errText = await response.text().catch(() => '');
        throw new Error(
          `Backend sync returned ${response.status}: ${errText || response.statusText}`,
        );
      }
    } catch {
      // Local draft & vetting queue remain persisted even if backend endpoint is offline
    }

    const updated: SubmissionItem = {
      ...activeSub,
      rubricId: activeRubric?.id ?? activeSub.rubricId,
      status:
        activeSub.status === 'Released' ? 'Released' : nextReviewStatus,
      isGraded: true,
    };
    setSubmissions((prev) => {
      const exists = prev.some((s) => s.id === updated.id);
      return exists
        ? prev.map((s) => (s.id === updated.id ? updated : s))
        : [updated, ...prev];
    });
    setActiveSub(updated);
    setStatusBanner(
      mode === 'draft'
        ? `Draft saved (${weightedScore}/100) for ${updated.candidateName}. Saved to your grading drafts.`
        : `Submitted ${weightedScore}/100 for second-assessor approval. Another assessor must vet before publishing.`,
    );
    onLogActivity?.(
      mode === 'draft'
        ? 'Grading draft saved'
        : 'Score submitted for approval',
      `${updated.id} · ${updated.candidateName}`,
      `Weighted score ${weightedScore}/100 · ${mode}`,
    );
    setIsSavingScores(false);
  }

  function handlePublishReportToDashboards(sub: SubmissionItem) {
    if (!isApprovedForPublish) {
      setStatusBanner(
        'Cannot publish yet: another assessor must vet and approve this score in Results and Release first.',
      );
      return;
    }

    const score100 = getSubmissionWeightedScore(sub);
    const trimmedReport = reportSummary.trim();
    const matchedRubric =
      rubrics.find((r) => r.id === (activeRubricId || sub.rubricId)) ??
      resolveRubricForSubmission(sub, rubrics, assessments);
    const passMark = matchedRubric?.passMark ?? 70;
    const rubricTag = matchedRubric
      ? `${matchedRubric.name} (${matchedRubric.version}, pass ${passMark}%)`
      : `Default rubric (pass ${passMark}%)`;

    publishCandidateReleasedResult({
      submissionId: sub.id,
      candidateId: sub.candidateId,
      candidateName: sub.candidateName,
      openingTitle: sub.openingTitle,
      score100,
      decision,
      reportSummary:
        trimmedReport ||
        `Vetted rubric evaluation completed (${score100}/100 vs ${passMark}% pass mark · ${rubricTag}).`,
      criteriaBreakdown: sub.criteriaScores.map((row) => ({
        criterionId: row.id,
        criterionName: row.criterionName,
        score: (row.graded && row.level >= 1 ? row.level : 1) as ScoreLevel,
        weight: row.weight,
        notes: row.notes,
      })),
      releasedAt: new Date().toISOString(),
      feedback: trimmedReport || undefined,
    });

    const updated: SubmissionItem = {
      ...sub,
      rubricId: matchedRubric?.id ?? sub.rubricId,
      status: 'Released',
      isGraded: true,
    };
    setSubmissions((prev) => {
      const exists = prev.some((s) => s.id === updated.id);
      return exists
        ? prev.map((s) => (s.id === updated.id ? updated : s))
        : [updated, ...prev];
    });
    setActiveSub(updated);
    setStatusBanner(
      `Published vetted rubric score (${score100}/100 · ${rubricTag}) for ${sub.candidateName} to Candidate & Employer dashboards.`,
    );
    onLogActivity?.(
      'Admin rubric report released',
      `${sub.id} · ${sub.candidateName}`,
      `Decision: ${decision}, score: ${score100}/100, ${rubricTag}.`,
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
          Submissions
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Inspect submitted workspaces in read-only mode, save drafts, submit for
          second-assessor approval, and publish vetted reports.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {SUBMISSION_FILTER_PILLS.map((pill) => (
          <button
            key={pill}
            type="button"
            onClick={() => setPillFilter(pill)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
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
                  lastAutoOpenedIdRef.current = null;
                  setActiveSub(null);
                  setAiError(null);
                  setAiNotice(null);
                  onClearSelectedSubmission?.();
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
              {rubrics.length > 0 && (
                <select
                  aria-label="Select rubric for submission"
                  value={activeRubric?.id ?? ''}
                  onChange={(e) => handleSwitchRubric(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                >
                  {rubrics.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.version} · {r.passMark}% pass)
                    </option>
                  ))}
                </select>
              )}
              <span className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F172A]">
                Weighted Score: {activeWeightedScore} / 100 · Pass{' '}
                {activePassMark}%
              </span>
              {approvalStatusBadge(activeDraft?.status)}
              {submissionStatusBadge(activeSub.status)}
              <button
                type="button"
                disabled={isLoadingAi}
                onClick={() => void handleLoadAiSuggestions(activeSub)}
                className="rounded-lg border border-[#1F53C4]/30 bg-[#EEF4FF] px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-[#1F53C4] disabled:opacity-60"
              >
                {isLoadingAi ? 'Refreshing AI...' : 'Refresh AI suggestions'}
              </button>
            </div>
          </div>

          <CandidateInspectionPanel sub={activeSub} />

          {aiError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
              {aiError}
            </div>
          )}

          {aiNotice && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
              {aiNotice}
            </div>
          )}

          {activeSub.criteriaScores.map((row) => (
            <div
              key={row.id}
              className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {row.criterionName}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      ({row.weight}%)
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600">{row.guidance}</p>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
                  {([1, 2, 3, 4] as const).map((lvl) => {
                    const isSelected = row.graded && row.level === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={isActiveReleased}
                        onClick={() => handleSelectCriterionLevel(row.id, lvl)}
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap sm:py-1 ${
                          isSelected
                            ? 'border-[#0B7B71] bg-[#0B7B71] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {SCORE_LABELS[lvl]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">
                    Advisory AI Suggestion:{' '}
                    {SCORE_LABELS[row.aiSuggestion.suggestedLevel]} (
                    {row.aiSuggestion.confidence} confidence)
                  </span>
                  <button
                    type="button"
                    disabled={isActiveReleased}
                    onClick={() => handleApplyAiSuggestion(row.id)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-slate-800 hover:bg-slate-100"
                  >
                    Apply suggestion
                  </button>
                </div>
                <p className="mt-1 text-slate-600">{row.aiSuggestion.reason}</p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Assessor notes
                </label>
                <textarea
                  rows={2}
                  value={row.notes}
                  readOnly={isActiveReleased}
                  disabled={isActiveReleased}
                  onChange={(e) =>
                    handleCriterionNotesChange(row.id, e.target.value)
                  }
                  placeholder="Add reviewer notes for this criterion..."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900"
                />
              </div>
            </div>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">
              {activeDraft?.status === 'approved'
                ? `Vetted & approved by ${activeDraft.vettedBy || DEFAULT_VETTING_ACTOR} — ready to publish.`
                : activeDraft?.status === 'pending_approval'
                  ? 'Awaiting second-assessor vetting in Results and Release.'
                  : activeDraft?.status === 'changes_requested'
                    ? `Changes requested: ${activeDraft.vettingComment || 'Revise scores/notes.'}`
                    : 'Drafts save locally; second-assessor approval is required before publishing.'}
            </p>

            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
              <button
                type="button"
                disabled={isSavingScores || isActiveReleased}
                onClick={() => void handleSaveOrSubmitForApproval('draft')}
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] px-4 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#0D655E] disabled:opacity-60"
              >
                {isSavingScores ? 'Saving...' : 'Save draft'}
              </button>
              <button
                type="button"
                disabled={isSavingScores || isActiveReleased}
                onClick={() =>
                  void handleSaveOrSubmitForApproval('pending_approval')
                }
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-[#1F53C4] bg-white px-4 text-xs font-semibold whitespace-nowrap text-[#1F53C4] hover:bg-[#EEF4FF] disabled:opacity-60"
              >
                {isSavingScores ? 'Submitting...' : 'Submit for approval'}
              </button>
              {isApprovedForPublish && !isActiveReleased && (
                <button
                  type="button"
                  onClick={() => handlePublishReportToDashboards(activeSub)}
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-[#1F53C4] px-4 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#1944A3]"
                >
                  Publish report
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between px-4 pt-4 pb-3 sm:px-5 sm:pt-5 sm:pb-4">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Submissions queue
            </h2>
            <span className="text-[11px] text-slate-400">
              {filteredSubmissions.length} of {allSubmissions.length} submitted
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 px-4 pb-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, candidate, or role..."
                className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by assessment"
              value={assessmentFilter}
              onChange={(e) => setAssessmentFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#1F53C4] focus:outline-none"
            >
              <option value="all">All assessments</option>
              {assessmentOptions.map((title) => (
                <option key={title} value={title}>
                  {title}
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label="Filter submissions by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#1F53C4] focus:outline-none"
            />

            <div className="flex items-center justify-end gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetSubmissionFilters}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="px-4 pb-5 sm:px-5">
              <EmptyState
                title={
                  hasActiveFilters
                    ? 'No matching submissions'
                    : 'No submitted sprints yet'
                }
                description={
                  hasActiveFilters
                    ? 'Try clearing or adjusting your status, assessment, or date filters.'
                    : 'Candidates who have not completed or submitted their sprint are hidden from grading. Submitted sprints will appear here.'
                }
                actionLabel={hasActiveFilters ? 'Reset filters' : undefined}
                onAction={hasActiveFilters ? resetSubmissionFilters : undefined}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Submission / Candidate</th>
                    <th className="px-5 py-3">Assessment</th>
                    <th className="px-5 py-3">Draft / Vetting</th>
                    <th className="px-5 py-3">Score</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubmissions.map((sub) => {
                    const draft = drafts[sub.id];
                    const displayScore =
                      draft?.score100 ?? getSubmissionWeightedScore(sub);
                    const isReleased =
                      Boolean(releasedSubmissionIds?.has(sub.id)) ||
                      sub.status === 'Released';
                    const displayStatus = resolveEffectiveSubmissionStatus(
                      sub.status,
                      draft,
                      isReleased,
                    );
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#0F172A]">
                            {sub.id}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {sub.candidateName || sub.candidateId}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700">
                          {sub.openingTitle}
                        </td>
                        <td className="px-5 py-3.5">
                          {approvalStatusBadge(draft?.status) ?? (
                            <span className="text-[11px] text-slate-400">
                              Not started
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                          {displayScore}/100
                        </td>
                        <td className="px-5 py-3.5">
                          {submissionStatusBadge(displayStatus)}
                        </td>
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const DEFAULT_ADMIN_USERS: AdminRoleUser[] = [
  {
    id: 'USR-01',
    name: 'Lead Assessor',
    email: 'admin@vettedsprint.com',
    role: 'Super Admin',
    status: 'Active',
    lastActive: 'Just now',
    permissions: ['Assessments', 'Rubrics', 'Vetting', 'Release', 'Roles'],
  },
  {
    id: 'USR-02',
    name: 'Senior Assessor (Vetting)',
    email: 'vetting@vettedsprint.com',
    role: 'Second Assessor',
    status: 'Active',
    lastActive: '18 mins ago',
    permissions: ['Submissions', 'Vetting', 'Release'],
  },
  {
    id: 'USR-03',
    name: 'Frontend Rubric Reviewer',
    email: 'frontend.review@vettedsprint.com',
    role: 'Lead Assessor',
    status: 'Active',
    lastActive: '2 hrs ago',
    permissions: ['Assessments', 'Rubrics', 'Submissions'],
  },
  {
    id: 'USR-04',
    name: 'Ops Observer',
    email: 'ops@vettedsprint.com',
    role: 'Reviewer',
    status: 'Invited',
    lastActive: 'Pending invite',
    permissions: ['Overview', 'Activity log'],
  },
];

function UsersAndRolesView({
  users,
  onSaveUsers,
  onLogActivity,
}: {
  users: AdminRoleUser[];
  onSaveUsers: (next: AdminRoleUser[]) => void;
  onLogActivity: (event: string, target: string, details: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminRoleUser['role']>('Lead Assessor');
  const [banner, setBanner] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q),
    );
  }, [users, query]);

  function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    const newUser: AdminRoleUser = {
      id: `USR-${String(users.length + 1).padStart(2, '0')}`,
      name: name.trim() || cleanEmail.split('@')[0],
      email: cleanEmail,
      role,
      status: 'Invited',
      lastActive: 'Invite sent',
      permissions:
        role === 'Super Admin'
          ? ['Assessments', 'Rubrics', 'Vetting', 'Release', 'Roles']
          : role === 'Second Assessor'
            ? ['Submissions', 'Vetting', 'Release']
            : role === 'Lead Assessor'
              ? ['Assessments', 'Rubrics', 'Submissions']
              : ['Overview', 'Activity log'],
    };
    onSaveUsers([newUser, ...users]);
    setName('');
    setEmail('');
    setInviteOpen(false);
    setBanner(`Invited ${newUser.email} as ${newUser.role}.`);
    onLogActivity('Admin user invited', newUser.email, `Role: ${newUser.role}`);
  }

  function handleRoleChange(userId: string, nextRole: AdminRoleUser['role']) {
    const target = users.find((u) => u.id === userId);
    onSaveUsers(
      users.map((u) => (u.id === userId ? { ...u, role: nextRole } : u)),
    );
    if (target) {
      setBanner(`Updated ${target.name}'s role to ${nextRole}.`);
      onLogActivity('Admin role changed', target.email, `New role: ${nextRole}`);
    }
  }

  function handleToggleStatus(userId: string) {
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    const nextStatus: AdminRoleUser['status'] =
      target.status === 'Suspended' ? 'Active' : 'Suspended';
    onSaveUsers(
      users.map((u) => (u.id === userId ? { ...u, status: nextStatus } : u)),
    );
    setBanner(`${target.name} is now ${nextStatus}.`);
    onLogActivity(
      nextStatus === 'Suspended' ? 'Admin access suspended' : 'Admin access restored',
      target.email,
      `Status: ${nextStatus}`,
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[10px] font-bold tracking-wider text-[#1F53C4] uppercase">
            GOVERNANCE
          </p>
          <h1 className="mt-0.5 text-2xl font-bold text-[#0F172A]">
            Users and roles
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Manage assessor accounts, second-assessor vetting permissions, and
            workspace access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen((v) => !v)}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#1F53C4] px-5 text-xs font-semibold whitespace-nowrap text-white hover:bg-[#1944A3]"
        >
          Invite member
        </button>
      </div>

      {banner && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 shadow-2xs">
          {banner}
        </div>
      )}

      {inviteOpen && (
        <form
          onSubmit={handleInvite}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:grid-cols-4"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="work@vettedsprint.com"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AdminRoleUser['role'])}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="Super Admin">Super Admin</option>
            <option value="Lead Assessor">Lead Assessor</option>
            <option value="Second Assessor">Second Assessor</option>
            <option value="Reviewer">Reviewer</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
          >
            Send invite
          </button>
        </form>
      )}

      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team member or role..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-10 text-xs"
            />
          </div>
          <span className="text-xs text-slate-400">
            {filtered.length} members
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Permissions</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-[#0F172A]">{user.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {user.email} · {user.lastActive}
                    </p>
                  </td>
                  <td className="px-5 py-3.5">
                    <select
                      aria-label={`Role for ${user.name}`}
                      value={user.role}
                      onChange={(e) =>
                        handleRoleChange(
                          user.id,
                          e.target.value as AdminRoleUser['role'],
                        )
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                    >
                      <option value="Super Admin">Super Admin</option>
                      <option value="Lead Assessor">Lead Assessor</option>
                      <option value="Second Assessor">Second Assessor</option>
                      <option value="Reviewer">Reviewer</option>
                    </select>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {user.permissions.map((perm) => (
                        <span
                          key={perm}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                        >
                          {perm}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        user.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : user.status === 'Invited'
                            ? 'bg-[#EEF4FF] text-[#1F53C4]'
                            : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {user.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(user.id)}
                      className="font-semibold text-[#1F53C4] hover:underline"
                    >
                      {user.status === 'Suspended' ? 'Restore' : 'Suspend'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ActivityLogView({
  logs,
  onNavigate,
}: {
  logs: AuditLogEntry[];
  onNavigate: (key: AdminNavKey) => void;
}) {
  const [category, setCategory] = useState<'All' | AuditLogEntry['category']>(
    'All',
  );
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      const matchesCat = category === 'All' || entry.category === category;
      const matchesQuery =
        !q ||
        entry.event.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        entry.actor.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [logs, category, query]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <p className="text-[10px] font-bold tracking-wider text-[#1F53C4] uppercase">
          GOVERNANCE
        </p>
        <h1 className="mt-0.5 text-2xl font-bold text-[#0F172A]">
          Activity log
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Immutable audit trail of assessment edits, vetting approvals, result
          releases, and role changes.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search event, actor, or target..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-10 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['All', 'Assessment', 'Release', 'Access', 'Consent'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                    category === cat
                      ? 'bg-[#1F53C4] text-white'
                      : 'border border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {cat}
                </button>
              ),
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-5 pb-5">
            <EmptyState
              title="No activity recorded yet"
              description="Actions like creating assessments, saving grading drafts, approving scores, or changing roles will appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="px-5 py-3">Event</th>
                  <th className="px-5 py-3">Actor</th>
                  <th className="px-5 py-3">Target</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#0F172A]">
                        {entry.event}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {entry.details}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">{entry.actor}</td>
                    <td className="px-5 py-3.5 font-medium text-slate-800">
                      {entry.originNavKey ? (
                        <button
                          type="button"
                          onClick={() => onNavigate(entry.originNavKey!)}
                          className="text-[#1F53C4] hover:underline"
                        >
                          {entry.target}
                        </button>
                      ) : (
                        entry.target
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        {entry.category}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap text-slate-400">
                      {entry.timeUtc}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function AdminDashboard() {
  const { logout } = useAuthSession();
  const navigate = useNavigate();
  const { snapshot: employerSyncSnapshot, revision: employerSyncRevision } =
    useLiveEmployerAdminSync();
  const { snapshot: candidateSyncSnapshot } = useLiveCandidateAdminSync();
  const { drafts, upsertDraft, setVettingDecision } = useLiveGradingDrafts();

  const [activeNav, setActiveNav] = useState<AdminNavKey>('overview');
  const [selectedEmployerId, setSelectedEmployerId] = useState<string | null>(
    null,
  );
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<
    string | null
  >(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(
    null,
  );
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedRubricId, setSelectedRubricId] = useState<string | null>(null);
  const [preferredRubricId, setPreferredRubricId] = useState<string | null>(
    null,
  );
  const [rubrics, setRubrics] = useState<RubricTemplate[]>(() =>
    readStorageList(ADMIN_RUBRICS_STORAGE_KEY, DEFAULT_RUBRICS),
  );
  const [assessments, setAssessments] = useState<AssessmentSprintTemplate[]>(() =>
    readStorageList(ADMIN_ASSESSMENTS_STORAGE_KEY, DEFAULT_ASSESSMENTS),
  );
  const [openings, setOpenings] = useState<JobOpening[]>([]);
  const [jobSearchQuery, setJobSearchQuery] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState<
    'All' | JobOpeningStatus
  >('All');

  const [appSearchQuery, setAppSearchQuery] = useState('');
  const [appStageFilter, setAppStageFilter] = useState<string>('all');
  const [appCompanyFilter, setAppCompanyFilter] = useState<string>('all');
  const [appDateFilter, setAppDateFilter] = useState<string>('');

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminRoleUser[]>(() =>
    readStorageList(ADMIN_USERS_STORAGE_KEY, DEFAULT_ADMIN_USERS),
  );
  const [metrics, setMetrics] = useState<NormalizedOverviewMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const localEmployerJobs = useMemo(
    () => readLocalEmployerJobRecords(),
    [employerSyncSnapshot, employerSyncRevision],
  );
  const publishedBriefs = useMemo(
    () => readPublishedBriefRecords(),
    [employerSyncSnapshot, employerSyncRevision],
  );

  const submittedSubmissionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sub of candidateSyncSnapshot.submissions) {
      if (isSubmittedSprint(sub)) ids.add(sub.id);
    }
    return ids;
  }, [candidateSyncSnapshot.submissions]);

  const releasedSubmissionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const rel of candidateSyncSnapshot.releasedResults) {
      ids.add(rel.submissionId);
    }
    for (const sub of candidateSyncSnapshot.submissions) {
      if (sub.status === 'Released') ids.add(sub.id);
    }
    return ids;
  }, [candidateSyncSnapshot.releasedResults, candidateSyncSnapshot.submissions]);

  const selectedEmployerProfile = useMemo(
    () =>
      (employerSyncSnapshot.profiles as SyncedEmployerProfile[]).find(
        (p) => p.id === selectedEmployerId,
      ) ?? null,
    [employerSyncSnapshot.profiles, selectedEmployerId],
  );

  const candidateDirectory = useMemo(
    () => buildCandidateDirectory(candidateSyncSnapshot),
    [candidateSyncSnapshot],
  );

  const selectedCandidateProfile = useMemo(
    () =>
      candidateDirectory.find((c) => c.key === selectedCandidateKey) ?? null,
    [candidateDirectory, selectedCandidateKey],
  );

  const applicationStageOptions = useMemo(() => {
    const stages = new Set<string>();
    for (const app of candidateSyncSnapshot.applications) {
      if (app.stage) stages.add(app.stage);
    }
    return Array.from(stages).sort((a, b) => a.localeCompare(b));
  }, [candidateSyncSnapshot.applications]);

  const applicationCompanyOptions = useMemo(() => {
    const companies = new Set<string>();
    for (const app of candidateSyncSnapshot.applications) {
      if (app.companyName) companies.add(app.companyName);
    }
    return Array.from(companies).sort((a, b) => a.localeCompare(b));
  }, [candidateSyncSnapshot.applications]);

  const filteredApplications = useMemo(() => {
    const q = appSearchQuery.trim().toLowerCase();
    return candidateSyncSnapshot.applications.filter((app) => {
      const rawApp = app as typeof app & {
        appliedAt?: string;
        createdAt?: string;
        updatedAt?: string;
      };
      const matchesStage =
        appStageFilter === 'all' || app.stage === appStageFilter;
      const matchesCompany =
        appCompanyFilter === 'all' || app.companyName === appCompanyFilter;
      const appDateKey = toIsoDateKey(
        rawApp.appliedAt ?? rawApp.createdAt ?? rawApp.updatedAt,
      );
      const matchesDate = !appDateFilter || appDateKey === appDateFilter;
      const matchesSearch =
        !q ||
        app.candidateName.toLowerCase().includes(q) ||
        (app.candidateEmail ?? '').toLowerCase().includes(q) ||
        app.candidateId.toLowerCase().includes(q) ||
        app.jobTitle.toLowerCase().includes(q) ||
        app.companyName.toLowerCase().includes(q);
      return matchesStage && matchesCompany && matchesDate && matchesSearch;
    });
  }, [
    candidateSyncSnapshot.applications,
    appSearchQuery,
    appStageFilter,
    appCompanyFilter,
    appDateFilter,
  ]);

  const hasApplicationFilters =
    appSearchQuery.trim().length > 0 ||
    appStageFilter !== 'all' ||
    appCompanyFilter !== 'all' ||
    appDateFilter.length > 0;

  function resetApplicationFilters() {
    setAppSearchQuery('');
    setAppStageFilter('all');
    setAppCompanyFilter('all');
    setAppDateFilter('');
  }

  function appendActivity(
    event: string,
    target: string,
    details: string,
    category: AuditLogEntry['category'] = 'Assessment',
    originNavKey?: AdminNavKey,
  ) {
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const resolvedOrigin = originNavKey ?? activeNav;
    setAuditLogs((prev) => [
      {
        id: `AUD-${900 + prev.length + 1}`,
        event,
        actor: DEFAULT_ACTOR_NAME,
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
        setMetrics(normalizeOverviewMetrics(overviewData, normalizedJobs));
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error
            ? err.message
            : 'No live activity synced yet. Screens remain empty until activity is recorded.';
        if (
          message.includes('401') ||
          message.toLowerCase().includes('unauthorized')
        ) {
          clearAdminAuthStorage();
          logout();
          navigate('/admin/login', { replace: true });
          return;
        }
        if (!isMissingRouteError(message)) {
          setApiError(message);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [logout, navigate]);

  const allJobOpenings = useMemo(() => {
    const byId = new Map<string, JobOpening>();
    for (const job of openings) byId.set(job.id, job);
    for (const syncedJob of employerSyncSnapshot.jobs) {
      const mapped = mapSyncedJobToOpening(
        syncedJob,
        employerSyncSnapshot.profiles,
        localEmployerJobs,
        publishedBriefs,
      );
      const existing = byId.get(syncedJob.id);
      byId.set(syncedJob.id, existing ? { ...existing, ...mapped } : mapped);
    }
    return Array.from(byId.values());
  }, [
    openings,
    employerSyncSnapshot.jobs,
    employerSyncSnapshot.profiles,
    localEmployerJobs,
    publishedBriefs,
  ]);

  const selectedJob = useMemo(
    () => allJobOpenings.find((job) => job.id === selectedJobId) ?? null,
    [allJobOpenings, selectedJobId],
  );

  const filteredJobOpenings = useMemo(() => {
    const q = jobSearchQuery.trim().toLowerCase();
    return allJobOpenings.filter((job) => {
      const matchesQuery =
        !q ||
        job.title.toLowerCase().includes(q) ||
        job.employer.toLowerCase().includes(q);
      const matchesStatus =
        jobStatusFilter === 'All' || job.status === jobStatusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [allJobOpenings, jobSearchQuery, jobStatusFilter]);

  const submittedCandidateCount = candidateSyncSnapshot.submissions.filter((s) =>
    isSubmittedSprint(s),
  ).length;

  const activeCount =
    metrics?.activeJobOpenings ||
    allJobOpenings.filter((j) => j.status === 'Active').length;
  const draftCount =
    metrics?.draftOpenings ||
    allJobOpenings.filter((j) => j.status === 'Draft').length;
  const linkedToSprintsCount =
    metrics?.linkedToSprints ||
    allJobOpenings.filter((j) => Boolean(j.assessmentTitle)).length;
  const pendingReviews = Math.max(
    metrics?.pendingReviews ?? 0,
    candidateSyncSnapshot.submissions.filter(
      (s) => isSubmittedSprint(s) && !releasedSubmissionIds.has(s.id),
    ).length,
  );
  const submittedToday = Math.max(
    metrics?.submittedToday ?? 0,
    submittedCandidateCount,
  );
  const resultsReleased = Math.max(
    metrics?.resultsReleased ?? 0,
    releasedSubmissionIds.size,
  );

  const sidebarContent = (
    <div className="flex min-h-0 flex-1 flex-col justify-between bg-white">
      <nav
        aria-label="Admin sidebar"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-2 px-3 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeNav === item.key ||
                  (item.key === 'job-openings' && activeNav === 'job-detail') ||
                  (item.key === 'employer-requests' &&
                    activeNav === 'employer-profile-detail') ||
                  (item.key === 'candidate-profiles' &&
                    activeNav === 'candidate-profile-detail');
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveNav(item.key);
                        setMobileSidebarOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#EEF4FF] font-semibold text-[#1F53C4]'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-slate-100 bg-white p-3">
        <div className="mb-3 px-2">
          <p className="text-xs font-semibold text-slate-900">
            {DEFAULT_ACTOR_NAME}
          </p>
          <p className="truncate text-[11px] text-slate-500">
            admin@vettedsprint.com
          </p>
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
    <div className="min-h-screen overflow-x-hidden bg-[#F8FAFC] text-[#0F172A]">
      <aside className="hidden border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-72 lg:flex-col">
        <div className="flex h-16 shrink-0 items-center overflow-hidden border-b border-slate-100 px-4">
          <BrandLogo to="/admin" compact linkClassName="min-w-0" />
        </div>
        {sidebarContent}
      </aside>

      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
        >
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            <div className="flex h-16 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-slate-100 px-4">
              <BrandLogo to="/admin" compact linkClassName="min-w-0" />
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Close sidebar"
                className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-72">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur sm:px-4 lg:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open menu"
              aria-expanded={mobileSidebarOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Menu className="h-4 w-4" />
            </button>
            <BrandLogo to="/admin" compact linkClassName="min-w-0" />
          </div>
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
                  <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                    Admin Overview
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    Monitor active job openings, assessment progress, and
                    submissions awaiting review.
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
                  {
                    label: 'Active job openings',
                    value: String(activeCount),
                    sub: `${linkedToSprintsCount} linked to sprints`,
                  },
                  {
                    label: 'Pending reviews',
                    value: String(pendingReviews),
                    sub: `${submittedToday} submitted today`,
                  },
                  {
                    label: 'Draft openings',
                    value: String(draftCount),
                    sub: 'Awaiting rubric setup',
                  },
                  {
                    label: 'Results released',
                    value: String(resultsReleased),
                    sub: 'Synced to Candidate & Employer',
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5"
                  >
                    <p className="text-[11px] font-medium text-slate-500">
                      {stat.label}
                    </p>
                    <p className="mt-1.5 text-xl font-bold text-[#1F53C4] sm:mt-2 sm:text-2xl">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-400">{stat.sub}</p>
                  </div>
                ))}
              </div>

              <EmployerActivityMonitor
                snapshot={employerSyncSnapshot}
                submittedSubmissionIds={submittedSubmissionIds}
                onSelectSubmission={(submissionId) => {
                  setSelectedSubmissionId(submissionId);
                  setActiveNav('submissions');
                }}
                onSelectJob={(jobId) => {
                  setSelectedJobId(jobId);
                  setActiveNav('job-detail');
                }}
              />
            </div>
          )}

          {activeNav === 'shortlist' && (
            <div className="space-y-5 sm:space-y-6">
              <div>
                <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  Shortlist
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Review and manage all shortlisted candidates synced from
                  EmployerDashboard and vetted grading drafts.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
                {(() => {
                  const syncedShortlist = employerSyncSnapshot.shortlisted ?? [];
                  const draftList = Object.values(drafts ?? {});
                  const draftBySubId = new Map(
                    draftList.map((d) => [d.submissionId, d]),
                  );
                  const jobById = new Map(
                    employerSyncSnapshot.jobs.map((j) => [j.id, j]),
                  );
                  const employerById = new Map(
                    employerSyncSnapshot.profiles.map((p) => [p.id, p]),
                  );

                  type CombinedShortlistRow = {
                    key: string;
                    candidateName: string;
                    subtitle: string;
                    stageLabel: string;
                    score100?: number;
                    submissionId?: string;
                    canOpenSubmission: boolean;
                  };

                  const merged = new Map<string, CombinedShortlistRow>();

                  for (const row of syncedShortlist) {
                    const draft = draftBySubId.get(row.submissionId);
                    const job = row.jobId ? jobById.get(row.jobId) : undefined;
                    const employer = employerById.get(row.employerId);
                    const isSubmitted = submittedSubmissionIds.has(
                      row.submissionId,
                    );
                    const subtitleParts = [
                      job?.title || 'Role opening',
                      employer?.companyName,
                    ].filter(Boolean);

                    merged.set(row.submissionId || row.id, {
                      key: row.id || row.submissionId,
                      candidateName: row.candidateName || 'Candidate',
                      subtitle: subtitleParts.join(' · ') || 'Synced shortlist',
                      stageLabel:
                        draft?.status === 'approved'
                          ? 'Vetted & approved'
                          : row.stage || 'Shortlisted',
                      score100: draft?.score100,
                      submissionId: row.submissionId,
                      canOpenSubmission: isSubmitted || Boolean(draft),
                    });
                  }

                  for (const draft of draftList) {
                    if (
                      draft.status !== 'approved' &&
                      draft.decision !== 'Passed'
                    ) {
                      continue;
                    }
                    const existingKey = Array.from(merged.keys()).find(
                      (k) => merged.get(k)?.submissionId === draft.submissionId,
                    );
                    const key = existingKey ?? draft.submissionId;
                    const prev = merged.get(key);
                    merged.set(key, {
                      key,
                      candidateName:
                        prev?.candidateName || draft.candidateName || 'Candidate',
                      subtitle:
                        prev?.subtitle ||
                        draft.openingTitle ||
                        'Assessment Sprint',
                      stageLabel:
                        draft.status === 'approved'
                          ? 'Vetted & approved'
                          : prev?.stageLabel || draft.decision || 'Shortlisted',
                      score100: draft.score100 ?? prev?.score100,
                      submissionId: draft.submissionId,
                      canOpenSubmission: true,
                    });
                  }

                  const entries = Array.from(merged.values());
                  if (entries.length === 0) {
                    return (
                      <p className="text-xs text-slate-500">
                        No shortlisted candidates yet. Shortlist a candidate in
                        EmployerDashboard or approve a score in Results and
                        Release.
                      </p>
                    );
                  }

                  return (
                    <div className="divide-y divide-slate-100">
                      {entries.map((entry) => (
                        <div
                          key={entry.key}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-[#0F172A]">
                                {entry.candidateName}
                              </p>
                              <span className="rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#1F53C4]">
                                {entry.stageLabel}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500">
                              {entry.subtitle}
                              {typeof entry.score100 === 'number'
                                ? ` · ${entry.score100}/100`
                                : ''}
                            </p>
                          </div>
                          {entry.canOpenSubmission && entry.submissionId ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSubmissionId(entry.submissionId!);
                                setActiveNav('submissions');
                              }}
                              className="text-xs font-semibold text-[#1F53C4] hover:underline"
                            >
                              View submission →
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Awaiting submission
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {activeNav === 'applications' && (
            <div className="space-y-5 sm:space-y-6">
              <div>
                <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  Applications
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Track candidate applications, sprint completion status, and
                  shortlist eligibility.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Candidate applications
                  </h2>
                  <span className="text-[11px] text-slate-400">
                    {filteredApplications.length} of{' '}
                    {candidateSyncSnapshot.applications.length} applications
                  </span>
                </div>

                <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="relative sm:col-span-2">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={appSearchQuery}
                      onChange={(e) => setAppSearchQuery(e.target.value)}
                      placeholder="Search candidate, role, or company..."
                      className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <select
                    aria-label="Filter by stage"
                    value={appStageFilter}
                    onChange={(e) => setAppStageFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#1F53C4] focus:outline-none"
                  >
                    <option value="all">All stages</option>
                    {applicationStageOptions.map((stage) => (
                      <option key={stage} value={stage}>
                        {stage}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by company"
                    value={appCompanyFilter}
                    onChange={(e) => setAppCompanyFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#1F53C4] focus:outline-none"
                  >
                    <option value="all">All companies</option>
                    {applicationCompanyOptions.map((company) => (
                      <option key={company} value={company}>
                        {company}
                      </option>
                    ))}
                  </select>

                  <input
                    type="date"
                    aria-label="Filter applications by date"
                    value={appDateFilter}
                    onChange={(e) => setAppDateFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#1F53C4] focus:outline-none"
                  />
                </div>

                {hasApplicationFilters && (
                  <div className="mb-3 flex justify-end">
                    <button
                      type="button"
                      onClick={resetApplicationFilters}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Clear filters
                    </button>
                  </div>
                )}

                {filteredApplications.length === 0 ? (
                  <EmptyState
                    title={
                      hasApplicationFilters
                        ? 'No matching applications'
                        : 'No applications recorded yet'
                    }
                    description={
                      hasApplicationFilters
                        ? 'Try adjusting or clearing your search, stage, company, or date filters.'
                        : 'Applications will appear here as candidates apply to active openings.'
                    }
                    actionLabel={
                      hasApplicationFilters ? 'Reset filters' : undefined
                    }
                    onAction={
                      hasApplicationFilters ? resetApplicationFilters : undefined
                    }
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="border-b border-slate-100 text-[11px] font-semibold text-slate-400">
                        <tr>
                          <th className="py-2.5 pr-3">Candidate</th>
                          <th className="px-3 py-2.5">Opening</th>
                          <th className="px-3 py-2.5">Company</th>
                          <th className="px-3 py-2.5">Stage</th>
                          <th className="py-2.5 pl-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredApplications.map((app) => (
                          <tr key={app.id}>
                            <td className="py-3 pr-3 font-semibold text-[#0F172A]">
                              {app.candidateName}
                            </td>
                            <td className="px-3 py-3 text-slate-700">
                              {app.jobTitle}
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              {app.companyName}
                            </td>
                            <td className="px-3 py-3 text-slate-700">
                              {app.stage}
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  const key = (
                                    app.candidateEmail ||
                                    app.candidateId ||
                                    app.id
                                  ).toLowerCase();
                                  setSelectedCandidateKey(key);
                                  setActiveNav('candidate-profile-detail');
                                }}
                                className="font-semibold text-[#1F53C4] hover:underline"
                              >
                                View profile →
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

          {activeNav === 'employer-requests' && (
            <EmployerRequestsView
              snapshot={employerSyncSnapshot}
              onOpenProfile={(employerId) => {
                setSelectedEmployerId(employerId);
                setActiveNav('employer-profile-detail');
              }}
            />
          )}

          {activeNav === 'employer-profile-detail' && (
            <>
              {selectedEmployerProfile ? (
                <EmployerProfileDetailView
                  profile={selectedEmployerProfile}
                  jobs={employerSyncSnapshot.jobs.filter(
                    (j) => j.employerId === selectedEmployerProfile.id,
                  )}
                  shortlisted={employerSyncSnapshot.shortlisted.filter(
                    (s) => s.employerId === selectedEmployerProfile.id,
                  )}
                  submittedSubmissionIds={submittedSubmissionIds}
                  onBack={() => setActiveNav('employer-requests')}
                  onSelectJob={(jobId) => {
                    setSelectedJobId(jobId);
                    setActiveNav('job-detail');
                  }}
                  onSelectSubmission={(submissionId) => {
                    setSelectedSubmissionId(submissionId);
                    setActiveNav('submissions');
                  }}
                />
              ) : (
                <EmptyState
                  title="Employer profile not found"
                  description="Select an employer from the Employers Profile directory to view their details."
                  actionLabel="Back to Employers Profile"
                  onAction={() => setActiveNav('employer-requests')}
                />
              )}
            </>
          )}

          {activeNav === 'candidate-profiles' && (
            <CandidateProfilesView
              snapshot={candidateSyncSnapshot}
              onOpenProfile={(candidateKey) => {
                setSelectedCandidateKey(candidateKey);
                setActiveNav('candidate-profile-detail');
              }}
            />
          )}

          {activeNav === 'candidate-profile-detail' && (
            <>
              {selectedCandidateProfile ? (
                <CandidateProfileDetailView
                  profile={selectedCandidateProfile}
                  submissions={candidateSyncSnapshot.submissions.filter(
                    (s) =>
                      (
                        s.candidateEmail ||
                        s.candidateId ||
                        s.id
                      ).toLowerCase() === selectedCandidateProfile.key,
                  )}
                  onBack={() => setActiveNav('candidate-profiles')}
                  onInspectSubmission={(submissionId) => {
                    setSelectedSubmissionId(submissionId);
                    setActiveNav('submissions');
                  }}
                />
              ) : (
                <EmptyState
                  title="Candidate profile not found"
                  description="Select a candidate from the Candidate Profiles directory to view their details."
                  actionLabel="Back to Candidate Profiles"
                  onAction={() => setActiveNav('candidate-profiles')}
                />
              )}
            </>
          )}

          {activeNav === 'job-openings' && (
            <div className="space-y-5 sm:space-y-6">
              <div>
                <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  Job Openings
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Review live job openings, inspect attached micro-sprints, and
                  open full job details.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={jobSearchQuery}
                      onChange={(e) => setJobSearchQuery(e.target.value)}
                      placeholder="Search role or employer..."
                      className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['All', 'Active', 'Draft', 'Closed'] as const).map(
                      (status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setJobStatusFilter(status)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                            jobStatusFilter === status
                              ? 'bg-[#1F53C4] text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {status}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                {filteredJobOpenings.length === 0 ? (
                  <EmptyState
                    title="No job openings match"
                    description="Publish a job opening in EmployerDashboard or adjust your search filter."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="border-b border-slate-100 text-[11px] font-semibold text-slate-400">
                        <tr>
                          <th className="py-2.5 pr-3">Role</th>
                          <th className="px-3 py-2.5">Employer</th>
                          <th className="px-3 py-2.5">Sprint</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5 text-right">
                            Submissions
                          </th>
                          <th className="py-2.5 pl-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredJobOpenings.map((job) => (
                          <tr
                            key={job.id}
                            onClick={() => {
                              setSelectedJobId(job.id);
                              setActiveNav('job-detail');
                            }}
                            className="cursor-pointer hover:bg-slate-50/80"
                          >
                            <td className="py-3 pr-3 font-semibold text-[#0F172A]">
                              {job.title}
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              {job.employer}
                            </td>
                            <td className="px-3 py-3 text-slate-700">
                              {job.assessmentTitle}
                            </td>
                            <td className="px-3 py-3">
                              <StatusBadge status={job.status} />
                            </td>
                            <td className="px-3 py-3 text-right font-semibold text-[#1F53C4]">
                              {job.submittedCount}
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedJobId(job.id);
                                  setActiveNav('job-detail');
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-[#1F53C4] hover:underline"
                              >
                                <span>View details</span>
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
              {selectedJob ? (
                <>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <button
                        type="button"
                        onClick={() => setActiveNav('job-openings')}
                        className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Back to Job Openings
                      </button>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                          {selectedJob.title}
                        </h1>
                        <StatusBadge status={selectedJob.status} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {selectedJob.employer} · {selectedJob.location} ·{' '}
                        {selectedJob.type} · {selectedJob.salary}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 sm:gap-4">
                    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                      <p className="text-[11px] font-medium text-slate-500">
                        Applicants
                      </p>
                      <p className="mt-1 text-xl font-bold text-[#0F172A]">
                        {selectedJob.applicants}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                      <p className="text-[11px] font-medium text-slate-500">
                        Started
                      </p>
                      <p className="mt-1 text-xl font-bold text-[#1F53C4]">
                        {selectedJob.startedCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                      <p className="text-[11px] font-medium text-slate-500">
                        Submitted
                      </p>
                      <p className="mt-1 text-xl font-bold text-[#0B7B71]">
                        {selectedJob.submittedCount}
                      </p>
                    </div>
                  </div>

                  <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Role brief &amp; sprint summary
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-700">
                      {selectedJob.summary ||
                        'No brief summary was attached to this opening.'}
                    </p>
                    {selectedJob.requirements.length > 0 && (
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {selectedJob.requirements.map((req, idx) => (
                          <li key={`${selectedJob.id}-req-${idx}`}>{req}</li>
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              ) : (
                <EmptyState
                  title="Job opening not found"
                  description="Select a job opening from the list to view its details."
                  actionLabel="Back to Job Openings"
                  onAction={() => setActiveNav('job-openings')}
                />
              )}
            </div>
          )}

          {activeNav === 'assessment-library' && (
            <AssessmentLibraryView
              assessments={assessments}
              rubrics={rubrics}
              openings={allJobOpenings}
              employerJobs={employerSyncSnapshot.jobs}
              employerProfiles={employerSyncSnapshot.profiles}
              localEmployerJobs={localEmployerJobs}
              publishedBriefs={publishedBriefs}
              onSaveAssessments={(next) => {
                setAssessments(next);
                writeStorageList(ADMIN_ASSESSMENTS_STORAGE_KEY, next);
              }}
              onOpenRubric={(rubricId) => {
                setSelectedRubricId(rubricId);
                setActiveNav('rubrics');
              }}
              onLogActivity={(event, target, details) =>
                appendActivity(
                  event,
                  target,
                  details,
                  'Assessment',
                  'assessment-library',
                )
              }
            />
          )}

          {activeNav === 'rubrics' && (
            <RubricsView
              rubrics={rubrics}
              selectedRubricId={selectedRubricId}
              onSaveRubrics={(next) => {
                setRubrics(next);
                writeStorageList(ADMIN_RUBRICS_STORAGE_KEY, next);
              }}
              onGradeWithRubric={(rubricId) => {
                setPreferredRubricId(rubricId);
                setActiveNav('submissions');
              }}
              onLogActivity={(event, target, details) =>
                appendActivity(event, target, details, 'Assessment', 'rubrics')
              }
            />
          )}

          {activeNav === 'submissions' && (
            <SubmissionsView
              rubrics={rubrics}
              assessments={assessments}
              syncedShortlisted={employerSyncSnapshot.shortlisted}
              syncedCandidateSubmissions={candidateSyncSnapshot.submissions}
              releasedSubmissionIds={releasedSubmissionIds}
              currentActor={DEFAULT_ACTOR_NAME}
              drafts={drafts}
              onUpsertDraft={upsertDraft}
              selectedSubmissionId={selectedSubmissionId}
              preferredRubricId={preferredRubricId}
              onClearSelectedSubmission={() => {
                setSelectedSubmissionId(null);
                setPreferredRubricId(null);
              }}
              onLogActivity={(event, target, details) =>
                appendActivity(
                  event,
                  target,
                  details,
                  'Assessment',
                  'submissions',
                )
              }
            />
          )}

          {activeNav === 'results-and-release' && (
            <ResultsAndReleaseView
              releasedResults={candidateSyncSnapshot.releasedResults}
              submissions={candidateSyncSnapshot.submissions}
              shortlisted={employerSyncSnapshot.shortlisted}
              drafts={drafts}
              currentActor={DEFAULT_ACTOR_NAME}
              onSetVettingDecision={setVettingDecision}
              onOpenSubmissionInQueue={(submissionId) => {
                setSelectedSubmissionId(submissionId);
                setActiveNav('submissions');
              }}
              onLogActivity={(event, target, details) =>
                appendActivity(
                  event,
                  target,
                  details,
                  'Release',
                  'results-and-release',
                )
              }
            />
          )}

          {activeNav === 'roles' && (
            <UsersAndRolesView
              users={adminUsers}
              onSaveUsers={(next) => {
                setAdminUsers(next);
                writeStorageList(ADMIN_USERS_STORAGE_KEY, next);
              }}
              onLogActivity={(event, target, details) =>
                appendActivity(event, target, details, 'Access', 'roles')
              }
            />
          )}

          {activeNav === 'audit-log' && (
            <ActivityLogView
              logs={auditLogs}
              onNavigate={(key) => setActiveNav(key)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
