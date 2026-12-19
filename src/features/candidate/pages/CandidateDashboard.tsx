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
): FeedbackReportRecord {
  const published = record.publishedReport;
  const overallScore =
    typeof published?.overallScore === 'number'
      ? Math.max(0, Math.min(100, Math.round(published.overallScore)))
      : 0;
  const durationLabel = formatDurationMinutes(record.elapsedSeconds);
  const submittedDate = new Date(record.submittedAt).toLocaleDateString();

  const criteria: CriterionScore[] =
    published?.criteria && published.criteria.length > 0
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
              published?.reviewerNote?.trim() ||
              'Graded and published by admin.',
            barColor: overallScore >= 85 ? 'teal' : 'blue',
          },
        ];

  return {
    id: record.reportId,
    dropdownLabel: `${record.roleTitle} (${overallScore}/100)`,
    breadcrumbTrail: `Openings > ${record.roleTitle} > Submitted > Feedback Report`,
    overallScore,
    badgeText:
      published?.badgeText?.trim() ||
      (overallScore >= 70 ? 'Admin-verified sprint' : 'Reviewed sprint'),
    title: `${record.roleTitle} — Assessment Report`,
    metaSummary: `${record.trackLabel} · ${durationLabel} · Submitted ${submittedDate}`,
    criteriaCountLabel: `${criteria.length} scored ${criteria.length === 1 ? 'criterion' : 'criteria'}`,
    criteria,
    strengths:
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

export function CandidateDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const { reportId } = useParams();
  const locationState = (location.state as CandidateNavState | null) ?? null;

  const [employerJobsRevision, setEmployerJobsRevision] = useState(0);
  const [authRevision, setAuthRevision] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [submissions, setSubmissions] = useState<SprintSubmissionRecord[]>(() =>
    readAllSprintSubmissions(),
  );
  const [remoteTasks, setRemoteTasks] = useState<TaskRecord[]>([]);
  const [isSyncingSubmissions, setIsSyncingSubmissions] = useState(false);
  const [submissionsSyncError, setSubmissionsSyncError] = useState<string | null>(
    null,
  );

  const syncSubmissionsFromBackend = useCallback(async () => {
    const localList = readAllSprintSubmissions();
    setIsSyncingSubmissions(true);
    setSubmissionsSyncError(null);

    try {
      const remoteList = await submissionsApi.listOwn();
      setSubmissions(mergeCandidateSubmissions(localList, remoteList));
    } catch (err) {
      setSubmissions(localList);
      setSubmissionsSyncError(
        err instanceof Error ? err.message : 'Showing cached submissions.',
      );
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
    const refreshSubmissions = () => {
      setSubmissions(readAllSprintSubmissions());
      if (!cancelled) {
        void syncSubmissionsFromBackend();
      }
    };

    void syncSubmissionsFromBackend();

    window.addEventListener('storage', refreshJobs);
    window.addEventListener('focus', refreshJobs);
    window.addEventListener('focus', refreshSubmissions);
    window.addEventListener(EMPLOYER_JOBS_UPDATED_EVENT, refreshJobs);
    window.addEventListener('storage', refreshSubmissions);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, refreshSubmissions);
    window.addEventListener('storage', refreshAuth);

    return () => {
      cancelled = true;
      window.removeEventListener('storage', refreshJobs);
      window.removeEventListener('focus', refreshJobs);
      window.removeEventListener('focus', refreshSubmissions);
      window.removeEventListener(EMPLOYER_JOBS_UPDATED_EVENT, refreshJobs);
      window.removeEventListener('storage', refreshSubmissions);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, refreshSubmissions);
      window.removeEventListener('storage', refreshAuth);
    };
  }, [syncSubmissionsFromBackend]);

  const uniqueSubmissions = useMemo<SprintSubmissionRecord[]>(() => {
    const byId = new Map<string, SprintSubmissionRecord>();
    for (const sub of submissions) {
      if (!sub || typeof sub !== 'object') continue;
      const key = (sub.submissionId || sub.reportId || '').trim();
      if (!key) continue;
      if (!byId.has(key)) byId.set(key, sub);
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.submittedAt || '').localeCompare(a.submittedAt || ''),
    );
  }, [submissions]);

  const publishedSubmissions = useMemo(
    () => uniqueSubmissions.filter(isSubmissionReportPublished),
    [uniqueSubmissions],
  );

  const pendingReviewCount = Math.max(
    0,
    uniqueSubmissions.length - publishedSubmissions.length,
  );

  const allJobOpenings = useMemo<VersionedJobOpening[]>(
    () =>
      deduplicateOpenJobOpenings(
        mergeEmployerTasks(mergeEmployerJobOpenings(JOB_OPENINGS), remoteTasks),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employerJobsRevision, remoteTasks],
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
      const report = buildFeedbackReportFromSubmission(sub);
      map[report.id] = report;
      map[sub.submissionId] = report;
    }
    return map;
  }, [publishedSubmissions]);

  const reportList = useMemo<FeedbackReportRecord[]>(() => {
    const unique = new Map<string, FeedbackReportRecord>();
    for (const report of Object.values(feedbackReportsMap)) {
      unique.set(report.id, report);
    }
    return Array.from(unique.values());
  }, [feedbackReportsMap]);

  const assessmentHistory = useMemo<AssessmentHistoryItem[]>(() => {
    return uniqueSubmissions.map((sub) => {
      const published = isSubmissionReportPublished(sub);
      const score = sub.publishedReport?.overallScore ?? 0;
      const isVerified = published && score >= 70;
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
        status: isVerified ? 'Verified' : 'In Review',
        actionLabel: 'View feedback',
        summary:
          sub.approachExplanation ||
          sub.notes ||
          'Submitted via VettedSprint Workspace.',
      };
    });
  }, [uniqueSubmissions]);

  const verifiedMicroSprints = useMemo<VerifiedSprintItem[]>(() => {
    return publishedSubmissions
      .map((sub) => {
        const score = sub.publishedReport?.overallScore ?? 0;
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
  }, [publishedSubmissions]);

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

    for (const sub of uniqueSubmissions) {
      const published = isSubmissionReportPublished(sub);
      const score = sub.publishedReport?.overallScore ?? 0;
      const isVerified = published && score >= 70;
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
          published ? 'Published by admin' : 'Pending admin review'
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
  }, [activeSprintOpening, isActiveSprintSubmitted, uniqueSubmissions]);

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
      feedbackReportsMap,
      fingerprintsByJobId,
      navigate,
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
      const nextPrimary = next[0] || '';
      setProfileTrack(nextPrimary);
      setSelectedTrack('');
      setInspectingJob(null);
      setDetailJob(null);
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
    const totalDeliverables = activeSprintOpening?.starterResources.length || 1;
    const completedDeliverables = explanationDraft.trim()
      ? totalDeliverables
      : Math.max(1, totalDeliverables - 1);
    const activeFingerprint =
      (activeSprintOpening && fingerprintsByJobId[activeSprintOpening.id]) ||
      sessionStorage.getItem('vettedsprint_active_sprint_fp') ||
      undefined;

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
      roleTitle: activeSprintOpening?.title || activeSprintId,
      trackLabel: activeSprintOpening?.trackLabel || profileTrack || 'General',
      submittedAt: new Date().toISOString(),
      elapsedSeconds,
      completedDeliverables,
      totalDeliverables,
      files: [],
      approachExplanation: explanationDraft.trim() || undefined,
      reportStatus: 'pending_review',
      reportPublished: false,
      sprintFingerprint: activeFingerprint,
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
    const latestPublished = publishedSubmissions[0];
    if (!latestPublished?.publishedReport) return null;
    return Math.max(
      0,
      Math.min(100, Math.round(latestPublished.publishedReport.overallScore)),
    );
  }, [publishedSubmissions]);

  const activeJob = detailJob ?? inspectingJob;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F4F8F7] text-[#0F172A]">
      <aside className="hidden flex-col justify-between border-r border-slate-200/80 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-56">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex h-16 shrink-0 items-center border-b border-slate-100 px-5">
            <BrandLogo to="/" />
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
                <BrandLogo to="/" />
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
            <BrandLogo to="/" />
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

          {activeNav === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-700">
                    Completed assessments
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0F172A]">
                    {completedAssessmentsTotal}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {completedAssessmentsTotal === 0
                      ? 'No sprints submitted yet'
                      : `${publishedSubmissions.length} published · ${pendingReviewCount} pending review`}
                  </p>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-700">
                    Latest verified score
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0B7B71]">
                    {latestVerifiedScore !== null
                      ? `${latestVerifiedScore}/100`
                      : 'Pending'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {latestVerifiedScore !== null
                      ? 'Published by admin review'
                      : pendingReviewCount > 0
                        ? 'Awaiting admin grading & publish'
                        : 'Awaiting first verified sprint'}
                  </p>
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-5">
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
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <div className="min-w-0">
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

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 self-end sm:self-auto">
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
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <div className="min-w-0">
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
                      className="w-fit shrink-0 self-end rounded-[6px] bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] sm:self-auto"
                    >
                      Explore open roles
                    </button>
                  </div>
                </section>
              )}

              <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Assessment history
                    </h2>
                    <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                      {trackBadgeText}
                    </span>
                    {isSyncingSubmissions && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Syncing...
                      </span>
                    )}
                    {!isSyncingSubmissions && submissionsSyncError && (
                      <span
                        title={submissionsSyncError}
                        className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-medium text-amber-700"
                      >
                        Cached view
                      </span>
                    )}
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
                  <div className="mt-4 flex flex-col rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-10 text-left sm:items-center sm:text-center">
                    <ClipboardCheck className="h-6 w-6 text-slate-400 sm:mx-auto" />
                    <h3 className="mt-2.5 text-xs font-bold text-[#0F172A]">
                      No assessments completed yet
                    </h3>
                    <p className="mt-1 max-w-md text-[11px] text-slate-600 sm:mx-auto">
                      Your submitted sprints, assessor review statuses, and
                      verified scores will appear here once you complete your
                      first task.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-4 inline-flex w-fit shrink-0 items-center gap-1.5 self-end rounded-[6px] bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] sm:self-center"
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
                        {filteredHistory.map((item) => {
                          const canOpenFeedback = Boolean(
                            item.reportId && feedbackReportsMap[item.reportId],
                          );
                          return (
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
                                        : 'bg-amber-50 text-amber-700'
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
                                  disabled={!canOpenFeedback && !item.summary}
                                  onClick={() => {
                                    if (canOpenFeedback) {
                                      openReport(item.reportId);
                                    } else {
                                      setSelectedItem(item);
                                    }
                                  }}
                                  className="rounded-[6px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50"
                                >
                                  {canOpenFeedback
                                    ? 'View feedback'
                                    : 'Details'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {activeNav === 'job-openings' && (
            <div className="space-y-4">
              {!activeJob ? (
                <>
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div className="min-w-0">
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

                  <div className="flex flex-col gap-3 rounded-xl border border-slate-200/70 bg-white p-3.5 md:flex-row md:flex-nowrap md:items-center md:justify-between">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOpeningsScope('all');
                          setSelectedTrack('');
                          setInspectingJob(null);
                          setDetailJob(null);
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          openingsScope === 'all'
                            ? 'bg-[#0B7B71] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        All openings ({allJobOpenings.length})
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setOpeningsScope('my-track');
                          setSelectedTrack('');
                          setInspectingJob(null);
                          setDetailJob(null);
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          openingsScope === 'my-track'
                            ? 'bg-[#0B7B71] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        My track
                      </button>

                      {availableTrackFilters.map((track) => {
                        const active = selectedTrack === track;
                        return (
                          <button
                            key={track}
                            type="button"
                            onClick={() => {
                              setSelectedTrack(track);
                              setInspectingJob(null);
                              setDetailJob(null);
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

                    <div className="relative w-full shrink-0 md:w-56">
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
                    <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-left sm:text-center">
                      <p className="text-xs font-bold text-[#0F172A]">
                        No open employer roles match your current filter
                        {openingsScope === 'my-track' && selectedTracks.length > 0
                          ? ` in ${selectedTracks.join(', ')}`
                          : ''}
                        .
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 sm:justify-center">
                        {openingsScope === 'my-track' &&
                          allJobOpenings.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setOpeningsScope('all')}
                              className="rounded-[6px] border border-[#0B7B71] bg-white px-4 py-2 text-xs font-semibold text-[#0B7B71] hover:bg-[#E6F4F2]"
                            >
                              Show all openings ({allJobOpenings.length})
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => handleNavClick('profile')}
                          className="rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
                        >
                          Manage tracks in Profile
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {filteredJobs.map((job) => {
                        const duplicateRecord = findDuplicateSubmissionForJob(
                          uniqueSubmissions,
                          job,
                          fingerprintsByJobId[job.id],
                        );
                        const isApplied =
                          Boolean(duplicateRecord) ||
                          submittedSprintIds.includes(job.sprintId);

                        return (
                          <article
                            key={job.id}
                            className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200/70 bg-white p-5"
                          >
                            <div>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                                    {job.companyAndLocation}
                                  </span>
                                  {isApplied && (
                                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                      Applied
                                    </span>
                                  )}
                                </div>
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
                                      isApplied
                                        ? 'font-semibold text-emerald-700'
                                        : job.sprintBadgeTone === 'teal'
                                          ? 'font-semibold text-[#0B7B71]'
                                          : 'font-semibold text-[#1F53C4]'
                                    }
                                  >
                                    {isApplied ? 'Applied' : job.sprintBadge}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs font-bold text-[#0F172A]">
                                  {job.sprintName}
                                </p>
                              </div>
                            </div>

                            <div className="mt-4 flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                              <span className="text-[10px] font-medium text-slate-600">
                                {isApplied
                                  ? 'Applied · Sprint submitted'
                                  : job.applicantsCount === 0
                                    ? 'Be the first to apply'
                                    : `${job.applicantsCount} applicants in sprint`}
                              </span>
                              <div className="flex flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
                                {isApplied &&
                                  duplicateRecord &&
                                  isSubmissionReportPublished(
                                    duplicateRecord,
                                  ) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openReport(duplicateRecord.reportId)
                                      }
                                      className="rounded-[6px] border border-[#0B7B71] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B7B71] transition-colors hover:bg-[#E6F4F2]"
                                    >
                                      View feedback
                                    </button>
                                  )}
                                <button
                                  type="button"
                                  onClick={() => void handleInspectJob(job)}
                                  className="rounded-[6px] bg-[#1F53C4] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3]"
                                >
                                  view job details
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectingJob(null);
                      setDetailJob(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#0F172A]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to job openings</span>
                  </button>

                  {(() => {
                    const duplicateRecord = findDuplicateSubmissionForJob(
                      uniqueSubmissions,
                      activeJob,
                      fingerprintsByJobId[activeJob.id],
                    );
                    const isApplied =
                      Boolean(duplicateRecord) ||
                      submittedSprintIds.includes(activeJob.sprintId);

                    return (
                      <div className="rounded-xl border border-slate-200/70 bg-white p-6">
                        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                                {activeJob.trackLabel}
                              </span>
                              {isApplied && (
                                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  Applied
                                </span>
                              )}
                              {isLoadingJobDetails && (
                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
                                  Syncing rubric...
                                </span>
                              )}
                              <span className="text-[11px] font-medium text-slate-600">
                                {activeJob.durationLabel}
                              </span>
                            </div>

                            <h2 className="mt-2.5 text-xl font-bold text-[#0F172A]">
                              {activeJob.sprintName}
                            </h2>
                            <p className="mt-1 text-xs leading-relaxed text-slate-600">
                              {activeJob.description}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
                            {isApplied &&
                              duplicateRecord &&
                              isSubmissionReportPublished(
                                duplicateRecord,
                              ) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openReport(duplicateRecord.reportId)
                                  }
                                  className="rounded-[6px] border border-[#0B7B71] bg-white px-4 py-2 text-xs font-semibold text-[#0B7B71] transition-colors hover:bg-[#E6F4F2]"
                                >
                                  View feedback
                                </button>
                              )}
                            <button
                              type="button"
                              disabled={isApplied}
                              onClick={() => void beginSprintSession(activeJob)}
                              className={`inline-flex items-center gap-1.5 rounded-[6px] px-4 py-2 text-xs font-semibold transition-colors ${
                                isApplied
                                  ? 'cursor-not-allowed bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                                  : 'bg-[#0B7B71] text-white hover:bg-[#09645C]'
                              }`}
                            >
                              {isApplied ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3 w-3 fill-current" />
                              )}
                              <span>
                                {isApplied ? 'Applied' : 'Begin assessment'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-6 lg:col-span-7">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Role instructions
                      </h3>

                      <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
                        {activeJob.instructions.map((step) => (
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
                          {activeJob.starterResources.map((res) => (
                            <div
                              key={res.file}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-slate-200/80 bg-[#F8FAFC] px-3 py-2 text-xs"
                            >
                              <span className="break-all font-mono text-[11px] font-medium text-[#0F172A]">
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

                    <div className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-6 lg:col-span-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Evaluation rubric
                        </h3>
                        <span className="text-[10px] font-medium text-slate-600">
                          100% transparent
                        </span>
                      </div>

                      <div className="mt-3.5 space-y-3">
                        {activeJob.rubric.map((criterion) => (
                          <div
                            key={criterion.title}
                            className="rounded-lg border border-slate-200/70 bg-[#F8FAFC] p-3.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F172A]">
                              <span>{criterion.title}</span>
                              <span className="shrink-0 text-[#0B7B71]">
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

          {activeNav === 'assessments' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0">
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
                  className="inline-flex w-fit shrink-0 items-center gap-1.5 self-end rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] sm:self-auto"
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
                  <div className="mt-4 flex flex-col rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-12 text-left sm:items-center sm:text-center">
                    <ClipboardCheck className="h-6 w-6 text-slate-400 sm:mx-auto" />
                    <h2 className="mt-2.5 text-xs font-bold text-[#0F172A]">
                      {assessmentFilter === 'All'
                        ? 'No assessments yet'
                        : `No ${assessmentFilter.toLowerCase()} assessments`}
                    </h2>
                    <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-600 sm:mx-auto">
                      You have not started or submitted any micro-sprints yet.
                      Select an open role to begin an assessment in the
                      workspace.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-4 inline-flex w-fit shrink-0 items-center gap-1.5 self-end rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] sm:self-center"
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
                        className="flex flex-col gap-2.5 rounded-xl border border-slate-200/60 bg-[#FAFBFB] px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4"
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
                          className="w-fit shrink-0 self-end rounded-[6px] bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] sm:self-auto"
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

          {activeNav === 'feedback-report' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200/70 bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 md:flex-nowrap">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                        {activeReport
                          ? activeReport.badgeText
                          : 'Pending admin review'}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {activeReport?.metaSummary ||
                          'Openings > Sprint > Submitted > Feedback Report'}
                      </span>
                    </div>

                    <h1 className="mt-2.5 text-lg font-bold tracking-tight text-[#0F172A]">
                      {activeReport?.title || 'Assessment Report'}
                    </h1>
                    <p className="mt-1 text-xs text-slate-600">
                      {activeReport?.breadcrumbTrail ||
                        'Remote · Frontend developer — Practical Micro-Sprint · Workspace submission'}
                    </p>
                  </div>

                  {reportList.length > 0 && (
                    <div className="relative w-full shrink-0 md:w-72">
                      <select
                        aria-label="Previous reports"
                        value={selectedReportId}
                        onChange={(e) => openReport(e.target.value)}
                        className="w-full appearance-none truncate rounded-lg border border-slate-200 bg-white py-2 pr-8 pl-3 text-xs font-medium text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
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
              </div>

              {!activeReport ? (
                <div className="rounded-xl border border-slate-200/70 bg-white p-6 sm:p-8">
                  <div className="flex flex-col items-start justify-center rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-12 text-left sm:items-center sm:text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-slate-200 bg-white">
                      <span className="text-xs font-extrabold text-amber-600">
                        {pendingReviewCount > 0 ? 'Pending' : '0/100'}
                      </span>
                    </div>

                    <h2 className="mt-4 text-base font-bold text-[#0F172A]">
                      {pendingReviewCount > 0
                        ? 'Feedback report pending admin review'
                        : 'No feedback report yet'}
                    </h2>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                      {pendingReviewCount > 0
                        ? 'Your sprint has been submitted. Scores and rubric feedback will appear here once an admin grades and publishes your review.'
                        : 'No assessment has been completed and verified yet. Once you submit a sprint and receive assessor feedback, your detailed rubric breakdown will appear here.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-5 inline-flex w-fit shrink-0 items-center gap-2 self-end rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] sm:self-center"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Browse job openings</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
                      <div className="flex min-w-0 items-center gap-4">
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

                        <div className="min-w-0">
                          <span className="inline-block rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                            {activeReport.badgeText}
                          </span>
                          <h2 className="mt-1.5 text-lg font-bold text-[#0F172A]">
                            {activeReport.title}
                          </h2>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {activeReport.metaSummary}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleDownloadSummary}
                        className="inline-flex w-fit shrink-0 items-center gap-1.5 self-end rounded-[6px] bg-[#0B7B71] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] sm:self-auto"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download feedback summary</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="min-w-0 space-y-4 lg:col-span-7">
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
                        <section className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                            <ThumbsUp className="h-3.5 w-3.5 text-[#0F172A]" />
                            <span>Strengths</span>
                          </div>
                          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                            {activeReport.strengths}
                          </p>
                        </section>

                        <section className="min-w-0 rounded-xl border border-slate-200/70 bg-white p-5">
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

                    <div className="min-w-0 space-y-4 lg:col-span-5">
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

              <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12">
                {/* 1. Profile card — first on mobile, right column on desktop */}
                <div className="order-1 min-w-0 space-y-3.5 rounded-xl border border-slate-200/70 bg-white p-5 lg:order-none lg:col-span-5 lg:col-start-8 lg:row-start-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0F172A]">Profile</h3>
                    <span className="text-[10px] font-medium text-slate-500">
                      Auto-saved
                    </span>
                  </div>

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

                {/* 2. Preferred sprint tracks — second on mobile, left bottom on desktop */}
                <section className="order-2 min-w-0 rounded-xl border border-slate-200/70 bg-white p-5 lg:order-none lg:col-span-7 lg:col-start-1 lg:row-start-2">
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
                          aria-pressed={active}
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

                {/* 3. Verified micro-sprints — third on mobile, left top on desktop */}
                <section className="order-3 min-w-0 rounded-xl border border-slate-200/70 bg-white p-5 lg:order-none lg:col-span-7 lg:col-start-1 lg:row-start-1">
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
                        Complete and verify your first practical sprint to earn a
                        verified badge on your profile.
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
                            <p className="truncate text-xs font-bold text-[#0F172A]">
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
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default CandidateDashboard;