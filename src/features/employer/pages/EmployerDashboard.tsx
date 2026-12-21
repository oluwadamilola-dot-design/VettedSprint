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
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import { useJobsList } from '../../../hooks/useJobsList';
import { setEmployerSprintDuration } from '../../../utils/sprintTimer';
import {
  tasksApi,
  validateRubricForPublish,
  type TaskRecord,
  type TaskRubricCriterion,
} from '../../../api/tasksApi';
import {
  savePublishedEmployerJobBrief,
  type PublishedEmployerJobBrief,
} from '../../../utils/publishedSprintBrief';
import {
  isSubmissionReportPublished,
  readAllSprintSubmissions,
  readSubmissionRecordsBySprintId,
  SUBMISSIONS_UPDATED_EVENT,
  type SprintSubmissionRecord,
  type SubmittedFileSnapshot,
  type UxArtboardSnapshot,
  type UxArtboardStateId,
} from '../../../utils/sprintSubmissions';
import {
  publishEmployerJobToAdmin,
  publishEmployerProfileToAdmin,
  publishShortlistedCandidateToAdmin,
} from '../../../services/employerAdminSync';
import {
  readCandidateAdminSnapshot,
  subscribeCandidateAdminSnapshot,
  syncEmployerShortlistToCandidateSnapshot,
  type CandidateReleasedResultSync,
} from '../../../services/candidateAdminSync';
import {
  readAdminShortlists,
  removeShortlistRecord,
  subscribeShortlists,
  upsertShortlistRecord,
  type ShortlistStage,
} from '../../../services/shortlistSync';
import {
  reportsApi,
  type ConsolidatedResultDto,
} from '../../../utils/reportsApi';

type EmployerSection =
  | 'vetted-talent'
  | 'posted-jobs'
  | 'post-job'
  | 'candidate-dossier'
  | 'shortlisted'
  | 'company-profile';

type TrackFilter = 'All tracks' | 'Backend' | 'Data Analysis' | 'Product';
type JobStatusFilter = 'All roles' | 'Live' | 'Closed' | 'Draft';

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

interface SprintDraftPayload {
  jobTitle: string;
  companyName: string;
  compensationRange: string;
  jobLocation: string;
  workType: string;
  roleSummary: string;
  sprintChallenge: string;
  objectiveText: string;
  apiIntegrationText: string;
  deliverablesList: { id: string; label: string }[];
  roleExpectationsText: string;
  requirementsList: RequirementItem[];
  sprintDurationMinutes: string;
  rubricRows: RubricRow[];
  antiMalpracticeTelemetry: boolean;
  savedAt: string;
}

interface UxCanvasChecks {
  preserveState: boolean;
  recoveryCta: boolean;
  a11yContrast: boolean;
}

interface VettedCandidateRow {
  id: string;
  candidateId?: string;
  candidateEmail?: string;
  code: string;
  locationTrack: string;
  track: Exclude<TrackFilter, 'All tracks'>;
  sprintName: string;
  duration: string;
  durationMinutes: number;
  scoreValue: number;
  score: string;
  scoreTone: 'teal' | 'blue';
  integrity: 'Verified' | 'Flagged' | 'Pending review';
  roleTitle: string;
  submittedDate: string;
  submissionMethod: string;
  reportId?: string;
  reportPublished: boolean;
  strengths?: string;
  improvements?: string;
  adminNote?: string;
  explanation: string;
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
  submissionId: string;
  candidateId?: string;
  candidateEmail?: string;
  jobId: string;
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

interface BackendTaskBinding {
  taskId: string;
  activeVersionId?: string;
  latestDraftVersionId?: string;
  versions?: TaskRecord['versions'];
}

type ExtendedReportDto = ConsolidatedResultDto & {
  reportId?: string;
  candidateId?: string;
  candidateEmail?: string;
  roleTitle?: string;
  trackLabel?: string;
  submittedAt?: string;
  elapsedSeconds?: number;
  approachExplanation?: string;
  files?: SubmittedFileSnapshot[];
};

const UX_STATE_ORDER: UxArtboardStateId[] = [
  'empty',
  'uploading',
  'error',
  'verified',
];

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

const EMPLOYER_PROFILES_BY_ID_KEY = 'vettedsprint_employer_profiles_by_id';
const ACTIVE_EMPLOYER_ID_KEY = 'vettedsprint_active_employer_id';
const EMPLOYER_AUTH_KEY = 'vettedsprint_employer_auth';
const EMPLOYER_POSTED_LISTS_BY_ID_KEY =
  'vettedsprint_employer_posted_lists_by_id';
const EMPLOYER_POSTED_META_BY_ID_KEY =
  'vettedsprint_employer_posted_meta_by_id';
const EMPLOYER_DRAFTS_BY_ID_KEY = 'vettedsprint_employer_sprint_drafts_by_id';
const EMPLOYER_TASK_BINDINGS_BY_ID_KEY =
  'vettedsprint_employer_task_bindings_by_id';
const EMPLOYER_JOBS_UPDATED_EVENT = 'vettedsprint:employer-jobs-updated';

export interface ActiveEmployerSession {
  id: string;
  contactName: string;
  email: string;
  companyName: string;
}

function normalizeId(value?: string): string {
  return (value ?? '').trim().toLowerCase();
}

function stripFiveDaySuffix(badge?: string): string {
  const raw = (badge ?? '').trim();
  if (!raw) return 'Live';
  const cleaned = raw
    .replace(/\s*[·|\-–—]?\s*\b5\s*days?\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[·|\-–—\s]+|[·|\-–—\s]+$/g, '')
    .trim();
  return cleaned || 'Live';
}

function resolveInitialSection(pathname: string, search: string): EmployerSection {
  const params = new URLSearchParams(search);
  if (params.get('shareId') || params.get('reportId')) {
    return 'candidate-dossier';
  }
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

function dispatchEmployerJobsUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(EMPLOYER_JOBS_UPDATED_EVENT));
}

function readEmployerTaskBindings(): Record<string, BackendTaskBinding> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(EMPLOYER_TASK_BINDINGS_BY_ID_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, BackendTaskBinding>)
      : {};
  } catch {
    return {};
  }
}

function writeEmployerTaskBinding(
  jobId: string,
  binding: BackendTaskBinding,
): void {
  if (typeof window === 'undefined' || !jobId) return;
  try {
    const map = readEmployerTaskBindings();
    map[jobId] = {
      ...(map[jobId] ?? {}),
      ...binding,
    };
    localStorage.setItem(
      EMPLOYER_TASK_BINDINGS_BY_ID_KEY,
      JSON.stringify(map),
    );
  } catch {
    // ignore storage errors
  }
}

function toBackendRubric(rows: RubricRow[]): TaskRubricCriterion[] {
  return rows.map((row, index) => ({
    id: row.id || `criterion-${index + 1}`,
    title: row.name.trim() || `Criterion ${index + 1}`,
    weight: Number(row.weight) || 0,
  }));
}

