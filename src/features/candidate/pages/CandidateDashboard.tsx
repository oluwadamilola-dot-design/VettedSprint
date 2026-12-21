import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Download,
  LogOut,
  Menu,
  Play,
  Plus,
  Search,
  ShieldCheck,
  ThumbsUp,
  TrendingUp,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import { submissionsApi } from '../../../api/submissionsApi';
import { tasksApi, type TaskRecord } from '../../../api/tasksApi';
import {
  CANDIDATE_ADMIN_STORAGE_KEY,
  CANDIDATE_SYNC_EVENT,
  getReleasedResultForCandidate,
  subscribeCandidateAdminSnapshot,
  upsertCandidateApplication,
  upsertCandidateSubmission,
  type CandidateReleasedResultSync,
} from '../../../services/candidateAdminSync';
import {
  readCandidateShortlists,
  subscribeShortlists,
  type ShortlistSyncRecord,
} from '../../../services/shortlistSync';
import { mergeCandidateSubmissions } from '../../../utils/mergeCandidateSubmissions';
import {
  getRemoteTaskId,
  mapTaskRecordToJobOpening,
  mergeEmployerTasks,
  type VersionedJobOpening,
} from '../../../utils/mergeEmployerTasks';
import {
  ALL_TRACKS,
  EMPLOYER_JOBS_UPDATED_EVENT,
  JOB_OPENINGS,
  LOCATION_TIMEZONE_OPTIONS,
  NAV_ITEMS,
  TRACK_FILTERS,
  formatDurationMinutes,
  formatTimer,
  getCandidateTracks,
  getInitials,
  getSubmittedSprintIds,
  isSubmissionReportPublished,
  mergeEmployerJobOpenings,
  normalizeTrackFilter,
  prepareCandidateSprintLaunch,
  readAllSprintSubmissions,
  readStoredAuth,
  resolveNavFromLocation,
  resolveTrackOptionKey,
  resolveTrackOptionLabel,
  saveCandidateTracks,
  saveSprintSubmission,
  SUBMISSIONS_UPDATED_EVENT,
  type AssessmentFilter,
  type AssessmentHistoryItem,
  type AssessmentRowItem,
  type CandidateNavState,
  type CriterionScore,
  type FeedbackReportRecord,
  type JobOpeningItem,
  type NavSection,
  type SprintSubmissionRecord,
  type StoredAuthRecord,
  type TrackOption,
  type VerifiedSprintItem,
} from '../../../utils/candidateTracks';
import { useAssessmentTelemetry } from '../../../hooks/useAssessmentTelemetry';

function normalizeFingerprintText(value?: string): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeFingerprintList(items?: string[]): string[] {
  return (items ?? [])
    .map((item) => normalizeFingerprintText(item))
    .filter(Boolean)
    .sort();
}

export function getStarterDeliverableName(params: {
  explicitFilename?: string;
  employer?: string;
  roleTitle?: string;
  trackLabel?: string;
  taskTitle?: string;
}): string {
  const explicit = params.explicitFilename?.trim();
  if (
    explicit &&
    !/^deliverable_\d+\.md$/i.test(explicit) &&
    !/^app\.jsx$/i.test(explicit)
  ) {
    return explicit;
  }

  const slugify = (value?: string) =>
    (value ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

  const employerSlug = slugify(params.employer?.split(/[·,|/]/)[0]);
  const roleSlug = slugify(params.roleTitle);
  const taskSlug = slugify(params.taskTitle);
  const prefix =
    [employerSlug, roleSlug || taskSlug].filter(Boolean).join('_') ||
    'sprint_deliverable';

  const haystack = `${params.employer ?? ''} ${params.roleTitle ?? ''} ${params.trackLabel ?? ''} ${params.taskTitle ?? ''}`
    .toLowerCase();

  if (
    haystack.includes('feedback') &&
    (haystack.includes('tsx') ||
      haystack.includes('typescript') ||
      haystack.includes('react') ||
      haystack.includes('frontend'))
  ) {
    return `${prefix}_feedback.tsx`;
  }
  if (
    haystack.includes('frontend') ||
    haystack.includes('react') ||
    haystack.includes('ui')
  ) {
    return `${prefix}_App.jsx`;
  }
  if (
    haystack.includes('fullstack') ||
    haystack.includes('typescript') ||
    haystack.includes('next')
  ) {
    return `${prefix}_page.tsx`;
  }
  if (
    haystack.includes('backend') ||
    haystack.includes('api') ||
    haystack.includes('node')
  ) {
    return `${prefix}_server.ts`;
  }
  if (
    haystack.includes('python') ||
    haystack.includes('data') ||
    haystack.includes('ml')
  ) {
    return `${prefix}_solution.py`;
  }

  return `${prefix}.md`;
}

export function buildJobSprintFingerprintPayload(job: JobOpeningItem): string {
  const normalizedRubric = (job.rubric ?? [])
    .map((r) => ({
      title: normalizeFingerprintText(r.title),
      weight: normalizeFingerprintText(r.weight),
      description: normalizeFingerprintText(r.description),
    }))
    .filter((r) => r.title || r.weight || r.description)
    .sort((a, b) =>
      `${a.title}|${a.weight}|${a.description}`.localeCompare(
        `${b.title}|${b.weight}|${b.description}`,
      ),
    );

  return JSON.stringify({
    employer: normalizeFingerprintText(job.companyAndLocation),
    sprintId: normalizeFingerprintText(job.sprintId),
    title: normalizeFingerprintText(job.title),
    sprintName: normalizeFingerprintText(job.sprintName),
    trackLabel: normalizeFingerprintText(job.trackLabel),
    durationLabel: normalizeFingerprintText(job.durationLabel),
    description: normalizeFingerprintText(job.description),
    instructions: normalizeFingerprintList(job.instructions),
    starterResources: (job.starterResources ?? [])
      .map(
        (res) =>
          `${normalizeFingerprintText(res.file)}:${normalizeFingerprintText(res.tag)}`,
      )
      .sort(),
    rubric: normalizedRubric,
  });
}

function fnv1aHex(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export async function computeJobSprintFingerprint(
  job: JobOpeningItem,
): Promise<string> {
  const payload = buildJobSprintFingerprintPayload(job);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `fnv1a-${fnv1aHex(payload)}`;
}

export function findDuplicateSubmissionForJob(
  submissions: SprintSubmissionRecord[],
  job: JobOpeningItem,
  fingerprint?: string,
): SprintSubmissionRecord | null {
  return (
    submissions.find((record) => {
      const savedFp = record.sprintFingerprint ?? '';
      if (fingerprint && savedFp && savedFp === fingerprint) {
        return true;
      }

      const sameSprintId =
        Boolean(job.sprintId) &&
        normalizeFingerprintText(record.sprintId) ===
          normalizeFingerprintText(job.sprintId);
      const sameRole =
        normalizeFingerprintText(record.roleTitle) ===
        normalizeFingerprintText(job.title);
      const sameTrackOrSprint =
        normalizeFingerprintText(record.trackLabel) ===
          normalizeFingerprintText(job.sprintName) ||
        normalizeFingerprintText(record.trackLabel) ===
          normalizeFingerprintText(job.trackLabel);

      return Boolean(sameSprintId || (sameRole && sameTrackOrSprint));
    }) ?? null
  );
}

function buildOpeningDedupeKey(job: JobOpeningItem): string {
  const employer = normalizeFingerprintText(job.companyAndLocation);
  const title = normalizeFingerprintText(job.title);
  const sprintName = normalizeFingerprintText(job.sprintName);
  const description = normalizeFingerprintText(job.description);
  const duration = normalizeFingerprintText(job.durationLabel);
  const instructions = normalizeFingerprintList(job.instructions).join('|');
  const rubric = (job.rubric ?? [])
    .map(
      (r) =>
        `${normalizeFingerprintText(r.title)}:${normalizeFingerprintText(r.weight)}:${normalizeFingerprintText(r.description)}`,
    )
    .filter(Boolean)
    .sort()
    .join('|');

  return [
    employer,
    title,
    sprintName,
    description,
    duration,
    instructions,
    rubric,
  ].join('::');
}

function scoreOpeningCompleteness(job: JobOpeningItem): number {
  return (
    (job.description?.trim() ? 2 : 0) +
    (job.compensation?.trim() ? 2 : 0) +
    (job.instructions?.length ?? 0) +
    (job.starterResources?.length ?? 0) +
    (job.rubric?.length ?? 0) +
    (job.applicantsCount ?? 0)
  );
}

function isClosedOrLockedOpening(job: JobOpeningItem): boolean {
  const badge = normalizeFingerprintText(job.sprintBadge);
  return badge.includes('closed') || badge.includes('locked');
}

function deduplicateOpenJobOpenings(
  jobs: VersionedJobOpening[],
): VersionedJobOpening[] {
  const byKey = new Map<string, VersionedJobOpening>();

  for (const job of jobs) {
    if (isClosedOrLockedOpening(job)) continue;

    const key = buildOpeningDedupeKey(job);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, job);
      continue;
    }

    const existingScore = scoreOpeningCompleteness(existing);
    const nextScore = scoreOpeningCompleteness(job);
    const preferred = nextScore >= existingScore ? job : existing;
    const fallback = nextScore >= existingScore ? existing : job;

    byKey.set(key, {
      ...fallback,
      ...preferred,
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
      taskId: preferred.taskId ?? fallback.taskId,
      taskVersionId: preferred.taskVersionId ?? fallback.taskVersionId,
      taskVersionNumber:
        preferred.taskVersionNumber ?? fallback.taskVersionNumber,
    });
  }

  return Array.from(byKey.values());
}