function readEmployerSprintDraft(employerId: string): SprintDraftPayload | null {
  if (typeof window === 'undefined' || !employerId) return null;
  try {
    const raw = localStorage.getItem(EMPLOYER_DRAFTS_BY_ID_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const map = parsed as Record<string, unknown>;
    const draft = map[employerId.trim().toLowerCase()];
    if (!draft || typeof draft !== 'object') return null;
    return draft as SprintDraftPayload;
  } catch {
    return null;
  }
}

function writeEmployerSprintDraft(
  employerId: string,
  draft: SprintDraftPayload,
): boolean {
  if (typeof window === 'undefined' || !employerId) return false;
  try {
    const raw = localStorage.getItem(EMPLOYER_DRAFTS_BY_ID_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    const map: Record<string, unknown> =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    map[employerId.trim().toLowerCase()] = draft;
    localStorage.setItem(EMPLOYER_DRAFTS_BY_ID_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

function clearEmployerSprintDraft(employerId: string): boolean {
  if (typeof window === 'undefined' || !employerId) return false;
  try {
    const raw = localStorage.getItem(EMPLOYER_DRAFTS_BY_ID_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return true;
    }
    const map = { ...(parsed as Record<string, unknown>) };
    delete map[employerId.trim().toLowerCase()];
    localStorage.setItem(EMPLOYER_DRAFTS_BY_ID_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

function formatDraftTimestamp(savedAt?: string): string | null {
  if (!savedAt) return null;
  const parsed = new Date(savedAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function hasMalpracticeFlag(
  sub: SprintSubmissionRecord,
  rawSub: Record<string, unknown>,
  publishedReport?: Record<string, unknown>,
): boolean {
  const candidates: unknown[] = [
    rawSub.malpracticeFlagged,
    rawSub.flaggedForMalpractice,
    rawSub.plagiarismFlagged,
    rawSub.isFlagged,
    rawSub.integrityFlagged,
    publishedReport?.malpracticeFlagged,
    publishedReport?.flaggedForMalpractice,
    publishedReport?.plagiarismFlagged,
  ];
  if (candidates.some((val) => val === true)) return true;

  const flagLists: unknown[] = [
    rawSub.integrityFlags,
    rawSub.malpracticeFlags,
    rawSub.flags,
    publishedReport?.integrityFlags,
    publishedReport?.malpracticeFlags,
  ];
  for (const list of flagLists) {
    if (Array.isArray(list) && list.length > 0) return true;
  }

  const statusText = String(
    rawSub.integrityStatus ??
      rawSub.integrity ??
      publishedReport?.integrityStatus ??
      '',
  )
    .trim()
    .toLowerCase();
  if (
    statusText.includes('flag') ||
    statusText.includes('malpractice') ||
    statusText.includes('plagiar')
  ) {
    return true;
  }

  const subRecord = sub as unknown as Record<string, unknown>;
  const telemetry = subRecord.telemetry;
  if (telemetry && typeof telemetry === 'object') {
    const t = telemetry as Record<string, unknown>;
    if (t.flagged === true || (Array.isArray(t.flags) && t.flags.length > 0)) {
      return true;
    }
  }

  return false;
}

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
      return parsed
        .filter((item): item is PostedJobRow =>
          Boolean(item && typeof item === 'object'),
        )
        .map((job) => ({
          ...job,
          sprintBadge: stripFiveDaySuffix(job.sprintBadge),
        }));
    }
    if (parsed && typeof parsed === 'object') {
      const map = parsed as Record<string, unknown>;
      const list = map[employerId];
      if (!Array.isArray(list)) return [];
      return (list as PostedJobRow[]).map((job) => ({
        ...job,
        sprintBadge: stripFiveDaySuffix(job.sprintBadge),
      }));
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
    const normalizedJobs = jobs.map((job) => ({
      ...job,
      sprintBadge: stripFiveDaySuffix(job.sprintBadge),
    }));

    const raw = localStorage.getItem(EMPLOYER_POSTED_LISTS_BY_ID_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    const map: Record<string, unknown> =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};

    map[employerId] = normalizedJobs;
    localStorage.setItem(EMPLOYER_POSTED_LISTS_BY_ID_KEY, JSON.stringify(map));

    const metaRaw = localStorage.getItem(EMPLOYER_POSTED_META_BY_ID_KEY);
    const metaParsed = metaRaw ? (JSON.parse(metaRaw) as unknown) : {};
    const metaMap: Record<string, unknown> =
      metaParsed && typeof metaParsed === 'object' && !Array.isArray(metaParsed)
        ? (metaParsed as Record<string, unknown>)
        : {};

    for (const job of normalizedJobs) {
      metaMap[job.id] = {
        id: job.id,
        jobId: job.id,
        status: job.status,
        accessOpen: job.accessOpen,
      };
    }
    localStorage.setItem(
      EMPLOYER_POSTED_META_BY_ID_KEY,
      JSON.stringify(metaMap),
    );
    dispatchEmployerJobsUpdated();
  } catch {
    // ignore storage errors
  }
}

function persistEmployerProfileRecord(
  employerId: string,
  record: {
    contactName: string;
    email: string;
    companyName: string;
  },
): void {
  if (typeof window === 'undefined' || !employerId) return;
  try {
    const raw = localStorage.getItem(EMPLOYER_PROFILES_BY_ID_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    const map: Record<string, unknown> =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};

    const key = employerId.trim().toLowerCase();
    const existing =
      map[key] && typeof map[key] === 'object'
        ? (map[key] as Record<string, unknown>)
        : {};

    map[key] = {
      ...existing,
      id: key,
      fullName: record.contactName,
      contactName: record.contactName,
      email: record.email,
      companyName: record.companyName,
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

function formatDossierSubtitle(
  locationTrack: string,
  sprintName: string,
  submissionMethod: string,
): string {
  const parts = [locationTrack, sprintName, submissionMethod].filter(
    (part, idx, arr) => {
      const clean = part.replace(/\([^)]*\)/g, '').trim().toLowerCase();
      if (!clean) return false;
      return (
        arr.findIndex((other) => {
          const otherClean = other
            .replace(/\([^)]*\)/g, '')
            .trim()
            .toLowerCase();
          return otherClean.includes(clean) || clean.includes(otherClean);
        }) === idx
      );
    },
  );
  return parts.join(' · ');
}

function extractCandidateEmail(
  rawSub: Record<string, unknown>,
  publishedRecord?: Record<string, unknown>,
): string | undefined {
  const profileObj =
    rawSub.profile && typeof rawSub.profile === 'object'
      ? (rawSub.profile as Record<string, unknown>)
      : undefined;

  const candidates = [
    rawSub.candidateEmail,
    rawSub.email,
    profileObj?.email,
    publishedRecord?.candidateEmail,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
}

function readSubmittedCandidatesFromStorage(): VettedCandidateRow[] {
  const records = readAllSprintSubmissions();
  return records
    .slice()
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .map((sub, idx) => {
      const rawSub = sub as unknown as Record<string, unknown>;
      const mins = Math.max(1, Math.round((sub.elapsedSeconds || 0) / 60));
      const published = isSubmissionReportPublished(sub);
      const publishedReport = published ? sub.publishedReport : undefined;
      const publishedRecord = publishedReport as
        | Record<string, unknown>
        | undefined;
      const flagged = hasMalpracticeFlag(sub, rawSub, publishedRecord);

      const candidateId =
        typeof rawSub.candidateId === 'string' && rawSub.candidateId.trim()
          ? rawSub.candidateId.trim()
          : undefined;
      const candidateEmail = extractCandidateEmail(rawSub, publishedRecord);

      const pct =
        typeof publishedReport?.overallScore === 'number'
          ? Math.max(0, Math.min(100, Math.round(publishedReport.overallScore)))
          : sub.totalDeliverables > 0
            ? Math.round(
                (sub.completedDeliverables / sub.totalDeliverables) * 100,
              )
            : 0;

      const lowerTrack = (sub.trackLabel || '').toLowerCase();
      const track: Exclude<TrackFilter, 'All tracks'> =
        lowerTrack.includes('data')
          ? 'Data Analysis'
          : lowerTrack.includes('product') || lowerTrack.includes('ux')
            ? 'Product'
            : 'Backend';

      const criteria =
        published &&
        publishedReport?.criteria &&
        publishedReport.criteria.length > 0
          ? publishedReport.criteria.map((c) => ({
              label: c.label,
              weight: c.weight,
              score: c.score,
              note: c.note,
            }))
          : [
              {
                label: 'Deliverables Completed',
                weight: '100%',
                score: pct,
                note: `${sub.completedDeliverables} of ${sub.totalDeliverables} deliverables completed`,
              },
            ];

      const rawAdminNote =
        publishedRecord?.adminNote ??
        publishedRecord?.hiringTeamNote ??
        publishedRecord?.reviewerNote ??
        rawSub.adminNote ??
        rawSub.reviewerNote;
      const adminNote =
        typeof rawAdminNote === 'string' && rawAdminNote.trim().length > 0
          ? rawAdminNote.trim()
          : undefined;

      const integrity: VettedCandidateRow['integrity'] = flagged
        ? 'Flagged'
        : published
          ? 'Verified'
          : 'Pending review';

      return {
        id: sub.submissionId || `sub-${idx + 1}`,
        candidateId,
        candidateEmail,
        code: `CAND-${String(idx + 1).padStart(3, '0')}`,
        locationTrack: `Remote · ${sub.trackLabel || 'Assessment'}`,
        track,
        sprintName: `${sub.roleTitle} (${sub.trackLabel})`,
        duration: `${mins} min`,
        durationMinutes: mins,
        scoreValue: pct,
        score: published ? `${pct}/100` : 'Pending',
        scoreTone: pct >= 85 ? 'teal' : 'blue',
        integrity,
        roleTitle: sub.roleTitle,
        submittedDate: new Date(sub.submittedAt).toLocaleDateString(),
        submissionMethod: 'Workspace Submission',
        reportId: sub.reportId,
        reportPublished: published,
        strengths: publishedReport?.strengths,
        improvements: publishedReport?.improvements,
        adminNote,
        explanation:
          sub.approachExplanation ||
          sub.notes ||
          'Submitted workspace deliverables without an approach explanation.',
        files: sub.files ?? [],
        uxScreens: extractFilledUxScreens(sub),
        uxChecks: {
          preserveState: Boolean(sub.uxCanvas?.checks?.preserveState),
          recoveryCta: Boolean(sub.uxCanvas?.checks?.recoveryCta),
          a11yContrast: Boolean(sub.uxCanvas?.checks?.a11yContrast),
        },
        criteria,
        commits: `${sub.completedDeliverables}/${sub.totalDeliverables} deliverables`,
        plagiarism: flagged ? 'Flagged' : 'Clean',
        declaration: 'Submitted via VettedSprint Workspace',
      };
    });
}

function mapReleasedSyncToCandidateRow(
  released: CandidateReleasedResultSync,
  existing?: VettedCandidateRow,
): VettedCandidateRow {
  const scoreValue = Math.max(
    0,
    Math.min(100, Math.round(released.score100 ?? existing?.scoreValue ?? 0)),
  );
  const trackLabel =
    released.openingTitle || existing?.locationTrack || 'Assessment';
  const lowerTrack = trackLabel.toLowerCase();
  const track: Exclude<TrackFilter, 'All tracks'> = lowerTrack.includes('data')
    ? 'Data Analysis'
    : lowerTrack.includes('product') || lowerTrack.includes('ux')
      ? 'Product'
      : 'Backend';

  const criteria =
    released.criteriaBreakdown && released.criteriaBreakdown.length > 0
      ? released.criteriaBreakdown.map((item) => ({
          label: item.criterionName,
          weight: `${item.weight}%`,
          score: Math.min(100, Math.round((item.score / 4) * 100)),
          note: item.notes ?? '',
        }))
      : (existing?.criteria ?? [
          {
            label: 'Overall Admin Score',
            weight: '100%',
            score: scoreValue,
            note:
              released.reportSummary ??
              released.feedback ??
              'Released by admin.',
          },
        ]);

  return {
    id: released.submissionId || existing?.id || `release-${released.candidateId}`,
    candidateId: released.candidateId || existing?.candidateId,
    candidateEmail: released.candidateEmail ?? existing?.candidateEmail,
    code:
      existing?.code ??
      `CAND-${(released.submissionId || released.candidateId || 'REL').slice(-3).toUpperCase()}`,
    locationTrack: `Remote · ${trackLabel}`,
    track,
    sprintName:
      released.openingTitle ?? existing?.sprintName ?? 'Assessment Sprint',
    duration: existing?.duration ?? '—',
    durationMinutes: existing?.durationMinutes ?? 0,
    scoreValue,
    score: `${scoreValue}/100`,
    scoreTone: scoreValue >= 85 ? 'teal' : 'blue',
    integrity: 'Verified',
    roleTitle:
      released.openingTitle ?? existing?.roleTitle ?? 'Assessment Sprint',
    submittedDate: released.releasedAt
      ? new Date(released.releasedAt).toLocaleDateString()
      : (existing?.submittedDate ?? new Date().toLocaleDateString()),
    submissionMethod: existing?.submissionMethod ?? 'Admin Released Report',
    reportId: existing?.reportId ?? `report-${released.submissionId}`,
    reportPublished: true,
    strengths: released.feedback ?? existing?.strengths,
    improvements: existing?.improvements,
    adminNote: released.reportSummary ?? released.feedback ?? existing?.adminNote,
    explanation:
      released.reportSummary ??
      existing?.explanation ??
      'Released by VettedSprint Admin.',
    files: existing?.files ?? [],
    uxScreens: existing?.uxScreens ?? [],
    uxChecks: existing?.uxChecks ?? {
      preserveState: false,
      recoveryCta: false,
      a11yContrast: false,
    },
    criteria,
    commits: existing?.commits ?? 'Verified',
    plagiarism: existing?.plagiarism ?? 'Clean',
    declaration: existing?.declaration ?? 'Verified by VettedSprint Admin',
  };
}

function mapReportDtoToCandidateRow(
  dto: ExtendedReportDto,
  existing?: VettedCandidateRow,
): VettedCandidateRow {
  const scoreValue =
    typeof dto.overallScore === 'number'
      ? Math.max(0, Math.min(100, Math.round(dto.overallScore)))
      : (existing?.scoreValue ?? 0);

  const trackLabel = dto.trackLabel || existing?.locationTrack || 'Assessment';
  const lowerTrack = trackLabel.toLowerCase();
  const track: Exclude<TrackFilter, 'All tracks'> = lowerTrack.includes('data')
    ? 'Data Analysis'
    : lowerTrack.includes('product') || lowerTrack.includes('ux')
      ? 'Product'
      : 'Backend';

  const criteria =
    dto.criteria && dto.criteria.length > 0
      ? dto.criteria.map((c) => {
          const maxScore = Math.max(1, c.maxScore ?? 100);
          return {
            label: c.label,
            weight: `${maxScore}%`,
            score: Math.min(100, Math.round((c.score / maxScore) * 100)),
            note: c.note ?? '',
          };
        })
      : (existing?.criteria ?? [
          {
            label: 'Overall Score',
            weight: '100%',
            score: scoreValue,
            note: dto.reviewerNote ?? 'Published by admin.',
          },
        ]);

  return {
    id: dto.submissionId || existing?.id || dto.reportId || 'shared-report',
    candidateId: dto.candidateId ?? existing?.candidateId,
    candidateEmail: dto.candidateEmail ?? existing?.candidateEmail,
    code:
      existing?.code ??
      `CAND-${(dto.submissionId || dto.reportId || 'SHR').slice(-3).toUpperCase()}`,
    locationTrack: trackLabel.startsWith('Remote')
      ? trackLabel
      : `Remote · ${trackLabel}`,
    track,
    sprintName:
      dto.roleTitle ?? existing?.sprintName ?? 'Shared Assessment Sprint',
    duration: dto.elapsedSeconds
      ? `${Math.max(1, Math.round(dto.elapsedSeconds / 60))} min`
      : (existing?.duration ?? '—'),
    durationMinutes: dto.elapsedSeconds
      ? Math.max(1, Math.round(dto.elapsedSeconds / 60))
      : (existing?.durationMinutes ?? 0),
    scoreValue,
    score: `${scoreValue}/100`,
    scoreTone: scoreValue >= 85 ? 'teal' : 'blue',
    integrity: 'Verified',
    roleTitle: dto.roleTitle ?? existing?.roleTitle ?? 'Assessment Sprint',
    submittedDate: dto.submittedAt
      ? new Date(dto.submittedAt).toLocaleDateString()
      : dto.publishedAt
        ? new Date(dto.publishedAt).toLocaleDateString()
        : (existing?.submittedDate ?? new Date().toLocaleDateString()),
    submissionMethod: existing?.submissionMethod ?? 'Admin Shared Report',
    reportId: dto.reportId ?? existing?.reportId,
    reportPublished: true,
    strengths: dto.strengths ?? existing?.strengths,
    improvements: dto.improvements ?? existing?.improvements,
    adminNote: dto.reviewerNote ?? existing?.adminNote,
    explanation:
      dto.approachExplanation ??
      existing?.explanation ??
      'Shared via admin report link.',
    files:
      dto.files && dto.files.length > 0 ? dto.files : (existing?.files ?? []),
    uxScreens: existing?.uxScreens ?? [],
    uxChecks: existing?.uxChecks ?? {
      preserveState: false,
      recoveryCta: false,
      a11yContrast: false,
    },
    criteria,
    commits: existing?.commits ?? 'Verified',
    plagiarism: existing?.plagiarism ?? 'Clean',
    declaration: existing?.declaration ?? 'Shared by VettedSprint Admin',
  };
}

function mergeCandidateRow(
  existing: VettedCandidateRow | undefined,
  remote: VettedCandidateRow,
): VettedCandidateRow {
  if (!existing) return remote;
  const hasRemoteDuration = remote.durationMinutes > 0;

  return {
    ...existing,
    ...remote,
    id: existing.id || remote.id,
    candidateId: remote.candidateId ?? existing.candidateId,
    candidateEmail: remote.candidateEmail ?? existing.candidateEmail,
    code: existing.code || remote.code,
    reportId: remote.reportId ?? existing.reportId,
    reportPublished: true,
    integrity: remote.integrity ?? existing.integrity,
    duration: hasRemoteDuration ? remote.duration : existing.duration,
    durationMinutes: hasRemoteDuration
      ? remote.durationMinutes
      : existing.durationMinutes,
    scoreValue: remote.scoreValue ?? existing.scoreValue,
    score: remote.score ?? existing.score,
    adminNote: remote.adminNote ?? existing.adminNote,
    strengths: remote.strengths ?? existing.strengths,
    improvements: remote.improvements ?? existing.improvements,
    explanation: remote.explanation || existing.explanation,
    files: remote.files.length > 0 ? remote.files : existing.files,
    uxScreens:
      remote.uxScreens.length > 0 ? remote.uxScreens : existing.uxScreens,
    criteria: remote.criteria.length > 0 ? remote.criteria : existing.criteria,
  };
}

function mapTaskRecordToPostedJob(
  task: TaskRecord,
  existing?: PostedJobRow,
): PostedJobRow {
  const versions = Array.isArray(task.versions) ? task.versions : [];
  const publishedVersion =
    versions.find(
      (v) => v.versionId === task.activeVersionId && v.status === 'published',
    ) ??
    versions.find((v) => v.status === 'published') ??
    versions[0];

  const isPublished = Boolean(
    task.activeVersionId || versions.some((v) => v.status === 'published'),
  );

  const title =
    publishedVersion?.title?.trim() ||
    task.title?.trim() ||
    existing?.title ||
    'Untitled Sprint Role';

  return {
    id: existing?.id || `task-${task.taskId}`,
    title,
    company:
      task.companyOrOrg?.trim() || existing?.company || 'Employer Workspace',
    location: existing?.location || 'Remote',
    compensation: existing?.compensation || 'Competitive',
    workType: existing?.workType || 'Full-time',
    sprintName: `${title} · v${publishedVersion?.versionNumber ?? 1}`,
    sprintBadge: stripFiveDaySuffix(isPublished ? 'Live' : 'Draft'),
    sprintSummary:
      publishedVersion?.description?.trim() ||
      existing?.sprintSummary ||
      'Backend-synced sprint task.',
    submissionsCount: existing?.submissionsCount ?? 0,
    verifiedCount: existing?.verifiedCount ?? 0,
    status: existing?.status === 'Closed' ? 'Closed' : 'Live',
    closedReason: existing?.closedReason,
    accessOpen: existing?.accessOpen ?? isPublished,
  };
}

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

export function EmployerDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const initialEmployerSession = useMemo(() => readActiveEmployerSession(), []);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [activeEmployerId, setActiveEmployerId] = useState<string>(() =>
    resolveEmployerScopeId(),
  );

  const [savedDraft, setSavedDraft] = useState<SprintDraftPayload | null>(() =>
    readEmployerSprintDraft(resolveEmployerScopeId()),
  );

  const [postedJobs, setPostedJobs] = useState<PostedJobRow[]>(() =>
    readEmployerPostedJobs(resolveEmployerScopeId()),
  );

  const [backendTaskJobs, setBackendTaskJobs] = useState<PostedJobRow[]>([]);
  const [isSyncingTasks, setIsSyncingTasks] = useState(false);
  const [isPublishingSprint, setIsPublishingSprint] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);

  const [adminSnapshot, setAdminSnapshot] = useState(() =>
    readCandidateAdminSnapshot(),
  );
  const [sharedShortlists, setSharedShortlists] = useState(() =>
    readAdminShortlists(),
  );
  const [remoteSharedCandidates, setRemoteSharedCandidates] = useState<
    Record<string, VettedCandidateRow>
  >({});

  const {
    jobs: backendJobs,
    isLoading: jobsLoading,
    error: jobsError,
    refetch: refetchJobs,
  } = useJobsList();

  const [activeNav, setActiveNav] = useState<EmployerSection>(() =>
    resolveInitialSection(location.pathname, location.search),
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

  // Post job & sprint form state
  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [compensationRange, setCompensationRange] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [workType, setWorkType] = useState('');
  const [roleSummary, setRoleSummary] = useState('');

  const [sprintChallenge, setSprintChallenge] = useState('');
  const [objectiveText, setObjectiveText] = useState('');
  const [apiIntegrationText, setApiIntegrationText] = useState('');
  const [deliverablesList, setDeliverablesList] = useState<
    { id: string; label: string }[]
  >([]);
  const [roleExpectationsText, setRoleExpectationsText] = useState('');
  const [requirementsList, setRequirementsList] = useState<RequirementItem[]>(
    [],
  );
  const [sprintDurationMinutes, setSprintDurationMinutes] = useState<string>('');

  const [rubricRows, setRubricRows] = useState<RubricRow[]>([]);
  const [antiMalpracticeTelemetry, setAntiMalpracticeTelemetry] =
    useState(false);

  // Company profile state
  const [profileCompanyName, setProfileCompanyName] = useState(
    initialEmployerSession?.companyName || '',
  );
  const [hiringLead, setHiringLead] = useState(
    initialEmployerSession?.contactName || 'Hiring Lead',
  );
  const [workEmail, setWorkEmail] = useState(
    initialEmployerSession?.email || '',
  );
  const [industry, setIndustry] = useState('');
  const [hiringRegions, setHiringRegions] = useState('');
  const [minRubricScore, setMinRubricScore] = useState('85');
  const [antiMalpracticeMode, setAntiMalpracticeMode] = useState('Required');
  const [defaultSprintWindow, setDefaultSprintWindow] = useState('30 min');

  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const sharedParams = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return {
      shareId: params.get('shareId')?.trim() || '',
      reportId: params.get('reportId')?.trim() || '',
    };
  }, [location.search]);

  useEffect(() => {
    const syncAdmin = () => setAdminSnapshot(readCandidateAdminSnapshot());
    syncAdmin();
    return subscribeCandidateAdminSnapshot(syncAdmin);
  }, []);

  useEffect(() => {
    const syncShortlists = () => setSharedShortlists(readAdminShortlists());
    syncShortlists();
    return subscribeShortlists(syncShortlists);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadSharedReport() {
      const { shareId, reportId } = sharedParams;
      if (!shareId && !reportId) return;

      try {
        const apiWithShare = reportsApi as typeof reportsApi & {
          getSharedReport?: (args: {
            shareId?: string;
            reportId?: string;
          }) => Promise<ExtendedReportDto | null>;
        };

        const dto =
          (shareId && apiWithShare.getSharedReport
            ? await apiWithShare
                .getSharedReport({ shareId, reportId })
                .catch(() => null)
            : null) ??
          (reportId
            ? ((await reportsApi
                .getReport(reportId)
                .catch(() => null)) as ExtendedReportDto | null)
            : null) ??
          (reportId
            ? ((await reportsApi
                .getConsolidatedResult(reportId)
                .catch(() => null)) as ExtendedReportDto | null)
            : null);

        if (cancelled) return;

        if (!dto) {
          setBannerMessage(
            `Shared report ${reportId || shareId} was not found from the API. Checking local and admin snapshots.`,
          );
          return;
        }

        const mapped = mapReportDtoToCandidateRow(dto);
        setRemoteSharedCandidates((prev) => ({
          ...prev,
          [normalizeId(mapped.id)]: mapped,
          ...(mapped.reportId
            ? { [normalizeId(mapped.reportId)]: mapped }
            : {}),
        }));
        setSelectedCandidate(mapped);
        setActiveNav('candidate-dossier');
      } catch {
        // Keep existing snapshot candidates if request fails
      }
    }

    void loadSharedReport();
    return () => {
      cancelled = true;
    };
  }, [sharedParams]);

  const mergedCandidates = useMemo<VettedCandidateRow[]>(() => {
    const byKey = new Map<string, VettedCandidateRow>();

    for (const row of vettedCandidates) {
      byKey.set(normalizeId(row.id), row);
      if (row.reportId) byKey.set(normalizeId(row.reportId), row);
      if (row.candidateId) byKey.set(normalizeId(row.candidateId), row);
    }

    for (const released of adminSnapshot.releasedResults) {
      const existing =
        byKey.get(normalizeId(released.submissionId)) ??
        byKey.get(normalizeId(`report-${released.submissionId}`)) ??
        Array.from(byKey.values()).find(
          (item) =>
            normalizeId(item.reportId) ===
            normalizeId(`report-${released.submissionId}`),
        );
      const matchedSub = adminSnapshot.submissions.find(
        (s) =>
          normalizeId(s.id) === normalizeId(released.submissionId) ||
          normalizeId(s.candidateId) === normalizeId(released.candidateId),
      );
      const enrichedReleased: CandidateReleasedResultSync = {
        ...released,
        candidateEmail:
          released.candidateEmail ||
          matchedSub?.candidateEmail ||
          matchedSub?.profile?.email ||
          existing?.candidateEmail,
      };
      const mapped = mapReleasedSyncToCandidateRow(enrichedReleased, existing);
      byKey.set(normalizeId(mapped.id), mapped);
      if (mapped.reportId) byKey.set(normalizeId(mapped.reportId), mapped);
      if (mapped.candidateId)
        byKey.set(normalizeId(mapped.candidateId), mapped);
    }

    for (const remote of Object.values(remoteSharedCandidates)) {
      const existing =
        byKey.get(normalizeId(remote.id)) ??
        (remote.reportId
          ? byKey.get(normalizeId(remote.reportId))
          : undefined);
      const merged = mergeCandidateRow(existing, remote);
      byKey.set(normalizeId(merged.id), merged);
      if (merged.reportId) byKey.set(normalizeId(merged.reportId), merged);
      if (merged.candidateId)
        byKey.set(normalizeId(merged.candidateId), merged);
    }

    const unique = new Map<string, VettedCandidateRow>();
    for (const row of byKey.values()) {
      unique.set(row.id, row);
    }
    return Array.from(unique.values());
  }, [
    vettedCandidates,
    adminSnapshot.releasedResults,
    adminSnapshot.submissions,
    remoteSharedCandidates,
  ]);

  useEffect(() => {
    const activeRecords = sharedShortlists.filter(
      (rec) =>
        rec.stage === 'shortlisted' ||
        rec.stage === 'reviewing' ||
        rec.stage === 'interview',
    );

    const matchedIds: string[] = [];
    const rows: ShortlistedRow[] = activeRecords.map((rec) => {
      const candidate = mergedCandidates.find(
        (c) =>
          normalizeId(c.id) === normalizeId(rec.submissionId) ||
          normalizeId(c.id) === normalizeId(rec.id) ||
          (Boolean(rec.candidateId) &&
            normalizeId(c.candidateId) === normalizeId(rec.candidateId)) ||
          (Boolean(rec.candidateEmail) &&
            normalizeId(c.candidateEmail) === normalizeId(rec.candidateEmail)),
      );
      if (candidate) matchedIds.push(candidate.id);
      matchedIds.push(rec.id);

      const statusPill =
        rec.stage === 'interview'
          ? 'Interview invite sent'
          : rec.stage === 'reviewing'
            ? 'Availability confirmed'
            : 'Shortlisted';

      const resolvedJobId = rec.jobId ?? rec.sprintId ?? '';

      return {
        id: candidate?.id ?? rec.id,
        submissionId: rec.submissionId || rec.id,
        candidateId: rec.candidateId ?? candidate?.candidateId,
        candidateEmail: rec.candidateEmail ?? candidate?.candidateEmail,
        jobId: resolvedJobId,
        code: candidate?.code ?? rec.candidateName ?? rec.id,
        score: candidate?.score ?? '—',
        statusPill,
        statusTone: rec.stage === 'interview' ? 'blue' : 'teal',
        metaLine: candidate
          ? `${candidate.locationTrack} · ${candidate.duration}`
          : 'Synced shortlist',
        roleLine:
          rec.candidateName || candidate?.sprintName || 'Shortlisted candidate',
        track: candidate?.track ?? 'Backend',
        primaryAction:
          rec.stage === 'interview' ? 'Reschedule' : 'Send invite',
        primaryTone: 'blue',
      };
    });

    setShortlistedIds(Array.from(new Set(matchedIds)));
    setShortlistedRows(rows);
  }, [sharedShortlists, mergedCandidates]);

  const taskBindingsByJobId = useMemo(
    () => readEmployerTaskBindings(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [postedJobs, backendTaskJobs],
  );

  const hydrateTasksFromApi = useCallback(async () => {
    setIsSyncingTasks(true);
    try {
      const remoteTasks = await tasksApi.list();
      const bindings = readEmployerTaskBindings();
      const localMap = new Map<string, PostedJobRow>();
      for (const job of readEmployerPostedJobs(activeEmployerId)) {
        localMap.set(job.id, job);
      }

      const mappedJobs: PostedJobRow[] = [];
      for (const task of remoteTasks) {
        if (!task.taskId) continue;
        const matchedEntry = Object.entries(bindings).find(
          ([, b]) => b.taskId === task.taskId,
        );
        const localJobId = matchedEntry?.[0] ?? `task-${task.taskId}`;
        const existing =
          localMap.get(localJobId) ?? localMap.get(`task-${task.taskId}`);

        writeEmployerTaskBinding(localJobId, {
          taskId: task.taskId,
          activeVersionId: task.activeVersionId,
          latestDraftVersionId: task.latestDraftVersionId,
          versions: task.versions,
        });

        mappedJobs.push(mapTaskRecordToPostedJob(task, existing));
      }

      setBackendTaskJobs(mappedJobs);
    } catch {
      // Keep local employer openings if backend task list is unavailable
    } finally {
      setIsSyncingTasks(false);
    }
  }, [activeEmployerId]);

  useEffect(() => {
    void hydrateTasksFromApi();
  }, [hydrateTasksFromApi]);

  const resetPostJobForm = useCallback(() => {
    setEditingJobId(null);
    setJobTitle('');
    setCompanyName('');
    setCompensationRange('');
    setJobLocation('');
    setWorkType('');
    setRoleSummary('');
    setSprintChallenge('');
    setObjectiveText('');
    setApiIntegrationText('');
    setDeliverablesList([]);
    setRoleExpectationsText('');
    setRequirementsList([]);
    setSprintDurationMinutes('');
    setRubricRows([]);
    setAntiMalpracticeTelemetry(false);
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [activeNav, location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  useEffect(() => {
    const syncWorkspaceState = () => {
      const session = readActiveEmployerSession();
      const nextEmployerId = resolveEmployerScopeId();
      const nextCandidates = readSubmittedCandidatesFromStorage();

      setActiveEmployerId(nextEmployerId);
      setSavedDraft(readEmployerSprintDraft(nextEmployerId));
      setPostedJobs(readEmployerPostedJobs(nextEmployerId));
      setVettedCandidates(nextCandidates);
      setSelectedCandidate((prev) => {
        if (nextCandidates.length === 0) return prev;
        if (!prev) return nextCandidates[0];
        return nextCandidates.find((c) => c.id === prev.id) ?? prev;
      });

      if (!session) return;
      if (session.contactName) setHiringLead(session.contactName);
      if (session.email) setWorkEmail(session.email);
      if (session.companyName) setProfileCompanyName(session.companyName);
    };

    syncWorkspaceState();
    window.addEventListener('storage', syncWorkspaceState);
    window.addEventListener('focus', syncWorkspaceState);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, syncWorkspaceState);
    return () => {
      window.removeEventListener('storage', syncWorkspaceState);
      window.removeEventListener('focus', syncWorkspaceState);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, syncWorkspaceState);
    };
  }, []);

  useEffect(() => {
    setSavedDraft(readEmployerSprintDraft(activeEmployerId));
  }, [activeEmployerId]);

  useEffect(() => {
    setActiveNav(resolveInitialSection(location.pathname, location.search));
  }, [location.pathname, location.search]);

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
          sprintBadge: stripFiveDaySuffix(
            isLive ? 'Live' : 'Closed · Role filled',
          ),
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
    for (const j of postedJobs) byId.set(j.id, j);
    for (const j of backendTaskJobs) {
      const existing = byId.get(j.id);
      byId.set(j.id, existing ? { ...j, ...existing } : j);
    }
    for (const j of ownedBackendJobs) {
      const existing = byId.get(j.id);
      byId.set(j.id, existing ? { ...j, ...existing } : j);
    }

    return Array.from(byId.values()).map((job) => {
      const metrics = metricsBySprintId[job.id];
      const cleanBadge = stripFiveDaySuffix(job.sprintBadge);
      if (!metrics) {
        return { ...job, sprintBadge: cleanBadge };
      }
      return {
        ...job,
        sprintBadge: cleanBadge,
        submissionsCount: metrics.submissionsCount,
        verifiedCount: metrics.verifiedCount,
        sprintSummary: `Sprint: ${job.sprintName} · ${metrics.submissionsCount} submissions · ${metrics.verifiedCount} verified`,
      };
    });
  }, [
    activeEmployerId,
    backendJobs,
    backendTaskJobs,
    postedJobs,
    profileCompanyName,
    workEmail,
  ]);

  const employerJobOptions = useMemo<EmployerJobOption[]>(
    () => allPostedJobs.map((job) => ({ id: job.id, title: job.title })),
    [allPostedJobs],
  );

  const medianScoreLabel = useMemo(() => {
    const publishedScores = mergedCandidates
      .filter((c) => c.reportPublished)
      .map((c) => c.scoreValue)
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
    if (publishedScores.length === 0) return '—';
    const mid = Math.floor(publishedScores.length / 2);
    const median =
      publishedScores.length % 2 === 0
        ? Math.round((publishedScores[mid - 1] + publishedScores[mid]) / 2)
        : publishedScores[mid];
    return `${median}/100`;
  }, [mergedCandidates]);

  const avgDurationLabel = useMemo(() => {
    if (mergedCandidates.length === 0) return '—';
    const total = mergedCandidates.reduce(
      (sum, c) => sum + (c.durationMinutes || 0),
      0,
    );
    return `${Math.max(1, Math.round(total / mergedCandidates.length))} min`;
  }, [mergedCandidates]);

  useEffect(() => {
    writeEmployerPostedJobs(activeEmployerId, postedJobs);
  }, [activeEmployerId, postedJobs]);

  useEffect(() => {
    const employerKey =
      activeEmployerId.trim().toLowerCase() || 'default-employer';
    for (const job of allPostedJobs) {
      publishEmployerJobToAdmin({
        id: job.id,
        employerId: employerKey,
        title: job.title.trim() || 'Open Role',
        roleTrack: job.sprintName.trim() || job.workType.trim() || 'General',
        status: job.status === 'Live' ? 'published' : 'paused',
        submissionCount: job.submissionsCount,
        createdAt: new Date().toISOString(),
      });
    }
  }, [activeEmployerId, allPostedJobs]);

  useEffect(() => {
    const email = workEmail.trim();
    const company = profileCompanyName.trim();
    if (!email && !company) return;

    const employerKey =
      activeEmployerId.trim().toLowerCase() || email.toLowerCase();

    publishEmployerProfileToAdmin({
      id: employerKey,
      companyName: company || 'Employer Workspace',
      contactName: hiringLead.trim() || 'Hiring Lead',
      email,
      verificationStatus: 'pending',
      updatedAt: new Date().toISOString(),
    });
  }, [activeEmployerId, hiringLead, profileCompanyName, workEmail]);

  const filteredCandidates = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    return mergedCandidates.filter((c) => {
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
  }, [mergedCandidates, trackFilter, candidateSearch]);

  const filteredPostedJobs = useMemo(() => {
    if (jobStatusFilter === 'Draft') return [];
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

  const showDraftOnPostedJobs = useMemo(() => {
    if (!savedDraft) return false;
    if (jobStatusFilter !== 'All roles' && jobStatusFilter !== 'Draft') {
      return false;
    }
    const q = jobSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      savedDraft.jobTitle.toLowerCase().includes(q) ||
      savedDraft.sprintChallenge.toLowerCase().includes(q) ||
      savedDraft.jobLocation.toLowerCase().includes(q)
    );
  }, [savedDraft, jobStatusFilter, jobSearch]);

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
  const draftJobsCount = savedDraft ? 1 : 0;

  const handleNavClick = useCallback(
    (section: EmployerSection) => {
      setMobileNavOpen(false);
      setBannerMessage(null);
      setSelectedJobForApplicants(null);
      const nextCandidates = readSubmittedCandidatesFromStorage();
      setVettedCandidates(nextCandidates);
      if (section === 'candidate-dossier' && mergedCandidates.length > 0) {
        setSelectedCandidate((prev) => {
          if (!prev) return mergedCandidates[0];
          return (
            mergedCandidates.find((c) => c.id === prev.id) ?? mergedCandidates[0]
          );
        });
      }
      setActiveNav(section);
      if (section === 'posted-jobs') {
        void refetchJobs();
        void hydrateTasksFromApi();
      }
    },
    [refetchJobs, hydrateTasksFromApi, mergedCandidates],
  );

  const handleLogout = useCallback(() => {
    setMobileNavOpen(false);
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

  const handleOpenDossier = useCallback((candidate: VettedCandidateRow) => {
    setMobileNavOpen(false);
    setSelectedCandidate(candidate);
    setSelectedJobForApplicants(null);
    setActiveNav('candidate-dossier');
  }, []);

  const handleToggleShortlist = useCallback(
    (candidateId: string) => {
      const candidate = mergedCandidates.find((c) => c.id === candidateId);
      if (candidate && !candidate.reportPublished) {
        setBannerMessage(
          `Cannot shortlist ${candidate.code} until their assessment report is graded and published.`,
        );
        return;
      }

      const employerKey =
        activeEmployerId.trim().toLowerCase() || 'default-employer';
      const linkedJobId = allPostedJobs[0]?.id ?? 'unassigned-job';
      const isCurrentlyShortlisted = shortlistedIds.includes(candidateId);

      if (isCurrentlyShortlisted) {
        removeShortlistRecord('employer', {
          id: candidateId,
          submissionId: candidate?.id ?? candidateId,
          candidateId: candidate?.candidateId,
          candidateEmail: candidate?.candidateEmail,
        });
        setBannerMessage(
          `Removed ${candidate?.code ?? candidateId} from shortlist.`,
        );
        return;
      }

      const submissionId = candidate?.id ?? candidateId;
      const candidateName = candidate?.roleTitle
        ? `${candidate.code} (${candidate.roleTitle})`
        : candidateId;

      const payload = {
        id: candidateId,
        submissionId,
        candidateId: candidate?.candidateId,
        candidateEmail: candidate?.candidateEmail,
        candidateName,
        roleTitle: candidate?.roleTitle,
        employerId: employerKey,
        jobId: linkedJobId,
        stage: 'shortlisted' as ShortlistStage,
        updatedAt: new Date().toISOString(),
      };

      upsertShortlistRecord('employer', payload);
      publishShortlistedCandidateToAdmin(payload);
      syncEmployerShortlistToCandidateSnapshot({
        submissionId: payload.submissionId,
        candidateId: payload.candidateId,
        candidateEmail: payload.candidateEmail,
        jobId: payload.jobId,
        updatedAt: payload.updatedAt,
      });
    },
    [activeEmployerId, allPostedJobs, mergedCandidates, shortlistedIds],
  );

  const handleToggleJobAccess = useCallback(
    (jobId: string) => {
      const employerKey =
        activeEmployerId.trim().toLowerCase() || 'default-employer';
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
            sprintBadge: nextAccessOpen ? 'Live' : 'Closed · Locked',
          };
        });
        writeEmployerPostedJobs(activeEmployerId, updated);
        const toggled = updated.find((j) => j.id === jobId);
        if (toggled) {
          publishEmployerJobToAdmin({
            id: toggled.id,
            employerId: employerKey,
            title: toggled.title,
            roleTrack: toggled.sprintName || toggled.workType || 'General',
            status: toggled.status === 'Live' ? 'published' : 'paused',
            submissionCount: toggled.submissionsCount,
            createdAt: new Date().toISOString(),
          });
        }
        return updated;
      });
    },
    [activeEmployerId],
  );

  const handleGenerateSprintDraft = useCallback(() => {
    const baseRole = jobTitle.trim();
    if (!baseRole) {
      setBannerMessage('Enter a job title first before generating a draft.');
      return;
    }
    const mins = sprintDurationMinutes.trim() || '30';
    setSprintChallenge(`${baseRole} — Practical Micro-Sprint`);
    setObjectiveText(
      `Implement a practical task for ${baseRole} within a ${mins}-minute window that enforces clear edge-case handling and returns clear responses.`,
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
    const draftPayload: SprintDraftPayload = {
      jobTitle: jobTitle.trim(),
      companyName: companyName.trim(),
      compensationRange: compensationRange.trim(),
      jobLocation: jobLocation.trim(),
      workType: workType.trim(),
      roleSummary: roleSummary.trim(),
      sprintChallenge: sprintChallenge.trim(),
      objectiveText: objectiveText.trim(),
      apiIntegrationText: apiIntegrationText.trim(),
      deliverablesList,
      roleExpectationsText: roleExpectationsText.trim(),
      requirementsList,
      sprintDurationMinutes: sprintDurationMinutes.trim(),
      rubricRows,
      antiMalpracticeTelemetry,
      savedAt: new Date().toISOString(),
    };

    const persisted = writeEmployerSprintDraft(activeEmployerId, draftPayload);
    if (!persisted) {
      setBannerMessage('Unable to save draft in browser storage.');
      return;
    }

    setSavedDraft(draftPayload);
    resetPostJobForm();
    const label =
      draftPayload.jobTitle || draftPayload.sprintChallenge || 'Untitled draft';
    setBannerMessage(
      `Saved "${label}" to draft. Form cleared for next entry.`,
    );
  }, [
    activeEmployerId,
    jobTitle,
    companyName,
    compensationRange,
    jobLocation,
    workType,
    roleSummary,
    sprintChallenge,
    objectiveText,
    apiIntegrationText,
    deliverablesList,
    roleExpectationsText,
    requirementsList,
    sprintDurationMinutes,
    rubricRows,
    antiMalpracticeTelemetry,
    resetPostJobForm,
  ]);

  const handleEditDraft = useCallback(() => {
    if (!savedDraft) return;
    setJobTitle(savedDraft.jobTitle ?? '');
    setCompanyName(savedDraft.companyName ?? '');
    setCompensationRange(savedDraft.compensationRange ?? '');
    setJobLocation(savedDraft.jobLocation ?? '');
    setWorkType(savedDraft.workType ?? '');
    setRoleSummary(savedDraft.roleSummary ?? '');
    setSprintChallenge(savedDraft.sprintChallenge ?? '');
    setObjectiveText(savedDraft.objectiveText ?? '');
    setApiIntegrationText(savedDraft.apiIntegrationText ?? '');
    setDeliverablesList(
      Array.isArray(savedDraft.deliverablesList)
        ? savedDraft.deliverablesList
        : [],
    );
    setRoleExpectationsText(savedDraft.roleExpectationsText ?? '');
    setRequirementsList(
      Array.isArray(savedDraft.requirementsList)
        ? savedDraft.requirementsList
        : [],
    );
    setSprintDurationMinutes(savedDraft.sprintDurationMinutes ?? '');
    setRubricRows(
      Array.isArray(savedDraft.rubricRows) ? savedDraft.rubricRows : [],
    );
    setAntiMalpracticeTelemetry(Boolean(savedDraft.antiMalpracticeTelemetry));
    setBannerMessage(
      `Loaded draft "${savedDraft.jobTitle || savedDraft.sprintChallenge || 'Untitled draft'}" for editing.`,
    );
    setActiveNav('post-job');
  }, [savedDraft]);

  const handleDiscardDraft = useCallback(() => {
    clearEmployerSprintDraft(activeEmployerId);
    setSavedDraft(null);
    setBannerMessage('Removed saved draft.');
  }, [activeEmployerId]);

  const handlePublishJobAndSprint = useCallback(
    async (e: React.FormEvent) => {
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

      const trimmedTitle = jobTitle.trim();
      const trimmedSprint = sprintChallenge.trim();
      const resolvedCompany = companyName.trim() || profileCompanyName.trim();
      const resolvedLocation = jobLocation.trim();
      const resolvedComp = compensationRange.trim();
      const parsedMinutes = Number(sprintDurationMinutes);

      if (!trimmedTitle || !trimmedSprint) {
        setBannerMessage(
          'Please enter both a job title and a micro-sprint challenge before publishing.',
        );
        return;
      }

      if (!Number.isFinite(parsedMinutes) || parsedMinutes <= 0) {
        setBannerMessage(
          'Please enter a valid sprint timer duration in minutes.',
        );
        return;
      }

      const deliverableLabels = deliverablesList
        .map((d) => d.label.trim())
        .filter(Boolean);
      if (deliverableLabels.length === 0) {
        setBannerMessage('Add at least one deliverable before publishing.');
        return;
      }

      const validRubrics = rubricRows.filter(
        (r) => r.name.trim().length > 0 && Number(r.weight) > 0,
      );
      if (validRubrics.length === 0) {
        setBannerMessage(
          'Add at least one evaluation rubric criterion with a weight greater than 0.',
        );
        return;
      }

      const backendRubric = toBackendRubric(validRubrics);
      const rubricCheck = validateRubricForPublish(backendRubric);
      if (!rubricCheck.valid) {
        setBannerMessage(rubricCheck.errors.join(' '));
        return;
      }

      const jobId = editingJobId || `job-${Date.now()}`;
      const employerKey =
        activeEmployerId.trim().toLowerCase() || 'default-employer';
      const durationMinutes = parsedMinutes;
      setEmployerSprintDuration(jobId, Math.round(durationMinutes * 60));

      const formattedInstructions = requirementsList
        .map((req) => (req.detail ? `${req.title}: ${req.detail}` : req.title))
        .filter(Boolean);

      const instructions =
        formattedInstructions.length > 0
          ? formattedInstructions
          : [
              objectiveText.trim(),
              apiIntegrationText.trim(),
              roleExpectationsText.trim(),
              ...deliverableLabels,
            ].filter(Boolean);

      const starterResources = deliverableLabels.map((label, idx) => ({
        file: `deliverable_${idx + 1}.md`,
        tag: label,
      }));

      const fallbackBrief: PublishedEmployerJobBrief = {
        id: jobId,
        sprintId: jobId,
        title: trimmedTitle,
        company: resolvedCompany || 'Employer Workspace',
        location: resolvedLocation || 'Remote',
        workType: workType.trim() || 'Remote',
        compensation: resolvedComp,
        sprintName: trimmedSprint,
        description: roleSummary.trim() || objectiveText.trim(),
        instructions,
        requirements: formattedInstructions,
        starterResources,
        rubric: validRubrics.map((r) => ({
          title: r.name.trim(),
          weight: `${r.weight}%`,
          description: `Evaluated at ${r.weight}% weight for ${trimmedSprint}.`,
        })),
      };

      setIsPublishingSprint(true);
      try {
        const bindings = readEmployerTaskBindings();
        const existingBinding = bindings[jobId];
        let taskRecord: TaskRecord;

        if (!existingBinding?.taskId) {
          taskRecord = await tasksApi.create({
            title: trimmedTitle,
            trackLabel: workType.trim() || 'Remote',
            companyOrOrg: resolvedCompany || 'Employer Workspace',
            description: fallbackBrief.description,
            durationMinutes,
            instructions,
            starterResources: starterResources.map((s) => ({
              fileName: s.file,
              tag: s.tag,
            })),
            rubric: backendRubric,
          });
        } else {
          taskRecord = await tasksApi.getById(existingBinding.taskId);
        }

        const draftVersion =
          taskRecord.versions.find(
            (v) => v.versionId === taskRecord.latestDraftVersionId,
          ) ?? taskRecord.versions.find((v) => v.status === 'draft');

        let targetVersionId = draftVersion?.versionId;

        if (!targetVersionId) {
          const createdVersion = await tasksApi.createVersion(
            taskRecord.taskId,
            {
              title: trimmedTitle,
              description: fallbackBrief.description,
              trackLabel: workType.trim() || 'Remote',
              durationMinutes,
              instructions,
              starterResources: starterResources.map((s) => ({
                fileName: s.file,
                tag: s.tag,
              })),
              rubric: backendRubric,
              cloneFromVersionId: taskRecord.activeVersionId,
            },
          );
          targetVersionId = createdVersion.versionId;
        } else {
          const updatedVersion = await tasksApi.updateDraftVersion(
            taskRecord.taskId,
            targetVersionId,
            {
              title: trimmedTitle,
              description: fallbackBrief.description,
              trackLabel: workType.trim() || 'Remote',
              durationMinutes,
              instructions,
              starterResources: starterResources.map((s) => ({
                fileName: s.file,
                tag: s.tag,
              })),
              rubric: backendRubric,
            },
          );
          targetVersionId = updatedVersion.versionId || targetVersionId;
        }

        const publishedVersion = await tasksApi.publishVersion(
          taskRecord.taskId,
          targetVersionId,
          { rubric: backendRubric },
          { skipClientRubricCheck: true },
        );

        const versionId = publishedVersion.versionId || targetVersionId;
        const versionNumber = publishedVersion.versionNumber ?? 1;

        writeEmployerTaskBinding(jobId, {
          taskId: taskRecord.taskId,
          activeVersionId: versionId,
          latestDraftVersionId: undefined,
        });

        savePublishedEmployerJobBrief({
          ...fallbackBrief,
          taskId: taskRecord.taskId,
          taskVersionId: versionId,
          taskVersionNumber: versionNumber,
        });

        const newJob: PostedJobRow = {
          id: jobId,
          title: trimmedTitle,
          company: resolvedCompany || 'Employer Workspace',
          location: resolvedLocation || 'Remote',
          compensation: resolvedComp,
          workType: workType.trim() || 'Remote',
          sprintName: `${trimmedSprint} · v${versionNumber}`,
          sprintBadge: 'Live',
          sprintSummary: `Sprint: ${trimmedSprint} · v${versionNumber} · 0 submissions · 0 verified`,
          submissionsCount: 0,
          verifiedCount: 0,
          status: 'Live',
          accessOpen: true,
        };

        setPostedJobs((prev) => {
          const updated = [newJob, ...prev.filter((j) => j.id !== jobId)];
          writeEmployerPostedJobs(activeEmployerId, updated);
          return updated;
        });
        publishEmployerJobToAdmin({
          id: newJob.id,
          employerId: employerKey,
          title: newJob.title,
          roleTrack: newJob.sprintName || newJob.workType || 'General',
          status: 'published',
          submissionCount: newJob.submissionsCount,
          createdAt: new Date().toISOString(),
        });
        clearEmployerSprintDraft(activeEmployerId);
        setSavedDraft(null);
        resetPostJobForm();
        await hydrateTasksFromApi();
        setActiveNav('posted-jobs');
        setBannerMessage(
          `Published "${newJob.title}" and micro-sprint (v${versionNumber}).`,
        );
      } catch (err) {
        savePublishedEmployerJobBrief(fallbackBrief);

        const newJob: PostedJobRow = {
          id: jobId,
          title: trimmedTitle,
          company: resolvedCompany || 'Employer Workspace',
          location: resolvedLocation || 'Remote',
          compensation: resolvedComp,
          workType: workType.trim() || 'Remote',
          sprintName: trimmedSprint,
          sprintBadge: 'Live',
          sprintSummary: `Sprint: ${trimmedSprint} · 0 submissions · 0 verified`,
          submissionsCount: 0,
          verifiedCount: 0,
          status: 'Live',
          accessOpen: true,
        };

        setPostedJobs((prev) => {
          const updated = [newJob, ...prev.filter((j) => j.id !== jobId)];
          writeEmployerPostedJobs(activeEmployerId, updated);
          return updated;
        });
        publishEmployerJobToAdmin({
          id: newJob.id,
          employerId: employerKey,
          title: newJob.title,
          roleTrack: newJob.sprintName || newJob.workType || 'General',
          status: 'published',
          submissionCount: newJob.submissionsCount,
          createdAt: new Date().toISOString(),
        });
        clearEmployerSprintDraft(activeEmployerId);
        setSavedDraft(null);
        resetPostJobForm();
        setActiveNav('posted-jobs');
        setBannerMessage(
          err instanceof Error
            ? `Published locally, but backend sync failed: ${err.message}`
            : 'Published locally, but backend sync failed.',
        );
      } finally {
        setIsPublishingSprint(false);
      }
    },
    [
      activeEmployerId,
      editingJobId,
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
      hydrateTasksFromApi,
      resetPostJobForm,
    ],
  );

  const visibleJobsError = useMemo(() => {
    if (!jobsError || isMissingRouteError(jobsError)) return null;
    return jobsError;
  }, [jobsError]);

  const activeDossierCandidate = useMemo(() => {
    if (sharedParams.reportId) {
      const target = normalizeId(sharedParams.reportId);
      const matched = mergedCandidates.find(
        (c) =>
          normalizeId(c.id) === target || normalizeId(c.reportId) === target,
      );
      if (matched) return matched;
    }
    if (selectedCandidate) {
      return (
        mergedCandidates.find(
          (c) =>
            normalizeId(c.id) === normalizeId(selectedCandidate.id) ||
            (c.reportId &&
              selectedCandidate.reportId &&
              normalizeId(c.reportId) ===
                normalizeId(selectedCandidate.reportId)),
        ) ?? selectedCandidate
      );
    }
    return mergedCandidates[0] ?? null;
  }, [mergedCandidates, selectedCandidate, sharedParams.reportId]);

  const formattedDraftTime = formatDraftTimestamp(savedDraft?.savedAt);

  const showMobilePostRoleButton =
    activeNav !== 'candidate-dossier' &&
    activeNav !== 'post-job' &&
    activeNav !== 'shortlisted';

  const sidebarBody = (
    <div className="flex min-h-0 flex-1 flex-col justify-between">
      <nav
        aria-label="Employer sidebar"
        className="flex-1 space-y-1 overflow-y-auto px-2.5 pt-3 pb-2"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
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

      <div className="shrink-0 space-y-2.5 border-t border-slate-100 bg-white p-3">
        <div className="flex items-center gap-2 px-1">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1F53C4]" />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#0F172A]">
              {hiringLead}
            </p>
            <p className="truncate text-[10px] text-slate-500">
              Hiring Lead · {profileCompanyName || 'Employer Workspace'}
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
    </div>
  );

  const activeJobOpeningsCard = (
    <section className="rounded-xl border border-slate-200/80 bg-white p-5">
      <div className="flex items-center justify-between gap-2">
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

      {allPostedJobs.filter((j) => j.status === 'Live').length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-center">
          <p className="text-xs font-bold text-[#0F172A]">
            No active job openings yet
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Publish a role to make its micro-sprint live for candidates.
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
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-xs font-bold text-[#0F172A]">
                      {job.title}
                    </span>
                    <span className="rounded-full bg-[#DCECE9] px-2 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                      Live
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-slate-500">
                    Sprint: {job.sprintName} · {job.submissionsCount} applicants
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
  );

  const defaultVettingStandardsCard = (
    <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A]">
            Default vetting standards
          </h2>
          <p className="text-[10px] text-slate-500">
            Applied automatically to new roles and micro-sprints you publish.
          </p>
        </div>
        <span className="text-[10px] text-slate-400">Synced</span>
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
            <span className="text-[10px] text-slate-400">/100</span>
          </div>
        </div>

        <div className="rounded-lg bg-[#F8FAFC] p-3">
          <p className="text-[10px] font-medium text-slate-500">
            Anti-malpractice
          </p>
          <input
            type="text"
            value={antiMalpracticeMode}
            onChange={(e) => setAntiMalpracticeMode(e.target.value)}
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
            onChange={(e) => setDefaultSprintWindow(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
          />
        </div>
      </div>
    </section>
  );

  const companyTeamSettingsCard = (
    <section className="min-w-0 space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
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
            const normalizedId =
              activeEmployerId.trim().toLowerCase() ||
              workEmail.trim().toLowerCase() ||
              'default-employer';
            const normalizedCompany =
              profileCompanyName.trim() || 'Employer Workspace';
            const normalizedLead = hiringLead.trim() || 'Hiring Lead';
            const normalizedEmail = workEmail.trim();

            persistEmployerProfileRecord(normalizedId, {
              contactName: normalizedLead,
              email: normalizedEmail,
              companyName: normalizedCompany,
            });
            publishEmployerProfileToAdmin({
              id: normalizedId,
              companyName: normalizedCompany,
              contactName: normalizedLead,
              email: normalizedEmail,
              verificationStatus: 'pending',
              updatedAt: new Date().toISOString(),
            });
            if (profileCompanyName.trim()) {
              setCompanyName(profileCompanyName.trim());
            }
            if (!sprintDurationMinutes.trim()) {
              const parsedWindow = Number.parseInt(defaultSprintWindow, 10);
              if (Number.isFinite(parsedWindow) && parsedWindow > 0) {
                setSprintDurationMinutes(String(parsedWindow));
              }
            }
            setBannerMessage('Saved company & hiring lead settings.');
          }}
          className="w-full rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A]"
        >
          Save settings
        </button>
      </div>
    </section>
  );

  return (
    <div className="min-h-screen bg-[#F4F8F7] text-[#0F172A]">
      <aside className="hidden border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-72 lg:flex-col">
        <div className="flex h-16 shrink-0 items-center overflow-hidden border-b border-slate-100 px-4">
          <div className="pointer-events-none min-w-0 select-none">
            <BrandLogo compact />
          </div>
        </div>
        {sidebarBody}
      </aside>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Employer navigation menu"
        >
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-slate-100 px-4">
              <div className="pointer-events-none min-w-0 select-none">
                <BrandLogo compact />
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="shrink-0 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarBody}
          </aside>
        </div>
      )}

      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-72">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-slate-200/80 bg-[#F4F8F7]/95 px-3 backdrop-blur sm:px-4 lg:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="pointer-events-none min-w-0 select-none">
              <BrandLogo compact />
            </div>
          </div>
          {showMobilePostRoleButton && (
            <button
              type="button"
              onClick={() => handleNavClick('post-job')}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2B46A8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#22388A]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Post role</span>
            </button>
          )}
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 pt-5 pb-8 sm:px-6">
          {(jobsLoading || isSyncingTasks) && (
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
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#1F53C4]/20 bg-[#E8ECFA] px-4 py-2 text-xs font-medium text-[#1F53C4]">
              <span className="min-w-0">{bannerMessage}</span>
              <button
                type="button"
                onClick={() => setBannerMessage(null)}
                className="shrink-0 text-[11px] font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 1. VETTED CANDIDATE POOL */}
          {activeNav === 'vetted-talent' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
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
                  className="hidden items-center gap-1.5 rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A] sm:inline-flex"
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
                    {mergedCandidates.length}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {mergedCandidates.length === 0
                      ? 'No candidate submissions yet'
                      : 'Verified workspace & shared reports'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Median rubric score
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#0B7B71]">
                    {medianScoreLabel}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {mergedCandidates.some((c) => c.reportPublished)
                      ? 'Median across published reports'
                      : 'Appears once sprints are published'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Avg completion time
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-[#2B46A8]">
                    {avgDurationLabel}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {mergedCandidates.length > 0
                      ? 'Recorded in workspace session'
                      : 'No completed sprints recorded'}
                  </p>
                </div>
              </div>

              <section className="rounded-xl border border-slate-200/80 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                          className="min-w-0 rounded-lg bg-[#F8FAFC] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                            <span className="rounded-full bg-[#DCECE9] px-2 py-0.5 font-semibold text-[#0B7B71]">
                              {stripFiveDaySuffix(job.sprintBadge)}
                            </span>
                            <span className="font-semibold text-[#1F53C4]">
                              {job.submissionsCount} submissions
                            </span>
                          </div>
                          <p className="mt-2 truncate text-xs font-bold text-[#0F172A]">
                            {job.title}
                          </p>
                          <p className="truncate text-[10px] text-slate-500">
                            Sprint: {job.sprintName}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                            <span className="truncate">{job.location}</span>
                            <button
                              type="button"
                              onClick={() => handleNavClick('post-job')}
                              className="shrink-0 font-semibold text-[#1F53C4] hover:underline"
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
                    <table className="w-full min-w-[640px] border-collapse text-left">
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
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  !cand.reportPublished
                                    ? 'bg-amber-50 text-amber-700'
                                    : cand.scoreTone === 'teal'
                                      ? 'bg-[#0B7B71] text-white'
                                      : 'bg-[#2B46A8] text-white'
                                }`}
                              >
                                {cand.score}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                                  cand.integrity === 'Flagged'
                                    ? 'bg-rose-50 text-rose-700'
                                    : cand.integrity === 'Verified'
                                      ? 'bg-[#DCECE9] text-[#0B7B71]'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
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

          {/* 2. POSTED JOBS & SPRINTS */}
          {activeNav === 'posted-jobs' && !selectedJobForApplicants && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    Posted jobs &amp; sprints
                  </h1>
                  <p className="text-xs text-slate-500">
                    View every role you have published, monitor sprint
                    submissions, and close access once a candidate is hired.
                  </p>
                </div>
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
                        ['Draft', `Draft (${draftJobsCount})`],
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

                {!showDraftOnPostedJobs && filteredPostedJobs.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-8 text-center">
                    <p className="text-xs font-bold text-[#0F172A]">
                      {jobStatusFilter === 'Draft'
                        ? 'No draft sprints saved'
                        : 'No posted jobs or sprints yet'}
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-[11px] text-slate-500">
                      {jobStatusFilter === 'Draft'
                        ? 'Save a draft from Post job & sprint to see it listed here.'
                        : 'You have not posted any job openings yet. Publish a role and micro-sprint to start receiving verified submissions.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {showDraftOnPostedJobs && savedDraft && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-3.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[10px]">
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                              Draft
                            </span>
                            {savedDraft.compensationRange && (
                              <span className="font-semibold text-[#1F53C4]">
                                {savedDraft.compensationRange}
                              </span>
                            )}
                            {savedDraft.jobLocation && (
                              <span className="text-slate-500">
                                {savedDraft.jobLocation}
                              </span>
                            )}
                            {formattedDraftTime && (
                              <span className="text-slate-500">
                                Saved {formattedDraftTime}
                              </span>
                            )}
                          </div>

                          <h3 className="mt-1 truncate text-xs font-bold text-[#0F172A]">
                            {savedDraft.jobTitle || 'Untitled role draft'}
                          </h3>
                          <p className="truncate text-[10px] text-slate-500">
                            Sprint:{' '}
                            {savedDraft.sprintChallenge || 'Untitled sprint'}
                            {savedDraft.sprintDurationMinutes
                              ? ` · ${savedDraft.sprintDurationMinutes} min`
                              : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleEditDraft}
                            className="rounded-lg bg-[#2B46A8] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#22388A]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={handleDiscardDraft}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Discard draft
                          </button>
                        </div>
                      </div>
                    )}

                    {filteredPostedJobs.map((job) => {
                      const binding = taskBindingsByJobId[job.id];
                      return (
                        <div
                          key={job.id}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3.5 ${
                            job.status === 'Closed' ? 'opacity-85' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[10px]">
                              <span
                                className={`rounded-full px-2 py-0.5 font-semibold ${
                                  job.status === 'Live'
                                    ? 'bg-[#DCECE9] text-[#0B7B71]'
                                    : 'bg-[#E2E8F0] text-slate-600'
                                }`}
                              >
                                {stripFiveDaySuffix(job.sprintBadge)}
                              </span>
                              {job.compensation && (
                                <span className="font-semibold text-[#1F53C4]">
                                  {job.compensation}
                                </span>
                              )}
                              <span className="text-slate-500">
                                {job.location}
                              </span>
                              {binding?.taskId && (
                                <span className="font-mono text-slate-400">
                                  task:{binding.taskId.slice(0, 8)}
                                </span>
                              )}
                            </div>

                            <h3 className="mt-1 truncate text-xs font-bold text-[#0F172A]">
                              {job.title}
                            </h3>
                            <p className="truncate text-[10px] text-slate-500">
                              {job.sprintSummary}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {job.status === 'Live' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentBinding =
                                      taskBindingsByJobId[job.id];
                                    setEditingJobId(job.id);
                                    setJobTitle(job.title);
                                    setCompanyName(job.company);
                                    setJobLocation(job.location);
                                    setCompensationRange(job.compensation);
                                    setWorkType(job.workType);
                                    setSprintChallenge(job.sprintName);
                                    setRoleSummary(job.sprintSummary);
                                    if (currentBinding?.taskId) {
                                      void tasksApi
                                        .getById(currentBinding.taskId)
                                        .then((task) => {
                                          writeEmployerTaskBinding(job.id, {
                                            taskId: task.taskId,
                                            activeVersionId:
                                              task.activeVersionId,
                                            latestDraftVersionId:
                                              task.latestDraftVersionId,
                                            versions: task.versions,
                                          });
                                          const latestVer =
                                            task.versions.find(
                                              (v) =>
                                                v.versionId ===
                                                task.activeVersionId,
                                            ) ?? task.versions[0];
                                          if (latestVer?.durationMinutes) {
                                            setSprintDurationMinutes(
                                              String(latestVer.durationMinutes),
                                            );
                                          }
                                          if (
                                            Array.isArray(latestVer?.rubric) &&
                                            latestVer.rubric.length > 0
                                          ) {
                                            setRubricRows(
                                              latestVer.rubric.map((r, i) => ({
                                                id: r.id || `rubric-${i + 1}`,
                                                name: r.title,
                                                weight: Number(r.weight) || 0,
                                              })),
                                            );
                                          }
                                        })
                                        .catch(() => {
                                          // Keep local form fields if fetch fails
                                        });
                                    }
                                    setActiveNav('post-job');
                                  }}
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  Edit sprint
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedJobForApplicants(job)
                                  }
                                  className="rounded-lg bg-[#DCE3F8] px-3 py-1.5 text-[11px] font-semibold text-[#1F53C4] hover:bg-[#CBD5F5]"
                                >
                                  View applicants
                                </button>
                                <div className="flex shrink-0 items-center gap-1.5 pl-1 text-[10px] text-slate-500">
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
                                {mergedCandidates[0] && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenDossier(mergedCandidates[0])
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
                      );
                    })}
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

                {mergedCandidates.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-xs text-slate-500">
                    No applicants have submitted this sprint yet.
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {mergedCandidates.map((cand) => (
                      <div
                        key={cand.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#0F172A]">
                            {cand.code} · {cand.score}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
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
            <form
              onSubmit={(e) => void handlePublishJobAndSprint(e)}
              className="space-y-4"
            >
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  {editingJobId
                    ? 'Update role & publish new sprint version'
                    : 'Publish a job opening & micro-sprint'}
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
                    placeholder="e.g., Junior Backend Engineer (Node.js)"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                      placeholder="e.g., KoraPay"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Compensation range{' '}
                      <span className="font-normal text-slate-400">
                        (Optional)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={compensationRange}
                      onChange={(e) => setCompensationRange(e.target.value)}
                      placeholder="e.g., ₦250,000 / month"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                      placeholder="e.g., Lagos, NG or Remote"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                      placeholder="e.g., Remote, Hybrid, On-site"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                      placeholder="e.g., 30 or 45"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                    placeholder="Describe the role responsibilities, stack, and expectations..."
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
                  />
                </div>
              </section>

              <section className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                    placeholder="e.g., API Rate-Limiter Middleware"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                      placeholder="What should the candidate build or solve?"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-700 placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                      placeholder="Integration or fallback expectations..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-700 placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                              id: `del-${Date.now()}-${prev.length}`,
                              label: '',
                            },
                          ])
                        }
                        className="text-[10px] font-semibold text-[#1F53C4] hover:underline"
                      >
                        + Add deliverable
                      </button>
                    </div>
                    {deliverablesList.length === 0 ? (
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        No deliverables added yet. Click &ldquo;+ Add
                        deliverable&rdquo; to define expected outputs.
                      </p>
                    ) : (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {deliverablesList.map((del) => (
                          <span
                            key={del.id}
                            className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                          >
                            <input
                              type="text"
                              value={del.label}
                              placeholder="Deliverable name"
                              onChange={(e) =>
                                setDeliverablesList((prev) =>
                                  prev.map((item) =>
                                    item.id === del.id
                                      ? { ...item, label: e.target.value }
                                      : item,
                                  ),
                                )
                              }
                              className="w-28 min-w-0 bg-transparent text-[11px] text-slate-700 placeholder:text-slate-400 focus:outline-none"
                            />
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
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F172A]">
                      Role Expectations
                    </label>
                    <input
                      type="text"
                      value={roleExpectationsText}
                      onChange={(e) => setRoleExpectationsText(e.target.value)}
                      placeholder="Key engineering or design expectations..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-700 placeholder:text-slate-400 focus:border-[#2B46A8] focus:outline-none"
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
                              id: `req-${Date.now()}-${prev.length}`,
                              title: '',
                              detail: '',
                            },
                          ])
                        }
                        className="text-[10px] font-semibold text-[#1F53C4] hover:underline"
                      >
                        + Add requirement
                      </button>
                    </div>

                    {requirementsList.length === 0 ? (
                      <p className="text-[11px] text-slate-400">
                        No requirements added yet. Click &ldquo;+ Add
                        requirement&rdquo; to specify rules.
                      </p>
                    ) : (
                      requirementsList.map((req) => (
                        <div
                          key={req.id}
                          className="grid grid-cols-1 gap-2 rounded-md border border-slate-200/80 bg-white p-2.5 sm:grid-cols-12"
                        >
                          <input
                            type="text"
                            value={req.title}
                            placeholder="Requirement title"
                            onChange={(e) =>
                              setRequirementsList((prev) =>
                                prev.map((item) =>
                                  item.id === req.id
                                    ? { ...item, title: e.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-800 placeholder:font-normal placeholder:text-slate-400 sm:col-span-4"
                          />
                          <div className="flex items-center gap-1.5 sm:col-span-8">
                            <input
                              type="text"
                              value={req.detail}
                              placeholder="Expected behavior and edge cases"
                              onChange={(e) =>
                                setRequirementsList((prev) =>
                                  prev.map((item) =>
                                    item.id === req.id
                                      ? { ...item, detail: e.target.value }
                                      : item,
                                  ),
                                )
                              }
                              className="w-full min-w-0 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-700 placeholder:text-slate-400"
                            />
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
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F172A]">
                      Evaluation rubric
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setRubricRows((prev) => [
                            ...prev,
                            {
                              id: `r-${Date.now()}-${prev.length}`,
                              name: '',
                              weight: 0,
                            },
                          ])
                        }
                        className="text-[10px] font-semibold text-[#1F53C4] hover:underline"
                      >
                        + Add criterion
                      </button>
                      <span className="text-[11px] font-semibold text-[#0B7B71]">
                        Total weight: {totalRubricWeight}%
                      </span>
                    </div>
                  </div>

                  {rubricRows.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      No rubric criteria added yet. Click &ldquo;+ Add
                      criterion&rdquo; to set scoring weights.
                    </p>
                  ) : (
                    rubricRows.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-white px-3 py-2 text-xs sm:flex-nowrap"
                      >
                        <input
                          type="text"
                          value={row.name}
                          placeholder="Criterion name"
                          onChange={(e) =>
                            setRubricRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, name: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className="min-w-0 flex-1 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none"
                        />
                        <div className="flex shrink-0 items-center gap-1">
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
                        <button
                          type="button"
                          aria-label="Remove criterion"
                          onClick={() =>
                            setRubricRows((prev) =>
                              prev.filter((r) => r.id !== row.id),
                            )
                          }
                          className="shrink-0 p-1.5 text-slate-400 hover:text-slate-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <label className="flex items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3 text-xs">
                  <div className="min-w-0">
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
                    className="h-4 w-4 shrink-0 accent-[#2B46A8]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <p className="text-[10px] text-slate-500">
                    Ready to publish this role and sprint to Job Openings feed
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveToDraft}
                      className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Save to draft
                    </button>
                    <button
                      type="submit"
                      disabled={isPublishingSprint}
                      className="rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A] disabled:opacity-50"
                    >
                      {isPublishingSprint
                        ? 'Publishing...'
                        : 'Publish role & sprint'}
                    </button>
                  </div>
                </div>
              </section>
            </form>
          )}

          {/* 4. CANDIDATE DOSSIER */}
          {activeNav === 'candidate-dossier' && (
            <>
              {!activeDossierCandidate ? (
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
                  <section className="rounded-xl border border-slate-200/80 bg-white p-5">
                    <div className="flex flex-col gap-4 md:flex-row md:flex-nowrap md:items-start md:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {activeDossierCandidate.reportPublished ? (
                            <>
                              <span className="rounded-full bg-[#0B7B71] px-2.5 py-0.5 text-[10px] font-bold text-white">
                                {activeDossierCandidate.score}
                              </span>
                              <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                                Platform-verified report
                              </span>
                            </>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700">
                              Pending admin review
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400">
                            {activeDossierCandidate.submittedDate} ·{' '}
                            {activeDossierCandidate.duration}
                          </span>
                        </div>

                        <h1 className="text-lg font-bold text-[#0F172A]">
                          {activeDossierCandidate.code} Assessment Report
                        </h1>
                        <p className="text-[11px] text-slate-500">
                          {formatDossierSubtitle(
                            activeDossierCandidate.locationTrack,
                            activeDossierCandidate.sprintName,
                            activeDossierCandidate.submissionMethod,
                          )}
                        </p>
                      </div>

                      <div className="flex w-full shrink-0 flex-wrap items-center gap-2 md:w-auto md:flex-nowrap">
                        {mergedCandidates.length > 0 && (
                          <select
                            aria-label="Select candidate dossier"
                            value={activeDossierCandidate.id}
                            onChange={(e) => {
                              const next = mergedCandidates.find(
                                (c) => c.id === e.target.value,
                              );
                              if (next) handleOpenDossier(next);
                            }}
                            className="min-h-10 w-full truncate rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0F172A] md:w-64"
                          >
                            {mergedCandidates.map((cand) => (
                              <option key={cand.id} value={cand.id}>
                                {cand.code} — {cand.roleTitle}
                              </option>
                            ))}
                          </select>
                        )}
                        {activeDossierCandidate.reportPublished && (
                          <button
                            type="button"
                            onClick={() => {
                              handleToggleShortlist(activeDossierCandidate.id);
                              setBannerMessage(
                                `Updated shortlist status for ${activeDossierCandidate.code}.`,
                              );
                            }}
                            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A]"
                          >
                            {shortlistedIds.includes(
                              activeDossierCandidate.id,
                            ) ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Bookmark className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {shortlistedIds.includes(activeDossierCandidate.id)
                                ? 'Shortlisted for interview'
                                : 'Shortlist for interview'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="min-w-0 space-y-4 lg:col-span-7">
                      <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                        <div className="flex items-center justify-between">
                          <h2 className="text-sm font-bold text-[#0F172A]">
                            Standardised assessment results
                          </h2>
                          <span className="text-[10px] text-slate-400">
                            {activeDossierCandidate.reportPublished
                              ? `${activeDossierCandidate.criteria.length} scored criteria`
                              : 'Unpublished'}
                          </span>
                        </div>

                        <div className="space-y-3.5">
                          {activeDossierCandidate.criteria.map((crit, idx) => (
                            <div key={crit.label} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F172A]">
                                <span className="truncate">
                                  {crit.label} ({crit.weight})
                                </span>
                                <span
                                  className={`shrink-0 ${
                                    !activeDossierCandidate.reportPublished
                                      ? 'text-amber-700'
                                      : idx === 2
                                        ? 'text-[#2B46A8]'
                                        : 'text-[#0B7B71]'
                                  }`}
                                >
                                  {activeDossierCandidate.reportPublished
                                    ? `${crit.score}%`
                                    : 'Pending'}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${
                                    idx === 2 ? 'bg-[#2B46A8]' : 'bg-[#0B7B71]'
                                  }`}
                                  style={{
                                    width: `${
                                      activeDossierCandidate.reportPublished
                                        ? crit.score
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                              <p className="text-[11px] text-slate-500">
                                {crit.note}
                              </p>
                            </div>
                          ))}
                        </div>

                        {activeDossierCandidate.reportPublished &&
                          (activeDossierCandidate.strengths ||
                            activeDossierCandidate.improvements) && (
                            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                              {activeDossierCandidate.strengths && (
                                <div className="rounded-lg bg-[#F8FAFC] p-3 text-xs">
                                  <p className="font-bold text-[#0F172A]">
                                    Strengths
                                  </p>
                                  <p className="mt-1 text-[11px] text-slate-600">
                                    {activeDossierCandidate.strengths}
                                  </p>
                                </div>
                              )}
                              {activeDossierCandidate.improvements && (
                                <div className="rounded-lg bg-[#F8FAFC] p-3 text-xs">
                                  <p className="font-bold text-[#0F172A]">
                                    Next improvements
                                  </p>
                                  <p className="mt-1 text-[11px] text-slate-600">
                                    {activeDossierCandidate.improvements}
                                  </p>
                                </div>
                              )}
                            </div>
                          )}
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
                            {activeDossierCandidate.explanation}
                          </p>
                        </div>

                        {activeDossierCandidate.files.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-bold text-[#0F172A]">
                              Submitted files (
                              {activeDossierCandidate.files.length})
                            </p>
                            {activeDossierCandidate.files.map(
                              (file, fileIdx) => {
                                const fileLabel =
                                  file.name ?? `file-${fileIdx + 1}`;
                                const fileLang = file.language ?? 'text';
                                return (
                                  <div
                                    key={`${fileLabel}-${fileLang}-${fileIdx}`}
                                    className="overflow-hidden rounded-lg border border-slate-200/80 bg-[#F8FAFC]"
                                  >
                                    <div className="flex items-center justify-between border-b border-slate-200/70 bg-white px-3 py-1.5 text-[10px]">
                                      <span className="truncate font-mono font-semibold text-slate-900">
                                        {fileLabel}
                                      </span>
                                      <span className="shrink-0 text-slate-500">
                                        {fileLang}
                                      </span>
                                    </div>
                                    <pre className="max-h-48 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-800">
                                      {file.content}
                                    </pre>
                                  </div>
                                );
                              },
                            )}
                          </div>
                        )}

                        {activeDossierCandidate.uxScreens.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-bold text-[#0F172A]">
                              UX artboard states (
                              {activeDossierCandidate.uxScreens.length})
                            </p>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              {activeDossierCandidate.uxScreens.map((screen) => (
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

                    <div className="min-w-0 space-y-4 lg:col-span-5">
                      <section className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                          <ShieldCheck className="h-4 w-4 text-[#0B7B71]" />
                          <span>Anti-malpractice audit</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px]">
                          <span className="text-slate-600">
                            Deliverable progress
                          </span>
                          <span className="font-bold text-[#0B7B71]">
                            {activeDossierCandidate.commits}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px]">
                          <span className="text-slate-600">
                            Similarity &amp; plagiarism scan
                          </span>
                          <span className="font-bold text-[#0B7B71]">
                            {activeDossierCandidate.plagiarism}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-3 py-2 text-[11px]">
                          <span className="text-slate-600">
                            Original-work declaration
                          </span>
                          <span className="text-right font-bold text-[#0F172A]">
                            {activeDossierCandidate.declaration}
                          </span>
                        </div>
                      </section>

                      <section className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-5">
                        <div className="flex items-center justify-between">
                          <h2 className="text-xs font-bold text-[#0F172A]">
                            Admin note for hiring team
                          </h2>
                          <span className="text-[10px] font-medium text-slate-400">
                            Admin only
                          </span>
                        </div>

                        {activeDossierCandidate.adminNote ? (
                          <div className="rounded-lg bg-[#F8FAFC] p-3 text-[11px] leading-relaxed text-slate-700">
                            {activeDossierCandidate.adminNote}
                          </div>
                        ) : (
                          <p className="rounded-lg bg-[#F8FAFC] p-3 text-[11px] text-slate-500">
                            No admin note added yet. Only admins can publish
                            reviewer notes or feedback for the hiring team.
                          </p>
                        )}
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
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Calendar className="h-4 w-4 shrink-0 text-[#0B7B71]" />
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
                    onClick={() => {
                      const first = shortlistedRows[0];
                      const employerKey =
                        activeEmployerId.trim().toLowerCase() ||
                        'default-employer';
                      const payload = {
                        id: first.id,
                        submissionId: first.submissionId,
                        candidateId: first.candidateId,
                        candidateEmail: first.candidateEmail,
                        candidateName: first.code,
                        employerId: employerKey,
                        jobId:
                          first.jobId ||
                          allPostedJobs[0]?.id ||
                          'unassigned-job',
                        stage: 'interview' as ShortlistStage,
                        updatedAt: new Date().toISOString(),
                      };
                      upsertShortlistRecord('employer', payload);
                      publishShortlistedCandidateToAdmin(payload);
                      syncEmployerShortlistToCandidateSnapshot({
                        submissionId: payload.submissionId,
                        candidateId: payload.candidateId,
                        candidateEmail: payload.candidateEmail,
                        jobId: payload.jobId,
                        updatedAt: payload.updatedAt,
                      });
                      setBannerMessage(
                        `Sent calendar invite to ${first.code}.`,
                      );
                    }}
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
                  {(
                    [
                      'All tracks',
                      'Backend',
                      'Data Analysis',
                      'Product',
                    ] as const
                  ).map((track) => {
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
                  })}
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
                    {filteredShortlisted.map((row) => {
                      const matchedCandidate = mergedCandidates.find(
                        (c) => c.id === row.id,
                      );
                      return (
                        <div
                          key={row.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F8FAFC] p-3.5"
                        >
                          <div className="min-w-0 flex-1">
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

                            <h3 className="mt-1 truncate text-xs font-bold text-[#0F172A]">
                              {row.code}
                            </h3>
                            <p className="truncate text-[10px] text-slate-500">
                              {row.roleLine}{' '}
                              {row.scheduleLine && (
                                <span className="font-semibold text-[#1F53C4]">
                                  {row.scheduleLine}
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const employerKey =
                                  activeEmployerId.trim().toLowerCase() ||
                                  'default-employer';
                                const nextStage: ShortlistStage =
                                  row.primaryAction === 'Confirm availability'
                                    ? 'reviewing'
                                    : 'interview';
                                const payload = {
                                  id: row.id,
                                  submissionId: row.submissionId,
                                  candidateId: row.candidateId,
                                  candidateEmail: row.candidateEmail,
                                  candidateName: row.code,
                                  employerId: employerKey,
                                  jobId:
                                    row.jobId ||
                                    allPostedJobs[0]?.id ||
                                    'unassigned-job',
                                  stage: nextStage,
                                  updatedAt: new Date().toISOString(),
                                };
                                upsertShortlistRecord('employer', payload);
                                publishShortlistedCandidateToAdmin(payload);
                                syncEmployerShortlistToCandidateSnapshot({
                                  submissionId: payload.submissionId,
                                  candidateId: payload.candidateId,
                                  candidateEmail: payload.candidateEmail,
                                  jobId: payload.jobId,
                                  updatedAt: payload.updatedAt,
                                });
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
                            {(matchedCandidate ?? mergedCandidates[0]) && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenDossier(
                                    matchedCandidate ?? mergedCandidates[0],
                                  )
                                }
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                View dossier
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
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
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#2B46A8] text-sm font-bold text-white">
                    {profileCompanyName.slice(0, 2).toUpperCase() || 'EW'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="truncate text-xl font-bold text-[#0F172A]">
                        {profileCompanyName || 'Employer Workspace'}
                      </h1>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                        <Check className="h-3 w-3" />
                        <span>Verified employer</span>
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-500">
                      {industry || 'Industry not set'} ·{' '}
                      {hiringRegions || 'Location not set'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavClick('post-job')}
                  className="hidden items-center gap-1.5 rounded-lg bg-[#2B46A8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#22388A] sm:inline-flex"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Post job &amp; sprint</span>
                </button>
              </section>

              <div className="space-y-4 lg:hidden">
                {companyTeamSettingsCard}
                {defaultVettingStandardsCard}
                {activeJobOpeningsCard}
              </div>

              <div className="hidden grid-cols-1 gap-4 lg:grid lg:grid-cols-12">
                <div className="min-w-0 space-y-4 lg:col-span-7">
                  {activeJobOpeningsCard}
                  {defaultVettingStandardsCard}
                </div>
                <div className="min-w-0 lg:col-span-5">
                  {companyTeamSettingsCard}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default EmployerDashboard;