function markSprintSubmittedInStorage(
  sprintId: string,
  finalElapsed: number,
  sprintFingerprint?: string,
): void {
  try {
    const existing = new Set(getSubmittedSprintIds());
    existing.add(sprintId);
    sessionStorage.setItem(
      'vettedsprint_submitted_sprints',
      JSON.stringify(Array.from(existing)),
    );
    sessionStorage.setItem('vettedsprint_sprint_submitted', 'true');
    sessionStorage.setItem('vettedsprint_submitted_sprint_id', sprintId);
    if (sprintFingerprint) {
      sessionStorage.setItem(
        `vettedsprint_submitted_fp_${sprintId}`,
        sprintFingerprint,
      );
    }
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

function setStartedSprint(sprintId: string, sprintFingerprint?: string): void {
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
    if (sprintFingerprint) {
      sessionStorage.setItem('vettedsprint_active_sprint_fp', sprintFingerprint);
    }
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
  syncedAdminResult?: CandidateReleasedResultSync | null,
): FeedbackReportRecord {
  const published = record.publishedReport;
  const overallScore =
    typeof syncedAdminResult?.score100 === 'number'
      ? Math.max(0, Math.min(100, Math.round(syncedAdminResult.score100)))
      : typeof published?.overallScore === 'number'
        ? Math.max(0, Math.min(100, Math.round(published.overallScore)))
        : 0;
  const durationLabel = formatDurationMinutes(record.elapsedSeconds);
  const submittedDate = new Date(record.submittedAt).toLocaleDateString();

  const criteria: CriterionScore[] =
    syncedAdminResult?.criteriaBreakdown &&
    syncedAdminResult.criteriaBreakdown.length > 0
      ? syncedAdminResult.criteriaBreakdown.map((c) => {
          const score100 = Math.round((c.score / 4) * 100);
          return {
            label: c.criterionName,
            weight: `${c.weight}%`,
            score: score100,
            maxScore: 100,
            note: c.notes || `Assessor level ${c.score}/4`,
            barColor: score100 >= 85 ? 'teal' : 'blue',
          };
        })
      : published?.criteria && published.criteria.length > 0
        ? published.criteria.map((c) => ({
            label: c.label,
            weight: c.weight,
            score: c.score,
            maxScore: c.maxScore || 100,
            note: c.note,
            barColor: c.barColor ?? (c.score >= 85 ? 'teal' : 'blue'),
          }))
        : [
            {
              label: 'Overall Admin Score',
              weight: '100%',
              score: overallScore,
              maxScore: 100,
              note:
                syncedAdminResult?.reportSummary?.trim() ||
                published?.reviewerNote?.trim() ||
                'Graded and published by admin.',
              barColor: overallScore >= 85 ? 'teal' : 'blue',
            },
          ];

  const reportId = record.reportId || record.submissionId;

  return {
    id: reportId,
    dropdownLabel: `${record.roleTitle} (${overallScore}/100)`,
    breadcrumbTrail: `Openings > ${record.roleTitle} > Submitted > Feedback Report`,
    overallScore,
    badgeText:
      syncedAdminResult?.decision ||
      published?.badgeText?.trim() ||
      (overallScore >= 70 ? 'Admin-verified sprint' : 'Reviewed sprint'),
    title: `${record.roleTitle} — Assessment Report`,
    metaSummary: `${record.trackLabel} · ${durationLabel} · Submitted ${submittedDate}`,
    criteriaCountLabel: `${criteria.length} scored ${criteria.length === 1 ? 'criterion' : 'criteria'}`,
    criteria,
    strengths:
      syncedAdminResult?.reportSummary?.trim() ||
      published?.strengths?.trim() ||
      'Reviewer strengths provided upon publication.',
    improvements:
      published?.improvements?.trim() ||
      'Continue documenting concurrency, failure recovery, and rollout tradeoffs.',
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

function normKey(value?: string | null): string {
  return (value ?? '').trim().toLowerCase();
}

function getShortlistRoleTitle(
  rec: ShortlistSyncRecord,
  jobLookup?: Map<string, VersionedJobOpening>,
): string {
  const job =
    jobLookup?.get(normKey(rec.jobId)) ||
    (rec.sprintId ? jobLookup?.get(normKey(rec.sprintId)) : undefined);
  return rec.roleTitle || job?.title || rec.jobId || 'Role opening';
}

function getShortlistCompanyName(
  rec: ShortlistSyncRecord,
  jobLookup?: Map<string, VersionedJobOpening>,
): string {
  const recExtra = rec as ShortlistSyncRecord & {
    companyName?: string;
    company?: string;
  };
  const job =
    jobLookup?.get(normKey(rec.jobId)) ||
    (rec.sprintId ? jobLookup?.get(normKey(rec.sprintId)) : undefined);
  return (
    recExtra.companyName ||
    recExtra.company ||
    job?.companyAndLocation ||
    'Partner Employer'
  );
}

export function CandidateDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const { reportId } = useParams();
  const locationState = (location.state as CandidateNavState | null) ?? null;

  const [employerJobsRevision, setEmployerJobsRevision] = useState(0);
  const [authRevision, setAuthRevision] = useState(0);
  const [adminSyncRevision, setAdminSyncRevision] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [shortlistDrawerOpen, setShortlistDrawerOpen] = useState(false);
  const [dismissedShortlistIds, setDismissedShortlistIds] = useState<string[]>(
    [],
  );
  const [submissions, setSubmissions] = useState<SprintSubmissionRecord[]>(() =>
    readAllSprintSubmissions(),
  );
  const [remoteTasks, setRemoteTasks] = useState<TaskRecord[]>([]);
  const [isSyncingSubmissions, setIsSyncingSubmissions] = useState(false);

  const syncSubmissionsFromBackend = useCallback(async () => {
    const localList = readAllSprintSubmissions();
    setIsSyncingSubmissions(true);

    try {
      const remoteList = await submissionsApi.listOwn();
      setSubmissions(mergeCandidateSubmissions(localList, remoteList));
    } catch {
      setSubmissions(localList);
    } finally {
      setIsSyncingSubmissions(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    tasksApi
      .list({ status: 'published' })
      .then((items) => {
        if (!cancelled) setRemoteTasks(items);
      })
      .catch(() => {
        // retain static and employer-merged openings on offline/auth error
      });
    return () => {
      cancelled = true;
    };
  }, [employerJobsRevision]);

  useEffect(() => {
    let cancelled = false;

    const refreshJobs = () => setEmployerJobsRevision((prev) => prev + 1);
    const refreshAuth = () => setAuthRevision((prev) => prev + 1);
    const refreshAdminSync = () => setAdminSyncRevision((prev) => prev + 1);
    const refreshSubmissions = () => {
      setSubmissions(readAllSprintSubmissions());
      if (!cancelled) {
        void syncSubmissionsFromBackend();
      }
    };

    void syncSubmissionsFromBackend();
    const unsubAdmin = subscribeCandidateAdminSnapshot(refreshAdminSync);
    const unsubShortlists = subscribeShortlists(refreshAdminSync);

    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === CANDIDATE_ADMIN_STORAGE_KEY) {
        refreshAdminSync();
      }
      refreshJobs();
      refreshSubmissions();
      refreshAuth();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refreshJobs);
    window.addEventListener('focus', refreshSubmissions);
    window.addEventListener('focus', refreshAdminSync);
    window.addEventListener(EMPLOYER_JOBS_UPDATED_EVENT, refreshJobs);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, refreshSubmissions);
    window.addEventListener(CANDIDATE_SYNC_EVENT, refreshAdminSync);

    return () => {
      cancelled = true;
      unsubAdmin();
      unsubShortlists();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refreshJobs);
      window.removeEventListener('focus', refreshSubmissions);
      window.removeEventListener('focus', refreshAdminSync);
      window.removeEventListener(EMPLOYER_JOBS_UPDATED_EVENT, refreshJobs);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, refreshSubmissions);
      window.removeEventListener(CANDIDATE_SYNC_EVENT, refreshAdminSync);
    };
  }, [syncSubmissionsFromBackend]);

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

  const syncedAdminResult = useMemo<CandidateReleasedResultSync | null>(
    () => getReleasedResultForCandidate({ candidateId }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidateId, adminSyncRevision],
  );

  const uniqueSubmissions = useMemo<SprintSubmissionRecord[]>(() => {
    const byId = new Map<string, SprintSubmissionRecord>();

    for (const sub of submissions) {
      if (!sub || typeof sub !== 'object') continue;
      const key = (
        sub.submissionId ||
        sub.reportId ||
        sub.sprintId ||
        ''
      ).trim();
      if (!key) continue;
      const existing = byId.get(key);
      byId.set(key, existing ? { ...existing, ...sub } : sub);
    }

    if (syncedAdminResult?.submissionId) {
      const syncKey = syncedAdminResult.submissionId.trim();
      const existing = byId.get(syncKey);
      if (!existing) {
        byId.set(syncKey, {
          submissionId: syncKey,
          sprintId: syncKey,
          reportId: `report-${syncKey}`,
          roleTitle: 'Sprint Assessment',
          trackLabel: profileTrack || 'General',
          submittedAt: syncedAdminResult.releasedAt || new Date().toISOString(),
          elapsedSeconds: 0,
          completedDeliverables: 1,
          totalDeliverables: 1,
          files: [],
          reportStatus: 'published',
          reportPublished: true,
          publishedReport: {
            overallScore: syncedAdminResult.score100,
            badgeText: syncedAdminResult.decision,
            reviewerNote: syncedAdminResult.reportSummary,
            strengths: syncedAdminResult.reportSummary,
          },
        });
      }
    }

    return Array.from(byId.values()).sort((a, b) =>
      (b.submittedAt || '').localeCompare(a.submittedAt || ''),
    );
  }, [submissions, syncedAdminResult, profileTrack]);

  const [submittedSprintIds, setSubmittedSprintIds] = useState<string[]>(() =>
    getSubmittedSprintIds(),
  );
  const [activeSprintId, setActiveSprintId] = useState<string | null>(() =>
    getStartedSprintId(),
  );

  const allJobOpenings = useMemo<VersionedJobOpening[]>(
    () =>
      deduplicateOpenJobOpenings(
        mergeEmployerTasks(mergeEmployerJobOpenings(JOB_OPENINGS), remoteTasks),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employerJobsRevision, remoteTasks],
  );

  const jobLookup = useMemo(() => {
    const map = new Map<string, VersionedJobOpening>();
    for (const job of allJobOpenings) {
      if (job.id) map.set(normKey(job.id), job);
      if (job.sprintId) map.set(normKey(job.sprintId), job);
    }
    return map;
  }, [allJobOpenings]);

  // All shortlist records (used on the Assessments screen so they are not removed by dismiss)
  const allShortlistRecords = useMemo<ShortlistSyncRecord[]>(() => {
    return readCandidateShortlists({
      candidateId,
      candidateEmail: profileEmail || storedAuth?.email,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    candidateId,
    profileEmail,
    storedAuth?.email,
    uniqueSubmissions,
    allJobOpenings,
    activeSprintId,
    adminSyncRevision,
  ]);

  // Top banner shortlist records (can be dismissed with the top Dismiss button)
  const shortlistRecords = useMemo<ShortlistSyncRecord[]>(() => {
    const dismissed = new Set(dismissedShortlistIds);
    return allShortlistRecords.filter((rec) => !dismissed.has(rec.id));
  }, [allShortlistRecords, dismissedShortlistIds]);

  const dismissShortlistRecord = useCallback((id: string) => {
    setDismissedShortlistIds((prev) =>
      prev.includes(id) ? prev : [...prev, id],
    );
  }, []);

  const dismissAllShortlists = useCallback(() => {
    setDismissedShortlistIds((prev) => {
      const next = new Set(prev);
      for (const rec of shortlistRecords) next.add(rec.id);
      return Array.from(next);
    });
    setShortlistDrawerOpen(false);
  }, [shortlistRecords]);

  const shortlistByKey = useMemo(() => {
    const map = new Map<string, ShortlistSyncRecord>();
    for (const rec of allShortlistRecords) {
      const keys = [
        rec.submissionId,
        rec.sprintId,
        rec.reportId,
        rec.candidateId,
        rec.id,
        rec.candidateEmail,
        rec.jobId,
      ]
        .map(normKey)
        .filter(Boolean);
      for (const k of keys) {
        if (!map.has(k)) map.set(k, rec);
      }
    }
    return map;
  }, [allShortlistRecords]);

  const publishedSubmissions = useMemo(
    () =>
      uniqueSubmissions.filter(
        (sub) =>
          isSubmissionReportPublished(sub) ||
          Boolean(
            syncedAdminResult &&
              (syncedAdminResult.submissionId === sub.submissionId ||
                syncedAdminResult.candidateId === candidateId),
          ),
      ),
    [uniqueSubmissions, syncedAdminResult, candidateId],
  );

  const pendingReviewCount = Math.max(
    0,
    uniqueSubmissions.length - publishedSubmissions.length,
  );

  const [fingerprintsByJobId, setFingerprintsByJobId] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pairs = await Promise.all(
        allJobOpenings.map(
          async (job) =>
            [job.id, await computeJobSprintFingerprint(job)] as const,
        ),
      );
      if (!cancelled) {
        setFingerprintsByJobId(Object.fromEntries(pairs));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [allJobOpenings]);

  const feedbackReportsMap = useMemo<Record<string, FeedbackReportRecord>>(() => {
    const map: Record<string, FeedbackReportRecord> = {};
    for (const sub of publishedSubmissions) {
      const matchedSync =
        syncedAdminResult &&
        (syncedAdminResult.submissionId === sub.submissionId ||
          syncedAdminResult.candidateId === candidateId)
          ? syncedAdminResult
          : null;
      const report = buildFeedbackReportFromSubmission(sub, matchedSync);
      map[report.id] = report;
      map[sub.submissionId] = report;
    }
    return map;
  }, [publishedSubmissions, syncedAdminResult, candidateId]);

  const reportList = useMemo<FeedbackReportRecord[]>(() => {
    const unique = new Map<string, FeedbackReportRecord>();
    for (const report of Object.values(feedbackReportsMap)) {
      unique.set(report.id, report);
    }
    return Array.from(unique.values());
  }, [feedbackReportsMap]);

  const assessmentHistory = useMemo<AssessmentHistoryItem[]>(() => {
    return uniqueSubmissions.map((sub) => {
      const matchedSync =
        syncedAdminResult &&
        (syncedAdminResult.submissionId === sub.submissionId ||
          syncedAdminResult.candidateId === candidateId)
          ? syncedAdminResult
          : null;
      const published = isSubmissionReportPublished(sub) || Boolean(matchedSync);
      const score =
        matchedSync?.score100 ?? sub.publishedReport?.overallScore ?? 0;
      const isVerified = published && score >= 70;
      const shortlisted = [sub.submissionId, sub.sprintId, sub.reportId]
        .map(normKey)
        .filter(Boolean)
        .map((v) => shortlistByKey.get(v))
        .find(Boolean);

      const status: AssessmentHistoryItem['status'] = shortlisted
        ? shortlisted.stage === 'interview'
          ? 'Interview'
          : 'Shortlisted'
        : isVerified
          ? 'Verified'
          : 'In Review';

      return {
        id: sub.submissionId,
        reportId: sub.reportId,
        title: sub.roleTitle,
        versionAndDate: `Submitted ${new Date(sub.submittedAt).toLocaleDateString()}`,
        track: sub.trackLabel,
        timeSpent: formatDurationMinutes(sub.elapsedSeconds),
        scoreLabel: published ? `${score}/100` : 'Pending',
        scoreVariant: published
          ? score >= 85
            ? 'verified-teal'
            : 'verified-blue'
          : 'pending',
        status,
        actionLabel: 'View feedback',
        summary:
          sub.approachExplanation ||
          sub.notes ||
          'Submitted via VettedSprint Workspace.',
      };
    });
  }, [uniqueSubmissions, syncedAdminResult, candidateId, shortlistByKey]);

  const verifiedMicroSprints = useMemo<VerifiedSprintItem[]>(() => {
    return publishedSubmissions
      .map((sub) => {
        const matchedSync =
          syncedAdminResult &&
          (syncedAdminResult.submissionId === sub.submissionId ||
            syncedAdminResult.candidateId === candidateId)
            ? syncedAdminResult
            : null;
        const score =
          matchedSync?.score100 ?? sub.publishedReport?.overallScore ?? 0;
        return {
          id: sub.submissionId,
          reportId: sub.reportId,
          title: sub.roleTitle,
          subtitle: `${sub.trackLabel} · ${formatDurationMinutes(sub.elapsedSeconds)}`,
          scoreLabel: `${score}/100`,
          badgeTone: (score >= 85 ? 'teal' : 'blue') as 'teal' | 'blue',
        };
      })
      .filter((item) => Number.parseInt(item.scoreLabel, 10) >= 70);
  }, [publishedSubmissions, syncedAdminResult, candidateId]);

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
    const seenSprintKeys = new Set<string>();

    if (activeSprintOpening && !isActiveSprintSubmitted) {
      const key = (
        activeSprintOpening.sprintId || activeSprintOpening.id
      ).toLowerCase();
      seenSprintKeys.add(key);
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

    for (const sub of uniqueSubmissions) {
      const matchedSync =
        syncedAdminResult &&
        (syncedAdminResult.submissionId === sub.submissionId ||
          syncedAdminResult.candidateId === candidateId)
          ? syncedAdminResult
          : null;
      const published = isSubmissionReportPublished(sub) || Boolean(matchedSync);
      const score =
        matchedSync?.score100 ?? sub.publishedReport?.overallScore ?? 0;
      const isVerified = published && score >= 70;
      const sprintKey = (sub.sprintId || sub.submissionId).toLowerCase();
      if (seenSprintKeys.has(sprintKey)) continue;
      seenSprintKeys.add(sprintKey);

      const shortlisted = [sub.submissionId, sub.sprintId, sub.reportId]
        .map(normKey)
        .filter(Boolean)
        .map((v) => shortlistByKey.get(v))
        .find(Boolean);

      rows.push({
        id: sub.submissionId,
        sprintId: sub.sprintId,
        reportId: sub.reportId,
        status: isVerified ? 'Verified' : 'In Review',
        statusPillTone: isVerified ? 'blue' : 'slate',
        categoryAndCompany: sub.trackLabel,
        scoreBadge: published ? `${score}/100` : undefined,
        scoreBadgeTone: score >= 85 ? 'teal' : 'blue',
        title: sub.roleTitle,
        metaLine: `Submitted ${new Date(sub.submittedAt).toLocaleDateString()} · ${formatDurationMinutes(sub.elapsedSeconds)} · ${
          shortlisted
            ? shortlisted.stage === 'interview'
              ? 'Interview stage'
              : 'Shortlisted'
            : published
              ? 'Published by admin'
              : 'Pending admin review'
        }`,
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
  }, [
    activeSprintOpening,
    isActiveSprintSubmitted,
    uniqueSubmissions,
    syncedAdminResult,
    candidateId,
    shortlistByKey,
  ]);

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

  const [selectedReportId, setSelectedReportId] = useState<string>(() => {
    if (reportId && feedbackReportsMap[reportId]) return reportId;
    return reportList[0]?.id ?? '';
  });
  const [assessmentFilter, setAssessmentFilter] =
    useState<AssessmentFilter>('All');
  const [inspectedSubmission, setInspectedSubmission] =
    useState<AssessmentRowItem | null>(null);
  const [openingsScope, setOpeningsScope] = useState<'all' | 'my-track'>('all');
  const [selectedTrack, setSelectedTrack] = useState<string>('');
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
  const [inspectingJob, setInspectingJob] =
    useState<VersionedJobOpening | null>(null);
  const [detailJob, setDetailJob] = useState<VersionedJobOpening | null>(null);
  const [isLoadingJobDetails, setIsLoadingJobDetails] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(
    () => locationState?.workspaceBlockedNotice || null,
  );

  const handleInspectJob = useCallback(async (job: VersionedJobOpening) => {
    setInspectingJob(job);
    setDetailJob(job);

    const taskId = getRemoteTaskId(job);
    if (!taskId) return;

    setIsLoadingJobDetails(true);
    try {
      const remoteTask = await tasksApi.getById(taskId);
      const hydrated = mapTaskRecordToJobOpening(remoteTask, job);
      if (hydrated) {
        setDetailJob((current) =>
          current && current.id === job.id ? hydrated : current,
        );
      }
    } catch {
      // Keep the list-level job details if the detail fetch fails
    } finally {
      setIsLoadingJobDetails(false);
    }
  }, []);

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
        window.dispatchEvent(new Event(CANDIDATE_SYNC_EVENT));
      } catch {
        // ignore storage errors
      }
    },
    [storedAuth, demonstratedSkills],
  );

  useEffect(() => {
    const savedTracks = saveCandidateTracks(selectedTracks);
    const primaryTrack = savedTracks[0] || '';
    setProfileTrack(primaryTrack);

    const timer = window.setTimeout(() => {
      persistProfileState(
        profileName,
        profileEmail,
        primaryTrack,
        savedTracks,
        profileLocation,
      );
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    selectedTracks,
    profileName,
    profileEmail,
    profileLocation,
    persistProfileState,
  ]);

  const syncSprintSession = useCallback(() => {
    const latestSubmitted = getSubmittedSprintIds();
    setSubmittedSprintIds(latestSubmitted);

    const nextSprintId = getStartedSprintId();
    setActiveSprintId(nextSprintId);

    const timerSnapshot = readPersistedElapsedSeconds(nextSprintId);
    setElapsedSeconds(timerSnapshot.seconds);
    setTimerRunning(Boolean(nextSprintId) && timerSnapshot.isTicking);
  }, []);

  const { resetTelemetry, getTelemetrySnapshot } = useAssessmentTelemetry({
    enabled: hasStartedAssessment,
    sprintId: activeSprintId,
    exitDebounceMs: 800,
  });

  function openReport(nextReportId: string) {
    setMobileNavOpen(false);
    setBannerMessage(null);
    setSelectedReportId(nextReportId);
    setActiveNav('feedback-report');
    if (nextReportId) {
      navigate(`/candidate/reports/${encodeURIComponent(nextReportId)}`, {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    } else {
      navigate('/candidate/reports', {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    }
  }

  const beginSprintSession = useCallback(
    async (jobOrSprintId: VersionedJobOpening | string) => {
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

      const sprintFingerprint = targetJob
        ? fingerprintsByJobId[targetJob.id] ||
          (await computeJobSprintFingerprint(targetJob))
        : undefined;

      if (targetJob) {
        const duplicate = findDuplicateSubmissionForJob(
          uniqueSubmissions,
          targetJob,
          sprintFingerprint,
        );
        if (duplicate || submittedSprintIds.includes(sprintId)) {
          setBannerMessage(
            `You have already applied to "${targetJob.title}" with these same employer instructions. Retaking identical sprints is disabled.`,
          );
          if (duplicate?.reportId && feedbackReportsMap[duplicate.reportId]) {
            setSelectedReportId(duplicate.reportId);
          }
          return;
        }
      }

      const taskId = targetJob?.taskId ?? null;
      const taskVersionId = targetJob?.taskVersionId ?? null;

      setStartedSprint(sprintId, sprintFingerprint);
      setExplanationDraft('');
      resetTelemetry();

      upsertCandidateApplication({
        id: `app-${sprintId}-${candidateId}`,
        candidateId,
        candidateName: profileName,
        candidateEmail: profileEmail || undefined,
        jobId: targetJob?.id ?? fallbackId,
        jobTitle: targetJob?.title ?? sprintId,
        companyName: targetJob?.companyAndLocation ?? 'Partner Employer',
        stage: 'Sprint started',
        updatedAt: new Date().toISOString(),
      });

      try {
        sessionStorage.removeItem(`vettedsprint_telemetry_${sprintId}`);
        if (taskId) {
          sessionStorage.setItem('vettedsprint_active_task_id', taskId);
        } else {
          sessionStorage.removeItem('vettedsprint_active_task_id');
        }
        if (taskVersionId) {
          sessionStorage.setItem(
            'vettedsprint_active_task_version_id',
            taskVersionId,
          );
        } else {
          sessionStorage.removeItem('vettedsprint_active_task_version_id');
        }
      } catch {
        // ignore storage errors
      }
      setSubmittedSprintIds((prev) => prev.filter((id) => id !== sprintId));
      setActiveSprintId(sprintId);
      setElapsedSeconds(0);
      setTimerRunning(true);
      navigate(`/candidate/workspace/${encodeURIComponent(sprintId)}`, {
        state: {
          readOnly: false,
          sprintFingerprint,
          taskId,
          taskVersionId,
        },
      });
    },
    [
      allJobOpenings,
      candidateId,
      feedbackReportsMap,
      fingerprintsByJobId,
      navigate,
      profileEmail,
      profileName,
      resetTelemetry,
      submittedSprintIds,
      uniqueSubmissions,
    ],
  );

  useEffect(() => {
    const resolved = resolveNavFromLocation(
      location.pathname,
      reportId,
      locationState,
    );
    setActiveNav(resolved);
    setEmployerJobsRevision((prev) => prev + 1);
    if (reportId && feedbackReportsMap[reportId]) {
      setSelectedReportId(reportId);
    } else if (!selectedReportId && reportList[0]) {
      setSelectedReportId(reportList[0].id);
    }
    if (locationState?.workspaceBlockedNotice) {
      setBannerMessage(locationState.workspaceBlockedNotice);
    }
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
    if (!inspectedSubmission && !selectedItem && !shortlistDrawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setInspectedSubmission(null);
        setSelectedItem(null);
        setShortlistDrawerOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedSubmission, selectedItem, shortlistDrawerOpen]);

  const normalizedSelectedTracks = useMemo(
    () => new Set(selectedTracks.map((t) => normalizeTrackFilter(t))),
    [selectedTracks],
  );

  const candidateTrackJobs = useMemo(() => {
    if (openingsScope === 'all' || normalizedSelectedTracks.size === 0) {
      return allJobOpenings;
    }

    return allJobOpenings.filter(
      (job) =>
        selectedTracks.includes(job.trackLabel) ||
        selectedTracks.includes(job.track) ||
        normalizedSelectedTracks.has(normalizeTrackFilter(job.trackLabel)) ||
        normalizedSelectedTracks.has(normalizeTrackFilter(job.track)),
    );
  }, [allJobOpenings, openingsScope, selectedTracks, normalizedSelectedTracks]);

  const availableTrackFilters = useMemo<string[]>(() => {
    return TRACK_FILTERS.filter((filter) => {
      if (filter === 'All roles') return false;
      return candidateTrackJobs.some((job) => job.track === filter);
    });
  }, [candidateTrackJobs]);

  useEffect(() => {
    if (availableTrackFilters.length === 0) {
      if (selectedTrack !== '') setSelectedTrack('');
      return;
    }
    if (!availableTrackFilters.includes(selectedTrack)) {
      setSelectedTrack(availableTrackFilters[0]);
    }
  }, [availableTrackFilters, selectedTrack]);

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
      setSelectedTrack('');
      setInspectingJob(null);
      setDetailJob(null);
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
    return deduplicateOpenJobOpenings(candidateTrackJobs).filter((job) => {
      const matchesTrack = !selectedTrack || job.track === selectedTrack;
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

  function handleCompleteSprintSubmission() {
    if (!activeSprintId) return;
    const telemetrySnapshot = getTelemetrySnapshot();
    const submissionId = `sub-${activeSprintId}-${Date.now()}`;
    const submissionReportId = `report-${activeSprintId}-${Date.now()}`;
    const submittedAt = new Date().toISOString();
    const totalDeliverables = activeSprintOpening?.starterResources.length || 1;
    const completedDeliverables = explanationDraft.trim()
      ? totalDeliverables
      : Math.max(1, totalDeliverables - 1);
    const activeFingerprint =
      (activeSprintOpening && fingerprintsByJobId[activeSprintOpening.id]) ||
      sessionStorage.getItem('vettedsprint_active_sprint_fp') ||
      undefined;
    const roleTitle = activeSprintOpening?.title || activeSprintId;
    const trackLabel =
      activeSprintOpening?.trackLabel || profileTrack || 'General';

    setTimerRunning(false);
    markSprintSubmittedInStorage(
      activeSprintId,
      elapsedSeconds,
      activeFingerprint,
    );
    saveSprintSubmission({
      submissionId,
      sprintId: activeSprintId,
      reportId: submissionReportId,
      roleTitle,
      trackLabel,
      submittedAt,
      elapsedSeconds,
      completedDeliverables,
      totalDeliverables,
      files: [],
      approachExplanation: explanationDraft.trim() || undefined,
      reportStatus: 'pending_review',
      reportPublished: false,
      sprintFingerprint: activeFingerprint,
    });

    upsertCandidateApplication({
      id: `app-${activeSprintId}-${candidateId}`,
      candidateId,
      candidateName: profileName,
      candidateEmail: profileEmail || undefined,
      jobId: activeSprintOpening?.id ?? activeSprintId,
      jobTitle: roleTitle,
      companyName: activeSprintOpening?.companyAndLocation ?? 'Partner Employer',
      stage: 'Submitted',
      updatedAt: submittedAt,
    });

    upsertCandidateSubmission({
      id: submissionId,
      candidateId,
      candidateName: profileName,
      candidateEmail: profileEmail || undefined,
      jobId: activeSprintOpening?.id ?? activeSprintId,
      openingTitle: roleTitle,
      versionLabel: `Submitted · ${formatDurationMinutes(elapsedSeconds)}`,
      submittedAt,
      status: 'Submitted',
      artifacts: (activeSprintOpening?.starterResources ?? []).map((res) => ({
        label: getStarterDeliverableName({
          explicitFilename: res.file,
          employer: activeSprintOpening?.companyAndLocation,
          roleTitle,
          trackLabel,
          taskTitle: activeSprintOpening?.sprintName,
        }),
        meta: res.tag,
      })),
      summaryNote: explanationDraft.trim() || undefined,
      profile: {
        email: profileEmail || undefined,
        location: profileLocation,
        roleTrack: trackLabel,
      },
      workspace: {
        lastSavedAt: submittedAt,
        notes: explanationDraft.trim() || undefined,
      },
      assessmentsTaken: uniqueSubmissions.map((sub) => ({
        id: sub.submissionId,
        title: sub.roleTitle,
        track: sub.trackLabel,
        status: isSubmissionReportPublished(sub) ? 'Scored' : 'Submitted',
        score100: sub.publishedReport?.overallScore,
        durationLabel: formatDurationMinutes(sub.elapsedSeconds),
        completedAt: sub.submittedAt,
      })),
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
      `Sprint submitted at ${formatTimer(elapsedSeconds)}. Pending admin review.`,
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
    setMobileNavOpen(false);
    setInspectingJob(null);
    setDetailJob(null);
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
      if (targetId) {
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
    openReport(item.reportId);
  }

  function handleLogout() {
    setMobileNavOpen(false);
    try {
      localStorage.removeItem('vettedsprint_auth');
      sessionStorage.removeItem('vettedsprint_started_assessment');
      sessionStorage.removeItem('vettedsprint_active_sprint_id');
      sessionStorage.removeItem('vettedsprint_active_sprint_fp');
      sessionStorage.removeItem('vettedsprint_active_task_id');
      sessionStorage.removeItem('vettedsprint_active_task_version_id');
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
        sessionStorage.removeItem(`vettedsprint_submitted_fp_${activeSprintId}`);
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

  const completedAssessmentsTotal = uniqueSubmissions.length;

  const latestVerifiedScore = useMemo(() => {
    if (typeof syncedAdminResult?.score100 === 'number') {
      return Math.max(0, Math.min(100, Math.round(syncedAdminResult.score100)));
    }
    const latestPublished = publishedSubmissions[0];
    if (!latestPublished?.publishedReport) return null;
    return Math.max(
      0,
      Math.min(100, Math.round(latestPublished.publishedReport.overallScore)),
    );
  }, [publishedSubmissions, syncedAdminResult]);

  const activeJob = detailJob ?? inspectingJob;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F4F8F7] text-[#0F172A]">
      <aside className="hidden flex-col justify-between border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-56">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex h-16 shrink-0 items-center border-b border-slate-100 px-5">
            <div className="pointer-events-none select-none">
              <BrandLogo />
            </div>
          </div>

          <nav
            aria-label="Candidate navigation"
            className="flex-1 space-y-1 overflow-y-auto px-3 pt-3 pb-4"
          >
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
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-[#0B7B71]'
                          : isWorkspaceLocked
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isWorkspaceLocked && (
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                      Locked
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="shrink-0 space-y-2.5 border-t border-slate-100 p-3">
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

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Candidate navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-64 max-w-[80vw] flex-col justify-between bg-white shadow-xl">
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-4">
                <div className="pointer-events-none select-none">
                  <BrandLogo />
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav
                aria-label="Mobile candidate navigation"
                className="flex-1 space-y-1 overflow-y-auto px-3 pt-3 pb-4"
              >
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
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#DCECE9] font-semibold text-[#0B7B71]'
                          : isWorkspaceLocked
                            ? 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-[#0F172A]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive
                              ? 'text-[#0B7B71]'
                              : isWorkspaceLocked
                                ? 'text-slate-400'
                                : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {isWorkspaceLocked && (
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                          Locked
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="shrink-0 space-y-2.5 border-t border-slate-100 p-3">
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
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-56">
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white px-4 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="pointer-events-none select-none">
              <BrandLogo />
            </div>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B7B71] text-[11px] font-bold text-white">
            {avatarInitials}
          </div>
        </div>

        {activeNav !== 'assessments' &&
          activeNav !== 'feedback-report' &&
          activeNav !== 'job-openings' && (
            <header className="flex min-h-16 items-center bg-[#F4F8F7] px-4 pt-4 pb-3 sm:px-6">
              <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="w-full min-w-0 sm:w-auto">
                  <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    {pageTitle}
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {pageSubtitle}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 self-end sm:self-auto">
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

        <main className="mx-auto w-full max-w-5xl min-w-0 flex-1 space-y-4 px-4 pt-4 pb-8 sm:px-6">
          {bannerMessage && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#0B7B71]/25 bg-[#E6F4F2] px-4 py-2.5 text-xs font-medium text-[#09645C]">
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

          {shortlistRecords.length > 0 && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-950">
                  Shortlisted for interview ({shortlistRecords.length})
                </p>
                <p className="truncate text-[11px] text-emerald-800">
                  {getShortlistRoleTitle(shortlistRecords[0], jobLookup)} ·{' '}
                  {getShortlistCompanyName(shortlistRecords[0], jobLookup)} ·
                  Stage: {shortlistRecords[0].stage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => dismissShortlistRecord(shortlistRecords[0].id)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/70"
              >
                <X className="h-3.5 w-3.5" />
                <span>Dismiss</span>
              </button>
            </section>
          )}

          {activeNav === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-medium text-slate-600">
                    Assessments taken
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0F172A]">
                    {completedAssessmentsTotal}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {completedAssessmentsTotal === 0
                      ? '0 completed · Start your first sprint'
                      : `${publishedSubmissions.length} published · ${pendingReviewCount} pending`}
                  </p>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-medium text-slate-600">
                    Latest verified score
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0B7B71]">
                    {latestVerifiedScore !== null
                      ? `${latestVerifiedScore}/100`
                      : '—'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {latestVerifiedScore !== null
                      ? 'Published by admin'
                      : 'Appears after first graded sprint'}
                  </p>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-medium text-slate-600">
                    Demonstrated skills
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#2B46A8]">
                    {demonstratedSkills.length}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {demonstratedSkills.length === 0
                      ? 'Complete a sprint to unlock badges'
                      : demonstratedSkills.join(' · ')}
                  </p>
                </div>
              </div>

              <section className="space-y-4 rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Verified micro-sprints
                    </h2>
                    <p className="text-xs text-slate-600">
                      Each verified sprint links directly to its rubric feedback
                      report.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavClick('job-openings')}
                    className="inline-flex items-center gap-1 rounded-[6px] bg-[#E8ECFA] px-3 py-1.5 text-xs font-semibold text-[#1F53C4] transition-colors hover:bg-[#DCE3F8]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Take new sprint</span>
                  </button>
                </div>

                {verifiedMicroSprints.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center">
                    <p className="text-xs font-bold text-[#0F172A]">
                      No verified micro-sprints yet
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                      Complete a practical micro-sprint from Job openings to
                      earn your first verified score and rubric feedback report.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    {verifiedMicroSprints.map((sprint) => (
                      <div
                        key={sprint.id}
                        className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-bold text-[#0F172A]">
                              {sprint.title}
                            </h3>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {sprint.subtitle}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${
                              sprint.badgeTone === 'teal'
                                ? 'bg-[#0B7B71]'
                                : 'bg-[#2B46A8]'
                            }`}
                          >
                            {sprint.scoreLabel}
                          </span>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B7B71]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Verified</span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              openReport(sprint.reportId || sprint.id)
                            }
                            className="text-xs font-semibold text-[#1F53C4] hover:underline"
                          >
                            View report →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-4 rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Assessment history
                    </h2>
                    <p className="text-xs text-slate-600">
                      Review past attempts, time spent, and feedback reports.
                    </p>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Search assessments..."
                      className="w-full rounded-[6px] border border-slate-200 bg-[#F8FAFC] py-1.5 pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {filteredHistory.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-xs text-slate-500">
                    {assessmentHistory.length === 0
                      ? 'No sprint submissions yet.'
                      : 'No assessments match your search.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">Assessment</th>
                          <th className="px-3 py-2.5">Track</th>
                          <th className="px-3 py-2.5">Time</th>
                          <th className="px-3 py-2.5">Score</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="py-2.5 pl-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredHistory.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-3">
                              <p className="font-bold text-[#0F172A]">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {item.versionAndDate}
                              </p>
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              {item.track}
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                              {item.timeSpent}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  item.scoreVariant === 'verified-teal'
                                    ? 'bg-[#DCECE9] text-[#0B7B71]'
                                    : item.scoreVariant === 'verified-blue'
                                      ? 'bg-[#E8ECFA] text-[#1F53C4]'
                                      : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {item.scoreLabel}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.status === 'Interview' ||
                                  item.status === 'Shortlisted'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.status === 'Verified'
                                      ? 'bg-[#E6F4F2] text-[#0B7B71]'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {item.status}
                              </span>
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedItem(item)}
                                className="font-semibold text-[#1F53C4] hover:underline"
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

          {activeNav === 'job-openings' && (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    Job openings
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {openingsScope === 'my-track'
                      ? 'Showing roles tailored to your selected profile track(s).'
                      : 'Browse live roles and complete their practical micro-sprint to apply.'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOpeningsScope('all');
                      setInspectingJob(null);
                      setDetailJob(null);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      openingsScope === 'all'
                        ? 'bg-[#0B7B71] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    All openings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpeningsScope('my-track');
                      setInspectingJob(null);
                      setDetailJob(null);
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      openingsScope === 'my-track'
                        ? 'bg-[#0B7B71] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    My track
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-white p-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTrack('');
                      setInspectingJob(null);
                      setDetailJob(null);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      selectedTrack === ''
                        ? 'bg-[#0B7B71] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    All roles
                  </button>
                  {availableTrackFilters.map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => {
                        setSelectedTrack(filter);
                        setInspectingJob(null);
                        setDetailJob(null);
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                        selectedTrack === filter
                          ? 'bg-[#0B7B71] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {filter}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search roles or sprints..."
                    className="w-full rounded-[6px] border border-slate-200 bg-[#F8FAFC] py-1.5 pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {activeJob ? (
                <section className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectingJob(null);
                        setDetailJob(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F172A]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Back to job openings</span>
                    </button>
                    {isLoadingJobDetails && (
                      <span className="text-[11px] font-medium text-slate-500">
                        Loading latest task version...
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 font-semibold text-[#0B7B71]">
                          {activeJob.sprintBadge}
                        </span>
                        <span className="font-semibold text-[#1F53C4]">
                          {activeJob.compensation}
                        </span>
                        <span className="text-slate-500">
                          {activeJob.companyAndLocation}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-[#0F172A]">
                        {activeJob.title}
                      </h2>
                      <p className="text-xs text-slate-600">
                        {activeJob.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void beginSprintSession(activeJob)}
                      className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Begin assessment</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-2 rounded-lg bg-[#F8FAFC] p-4">
                      <h3 className="text-xs font-bold text-[#0F172A]">
                        Sprint instructions
                      </h3>
                      <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-700">
                        {activeJob.instructions.map((line, idx) => (
                          <li key={`${idx}-${line.slice(0, 16)}`}>{line}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2 rounded-lg bg-[#F8FAFC] p-4">
                      <h3 className="text-xs font-bold text-[#0F172A]">
                        Evaluation rubric
                      </h3>
                      <div className="space-y-2">
                        {activeJob.rubric.map((r) => (
                          <div
                            key={r.title}
                            className="rounded-md border border-slate-200/80 bg-white p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between font-bold text-[#0F172A]">
                              <span>{r.title}</span>
                              <span className="text-[#0B7B71]">{r.weight}</span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              {r.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              ) : filteredJobs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                  No job openings match your current filters.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredJobs.map((job) => {
                    const fp = fingerprintsByJobId[job.id];
                    const existingSubmission = findDuplicateSubmissionForJob(
                      uniqueSubmissions,
                      job,
                      fp,
                    );
                    const shortlisted =
                      shortlistByKey.get(normKey(job.id)) ||
                      (job.sprintId
                        ? shortlistByKey.get(normKey(job.sprintId))
                        : undefined);

                    return (
                      <article
                        key={job.id}
                        className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 font-semibold text-[#0B7B71]">
                                {job.sprintBadge}
                              </span>
                              {shortlisted && (
                                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                                  {shortlisted.stage === 'interview'
                                    ? 'Interview'
                                    : 'Shortlisted'}
                                </span>
                              )}
                            </div>
                            <span className="font-semibold text-[#1F53C4]">
                              {job.compensation}
                            </span>
                          </div>

                          <h2 className="mt-2.5 text-base font-bold text-[#0F172A]">
                            {job.title}
                          </h2>
                          <p className="text-[11px] text-slate-500">
                            {job.companyAndLocation} · {job.durationLabel}
                          </p>
                          <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                            {job.description}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                          <button
                            type="button"
                            onClick={() => void handleInspectJob(job)}
                            className="text-xs font-semibold text-slate-600 hover:text-[#0F172A]"
                          >
                            View brief
                          </button>

                          {existingSubmission ? (
                            <button
                              type="button"
                              onClick={() =>
                                openReport(
                                  existingSubmission.reportId ||
                                    existingSubmission.submissionId,
                                )
                              }
                              className="rounded-[6px] bg-[#E8ECFA] px-3.5 py-1.5 text-xs font-semibold text-[#1F53C4] hover:bg-[#DCE3F8]"
                            >
                              Applied · View status
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void beginSprintSession(job)}
                              className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#09645C]"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>Begin assessment</span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeNav === 'assessments' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    Assessments
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {pageSubtitle}
                  </p>
                </div>
                {isSyncingSubmissions && (
                  <span className="text-[11px] font-medium text-slate-500">
                    Syncing submissions...
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', 'In Progress', 'In Review', 'Verified'] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setAssessmentFilter(tab)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        assessmentFilter === tab
                          ? 'bg-[#0B7B71] text-white'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {tab} ({filterCounts[tab]})
                    </button>
                  ),
                )}
              </div>

              {allShortlistRecords.length > 0 && (
                <section className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-bold text-emerald-950">
                      Shortlist &amp; interview status (
                      {allShortlistRecords.length})
                    </h2>
                  </div>
                  <div className="space-y-2">
                    {allShortlistRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200/80 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#0F172A]">
                            {getShortlistRoleTitle(rec, jobLookup)}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {getShortlistCompanyName(rec, jobLookup)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-800">
                            {rec.stage}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShortlistDrawerOpen(true)}
                            className="rounded-[6px] bg-[#E8ECFA] px-3 py-1.5 text-xs font-semibold text-[#1F53C4] hover:bg-[#DCE3F8]"
                          >
                            Open details
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {visibleAssessments.length === 0 ? (
                allShortlistRecords.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                    No assessments in this filter yet.
                  </div>
                ) : null
              ) : (
                <div className="space-y-3">
                  {visibleAssessments.map((item) => {
                    const normalizedCandidateId = normKey(candidateId);
                    const shortlisted =
                      shortlistByKey.get(normKey(item.id)) ||
                      (item.sprintId
                        ? shortlistByKey.get(normKey(item.sprintId))
                        : undefined) ||
                      (item.reportId
                        ? shortlistByKey.get(normKey(item.reportId))
                        : undefined) ||
                      (normalizedCandidateId &&
                      normalizedCandidateId !== 'pending id'
                        ? shortlistByKey.get(normalizedCandidateId)
                        : undefined);

                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                                item.statusPillTone === 'mint'
                                  ? 'bg-[#DCECE9] text-[#0B7B71]'
                                  : item.statusPillTone === 'blue'
                                    ? 'bg-[#E8ECFA] text-[#1F53C4]'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {item.status}
                            </span>
                            {shortlisted && (
                              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                                {shortlisted.stage === 'interview'
                                  ? 'Interview invite sent'
                                  : 'Shortlisted for interview'}
                              </span>
                            )}
                            {item.scoreBadge && (
                              <span className="rounded-full bg-[#0B7B71] px-2.5 py-0.5 font-bold text-white">
                                {item.scoreBadge}
                              </span>
                            )}
                            <span className="text-slate-500">
                              {item.categoryAndCompany}
                            </span>
                          </div>
                          <h2 className="mt-1 truncate text-sm font-bold text-[#0F172A]">
                            {item.title}
                          </h2>
                          <p className="truncate text-xs text-slate-500">
                            {item.metaLine}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setInspectedSubmission(item)}
                            className="rounded-[6px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAssessmentAction(item)}
                            className={`rounded-[6px] px-3.5 py-1.5 text-xs font-semibold ${
                              item.actionTone === 'teal'
                                ? 'bg-[#0B7B71] text-white hover:bg-[#09645C]'
                                : 'bg-[#DCECE9] text-[#0B7B71] hover:bg-[#CBE3DF]'
                            }`}
                          >
                            {item.actionLabel === 'View feedback'
                              ? 'View report'
                              : item.actionLabel}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeNav === 'feedback-report' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                    Feedback Report
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {pageSubtitle}
                  </p>
                </div>

                {reportList.length > 0 && (
                  <div className="relative">
                    <select
                      aria-label="Select feedback report"
                      value={activeReport?.id ?? ''}
                      onChange={(e) => openReport(e.target.value)}
                      className="appearance-none rounded-lg border border-slate-200 bg-white py-2 pr-8 pl-3 text-xs font-semibold text-[#0F172A]"
                    >
                      {reportList.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.dropdownLabel}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  </div>
                )}
              </div>

              {!activeReport ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center">
                  <p className="text-sm font-bold text-[#0F172A]">
                    No published feedback report yet
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                    {pendingReviewCount > 0
                      ? `You have ${pendingReviewCount} submission(s) awaiting admin review and publication.`
                      : 'Complete a practical micro-sprint to receive a rubric report once reviewed.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-5">
                    <div className="flex items-center gap-4">
                      <div
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
                        style={{
                          background: `conic-gradient(#0B7B71 ${scoreRingAngle}deg, #E2E8F0 0deg)`,
                        }}
                      >
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-xs font-bold text-[#0F172A]">
                          {activeReport.overallScore}%
                        </div>
                      </div>
                      <div>
                        <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
                          {activeReport.badgeText}
                        </span>
                        <h2 className="mt-1 text-base font-bold text-[#0F172A]">
                          {activeReport.title}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {activeReport.metaSummary}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadSummary}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download summary</span>
                    </button>
                  </section>

                  <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Criterion breakdown
                      </h3>
                      <span className="text-xs text-slate-500">
                        {activeReport.criteriaCountLabel}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {activeReport.criteria.map((c) => (
                        <div key={c.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
                            <span>
                              {c.label} ({c.weight})
                            </span>
                            <span className="text-[#0B7B71]">
                              {c.score}/{c.maxScore}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                c.barColor === 'blue'
                                  ? 'bg-[#2B46A8]'
                                  : 'bg-[#0B7B71]'
                              }`}
                              style={{
                                width: `${Math.min(100, (c.score / Math.max(1, c.maxScore)) * 100)}%`,
                              }}
                            />
                          </div>
                          <p className="text-[11px] text-slate-600">{c.note}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <section className="rounded-xl border border-slate-200/80 bg-white p-5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <ThumbsUp className="h-4 w-4 text-[#0B7B71]" />
                        <span>Strengths</span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {activeReport.strengths}
                      </p>
                    </section>
                    <section className="rounded-xl border border-slate-200/80 bg-white p-5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <TrendingUp className="h-4 w-4 text-[#2B46A8]" />
                        <span>Next improvements</span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {activeReport.improvements}
                      </p>
                    </section>
                  </div>
                </div>
              )}
            </>
          )}

          {activeNav === 'profile' && (
            <div className="space-y-4">
              <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-5 py-4">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#2B46A8] text-sm font-bold text-white">
                    {avatarInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-lg font-bold text-[#0F172A]">
                        {profileName}
                      </h2>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
                        <Check className="h-3 w-3" />
                        <span>Verified candidate</span>
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {selectedTracks.length > 0
                        ? selectedTracks.join(' · ')
                        : profileTrack || 'Tracks not set'}{' '}
                      · {profileLocation || 'Location not set'}
                    </p>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                <div className="space-y-4 lg:col-span-7">
                  <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Active sprint
                        </h3>
                        <p className="text-xs text-slate-500">
                          Resume an in-progress sprint or open your latest
                          submission.
                        </p>
                      </div>
                      {hasStartedAssessment && (
                        <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
                          {formatTimer(elapsedSeconds)}
                        </span>
                      )}
                    </div>

                    {activeSprintOpening && !isActiveSprintSubmitted ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0B7B71]/25 bg-[#F4F8F7] p-4">
                        <div className="min-w-0">
                          <span className="rounded-full bg-[#DCECE9] px-2 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                            In Progress
                          </span>
                          <h4 className="mt-1.5 truncate text-sm font-bold text-[#0F172A]">
                            {activeSprintOpening.title}
                          </h4>
                          <p className="truncate text-xs text-slate-500">
                            {activeSprintOpening.companyAndLocation} ·{' '}
                            {activeSprintOpening.trackLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setTimerRunning(true);
                            openWorkspaceForItem(activeSprintOpening.sprintId, {
                              readOnly: false,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B7B71] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Resume sprint</span>
                        </button>
                      </div>
                    ) : uniqueSubmissions.length > 0 ? (
                      <div className="space-y-2.5">
                        {uniqueSubmissions.slice(0, 2).map((sub) => (
                          <div
                            key={sub.submissionId}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5"
                          >
                            <div className="min-w-0">
                              <h4 className="truncate text-xs font-bold text-[#0F172A]">
                                {sub.roleTitle}
                              </h4>
                              <p className="truncate text-[11px] text-slate-500">
                                {sub.trackLabel} ·{' '}
                                {formatDurationMinutes(sub.elapsedSeconds)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                openReport(sub.reportId || sub.submissionId)
                              }
                              className="rounded-lg bg-[#E8ECFA] px-3 py-1.5 text-xs font-semibold text-[#1F53C4] hover:bg-[#DCE3F8]"
                            >
                              View report
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4">
                        <p className="text-xs text-slate-500">
                          No active sprint right now.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleNavClick('job-openings')}
                          className="rounded-lg bg-[#0B7B71] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#09645C]"
                        >
                          Browse openings
                        </button>
                      </div>
                    )}
                  </section>

                  <section className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Track preferences
                        </h3>
                        <p className="text-xs text-slate-500">
                          Tracks ({selectedTracks.length} selected)
                        </p>
                      </div>
                      <span className="text-[11px] font-medium text-[#0B7B71]">
                        Auto-synced
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {ALL_TRACKS.map((opt) => {
                        const label = resolveTrackOptionLabel(opt);
                        const key = resolveTrackOptionKey(opt);
                        const active = selectedTracks.includes(label);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleProfileTrack(opt)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#0B7B71] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {active && <Check className="h-3.5 w-3.5" />}
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>

                <section
                  id="profile-details-card"
                  className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-5 lg:col-span-5"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Profile details
                      </h3>
                      <p className="text-xs text-slate-500">
                        {trackBadgeText} · {profileLocation}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Verified</span>
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Full name
                      </label>
                      <input
                        type="text"
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Email
                      </label>
                      <input
                        type="email"
                        value={profileEmail}
                        onChange={(e) => setProfileEmail(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Track
                      </label>
                      <input
                        type="text"
                        value={profileTrack}
                        onChange={(e) => {
                          const nextTrack = e.target.value;
                          setProfileTrack(nextTrack);
                          const trimmed = nextTrack.trim();
                          if (trimmed) {
                            setSelectedTracks((prev) =>
                              prev.includes(trimmed)
                                ? prev
                                : [trimmed, ...prev.slice(1)],
                            );
                          }
                        }}
                        placeholder="e.g. Frontend Engineering"
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Location &amp; timezone
                      </label>
                      <select
                        value={profileLocation}
                        onChange={(e) => setProfileLocation(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A]"
                      >
                        {LOCATION_TIMEZONE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const trimmedTrack = profileTrack.trim();
                        const nextTracks = trimmedTrack
                          ? Array.from(new Set([trimmedTrack, ...selectedTracks]))
                          : selectedTracks;
                        setSelectedTracks(nextTracks);
                        persistProfileState(
                          profileName,
                          profileEmail,
                          trimmedTrack || nextTracks[0] || '',
                          nextTracks,
                          profileLocation,
                        );
                        setBannerMessage('Saved candidate profile preferences.');
                      }}
                      className="w-full rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
                    >
                      Save profile
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}
        </main>
      </div>

      {(inspectedSubmission || selectedItem) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  {inspectedSubmission?.title ?? selectedItem?.title}
                </h2>
                <p className="text-xs text-slate-500">
                  {inspectedSubmission?.metaLine ??
                    selectedItem?.versionAndDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInspectedSubmission(null);
                  setSelectedItem(null);
                }}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-700">
              <p className="rounded-lg bg-[#F8FAFC] p-3">
                {inspectedSubmission?.submissionSummary ??
                  selectedItem?.summary}
              </p>

              {inspectedSubmission &&
                inspectedSubmission.status === 'In Progress' &&
                !isSubmittedInspectedItem && (
                  <div className="space-y-2">
                    <label className="block font-semibold text-[#0F172A]">
                      Approach notes before submitting
                    </label>
                    <textarea
                      rows={3}
                      value={explanationDraft}
                      onChange={(e) => setExplanationDraft(e.target.value)}
                      placeholder="Summarize your solution and edge cases..."
                      className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
                    />
                  </div>
                )}
            </div>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setInspectedSubmission(null);
                  setSelectedItem(null);
                }}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>

              {inspectedSubmission &&
                inspectedSubmission.status === 'In Progress' &&
                !isSubmittedInspectedItem && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCompleteSprintSubmission();
                      setInspectedSubmission(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B7B71] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#09645C]"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>Submit sprint</span>
                  </button>
                )}

              {(inspectedSubmission?.reportId || selectedItem?.reportId) && (
                <button
                  type="button"
                  onClick={() => {
                    const target =
                      inspectedSubmission?.reportId ||
                      selectedItem?.reportId ||
                      '';
                    setInspectedSubmission(null);
                    setSelectedItem(null);
                    if (target) openReport(target);
                  }}
                  className="rounded-lg bg-[#1F53C4] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1944A3]"
                >
                  Open feedback report
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {shortlistDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Shortlist and interview status"
        >
          <button
            type="button"
            aria-label="Close shortlist status drawer"
            onClick={() => setShortlistDrawerOpen(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Shortlist &amp; interview status
                </h2>
                <p className="text-[11px] text-slate-500">
                  {allShortlistRecords.length} active record
                  {allShortlistRecords.length === 1 ? '' : 's'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShortlistDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {allShortlistRecords.map((rec) => {
                const matchedSub = uniqueSubmissions.find((sub) => {
                  const keys = [sub.submissionId, sub.sprintId, sub.reportId]
                    .map(normKey)
                    .filter(Boolean);
                  const recKeys = [
                    rec.submissionId,
                    rec.sprintId,
                    rec.reportId,
                    rec.jobId,
                  ]
                    .map(normKey)
                    .filter(Boolean);
                  return keys.some((k) => recKeys.includes(k));
                });
                const reportTarget =
                  rec.reportId ||
                  matchedSub?.reportId ||
                  rec.submissionId ||
                  matchedSub?.submissionId ||
                  reportList[0]?.id ||
                  '';

                return (
                  <div
                    key={rec.id}
                    className="space-y-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#0F172A]">
                          {getShortlistRoleTitle(rec, jobLookup)}
                        </p>
                        <p className="truncate text-xs text-slate-600">
                          {getShortlistCompanyName(rec, jobLookup)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-800">
                        {rec.stage}
                      </span>
                    </div>

                    <dl className="grid grid-cols-1 gap-2 border-t border-slate-200/70 pt-2.5 text-[11px]">
                      <div>
                        <dt className="text-slate-500">Last updated</dt>
                        <dd className="font-medium text-[#0F172A]">
                          {rec.updatedAt
                            ? new Date(rec.updatedAt).toLocaleString()
                            : '—'}
                        </dd>
                      </div>
                    </dl>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShortlistDrawerOpen(false);
                          openReport(reportTarget);
                        }}
                        className="rounded-lg bg-[#E8ECFA] px-3 py-1.5 text-xs font-semibold text-[#1F53C4] hover:bg-[#DCE3F8]"
                      >
                        View report
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
              {shortlistRecords.length > 0 && (
                <button
                  type="button"
                  onClick={dismissAllShortlists}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Dismiss banner
                </button>
              )}
              <button
                type="button"
                onClick={() => setShortlistDrawerOpen(false)}
                className="rounded-lg bg-[#0B7B71] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
              >
                Close
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export default CandidateDashboard;