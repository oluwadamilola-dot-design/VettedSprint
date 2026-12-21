import { syncReleasedResultToEmployerSnapshot } from './employerAdminSync';

export type CandidateSubmissionStatus =
  | 'Submitted'
  | 'Under review'
  | 'Scored'
  | 'Released';

export type AdminReleaseDecision = 'Passed' | 'Hold' | 'Not selected';

export interface CandidateArtifactSync {
  label: string;
  meta: string;
  url?: string;
}

export interface CandidateProfileSync {
  email?: string;
  location?: string;
  roleTrack?: string;
  portfolioUrl?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  headline?: string;
  experienceYears?: string;
}

export interface CandidateWorkspaceFileSync {
  path: string;
  summary?: string;
  url?: string;
}

export interface CandidateWorkspaceSync {
  repoUrl?: string;
  liveDemoUrl?: string;
  figmaUrl?: string;
  branch?: string;
  lastSavedAt?: string;
  notes?: string;
  files?: CandidateWorkspaceFileSync[];
}

export interface CandidateAssessmentRecordSync {
  id: string;
  title: string;
  track?: string;
  status: 'Completed' | 'In progress' | 'Submitted' | 'Scored';
  score100?: number;
  durationLabel?: string;
  completedAt?: string;
}

export interface CandidateApplicationSync {
  id: string;
  candidateId: string;
  candidateName: string;
  candidateEmail?: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  stage: 'Applied' | 'Sprint started' | 'Submitted' | 'Shortlisted';
  updatedAt: string;
}

export interface CandidateSubmissionSync {
  id: string;
  candidateId: string;
  candidateName: string;
  candidateEmail?: string;
  jobId: string;
  sprintId?: string;
  openingTitle: string;
  versionLabel: string;
  submittedAt: string;
  status: CandidateSubmissionStatus;
  artifacts: CandidateArtifactSync[];
  summaryNote?: string;
  profile?: CandidateProfileSync;
  workspace?: CandidateWorkspaceSync;
  assessmentsTaken?: CandidateAssessmentRecordSync[];
}

export interface ReleasedCriterionBreakdown {
  criterionId: string;
  criterionName: string;
  score: 1 | 2 | 3 | 4;
  weight: number;
  notes: string;
}

export interface CandidateReleasedResultSync {
  submissionId: string;
  candidateId: string;
  candidateEmail?: string;
  candidateName: string;
  openingTitle: string;
  score100: number;
  decision: AdminReleaseDecision;
  reportSummary: string;
  criteriaBreakdown?: ReleasedCriterionBreakdown[];
  releasedAt: string;
  feedback?: string;
}

export interface CandidateAdminSnapshot {
  applications: CandidateApplicationSync[];
  submissions: CandidateSubmissionSync[];
  releasedResults: CandidateReleasedResultSync[];
  updatedAt: string;
}

export interface SyncSprintSubmissionInput {
  submissionId: string;
  sprintId: string;
  roleTitle: string;
  trackLabel: string;
  submittedAt: string;
  elapsedSeconds: number;
  completedDeliverables?: number;
  totalDeliverables?: number;
  approachExplanation?: string;
  notes?: string;
  files?: Array<{ name?: string; path?: string; url?: string }>;
  candidateId?: string;
  candidateName?: string;
  candidateEmail?: string;
  jobId?: string;
  companyName?: string;
  repoUrl?: string;
  liveDemoUrl?: string;
  figmaUrl?: string;
  branch?: string;
  profile?: CandidateProfileSync;
  assessmentsTaken?: CandidateAssessmentRecordSync[];
}

export const CANDIDATE_ADMIN_STORAGE_KEY =
  'vettedsprint_candidate_admin_snapshot_v1';
export const CANDIDATE_ADMIN_BROADCAST_CHANNEL =
  'vettedsprint_candidate_admin_channel';
export const CANDIDATE_SYNC_EVENT = 'vettedsprint:candidate-sync';

const listeners = new Set<() => void>();
let candidateBroadcastChannel: BroadcastChannel | null = null;

function getCandidateBroadcastChannel(): BroadcastChannel | null {
  if (
    typeof window === 'undefined' ||
    typeof BroadcastChannel === 'undefined'
  ) {
    return null;
  }
  if (!candidateBroadcastChannel) {
    try {
      candidateBroadcastChannel = new BroadcastChannel(
        CANDIDATE_ADMIN_BROADCAST_CHANNEL,
      );
    } catch {
      candidateBroadcastChannel = null;
    }
  }
  return candidateBroadcastChannel;
}

function emptySnapshot(): CandidateAdminSnapshot {
  return {
    applications: [],
    submissions: [],
    releasedResults: [],
    updatedAt: new Date(0).toISOString(),
  };
}

function normalizeIdentity(value?: string): string {
  return (value ?? '').trim().toLowerCase();
}

function sameCandidateIdentity(
  a: { candidateId?: string; candidateEmail?: string },
  b: { candidateId?: string; candidateEmail?: string },
): boolean {
  const emailA = normalizeIdentity(a.candidateEmail);
  const emailB = normalizeIdentity(b.candidateEmail);
  if (emailA && emailB) return emailA === emailB;

  const idA = normalizeIdentity(a.candidateId);
  const idB = normalizeIdentity(b.candidateId);
  if (
    !idA ||
    !idB ||
    idA === 'pending id' ||
    idB === 'pending id' ||
    idA === 'vs-g id' ||
    idB === 'vs-g id'
  ) {
    return false;
  }
  return idA === idB;
}

function notifySnapshotListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function readCandidateAdminSnapshot(): CandidateAdminSnapshot {
  if (typeof window === 'undefined') return emptySnapshot();
  try {
    const raw = window.localStorage.getItem(CANDIDATE_ADMIN_STORAGE_KEY);
    if (!raw) return emptySnapshot();
    const parsed = JSON.parse(raw) as Partial<CandidateAdminSnapshot>;
    return {
      applications: Array.isArray(parsed.applications) ? parsed.applications : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      releasedResults: Array.isArray(parsed.releasedResults)
        ? parsed.releasedResults
        : [],
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return emptySnapshot();
  }
}

export function writeCandidateAdminSnapshot(
  next: CandidateAdminSnapshot,
): void {
  if (typeof window === 'undefined') return;
  const payload: CandidateAdminSnapshot = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  const serialized = JSON.stringify(payload);

  try {
    window.localStorage.setItem(CANDIDATE_ADMIN_STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota/security errors
  }

  try {
    window.dispatchEvent(new CustomEvent(CANDIDATE_SYNC_EVENT));
  } catch {
    // ignore event dispatch errors
  }

  try {
    getCandidateBroadcastChannel()?.postMessage({
      type: 'snapshot',
      key: CANDIDATE_ADMIN_STORAGE_KEY,
      updatedAt: payload.updatedAt,
    });
  } catch {
    // ignore BroadcastChannel errors
  }

  notifySnapshotListeners();
}

export function upsertCandidateApplication(
  app: CandidateApplicationSync,
): void {
  const current = readCandidateAdminSnapshot();
  const nextApps = [
    app,
    ...current.applications.filter(
      (item) =>
        item.id !== app.id &&
        !(
          sameCandidateIdentity(item, app) &&
          normalizeIdentity(item.jobId) === normalizeIdentity(app.jobId) &&
          item.stage !== 'Shortlisted'
        ),
    ),
  ];
  writeCandidateAdminSnapshot({ ...current, applications: nextApps });
}

export function upsertCandidateSubmission(
  sub: CandidateSubmissionSync,
): void {
  const current = readCandidateAdminSnapshot();
  const existing = current.submissions.find(
    (item) =>
      item.id === sub.id ||
      (sameCandidateIdentity(item, sub) &&
        normalizeIdentity(item.jobId) === normalizeIdentity(sub.jobId) &&
        (!sub.sprintId ||
          !item.sprintId ||
          normalizeIdentity(item.sprintId) === normalizeIdentity(sub.sprintId))),
  );

  const preservedStatus =
    existing?.status === 'Released' ? ('Released' as const) : sub.status;

  const nextSubs = [
    { ...sub, status: preservedStatus },
    ...current.submissions.filter(
      (item) =>
        item.id !== sub.id &&
        !(
          sameCandidateIdentity(item, sub) &&
          normalizeIdentity(item.jobId) === normalizeIdentity(sub.jobId) &&
          (!sub.sprintId ||
            !item.sprintId ||
            normalizeIdentity(item.sprintId) ===
              normalizeIdentity(sub.sprintId))
        ),
    ),
  ];
  writeCandidateAdminSnapshot({ ...current, submissions: nextSubs });
}

export function syncSprintSubmissionToAdmin(
  record: SyncSprintSubmissionInput,
): CandidateSubmissionSync {
  let auth: Record<string, unknown> | null = null;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('vettedsprint_auth');
      auth = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch {
      auth = null;
    }
  }

  const candidateEmail =
    record.candidateEmail?.trim() ||
    (typeof auth?.email === 'string' ? auth.email.trim() : undefined);

  const candidateId =
    record.candidateId?.trim() ||
    (typeof auth?.candidateId === 'string' ? auth.candidateId.trim() : '') ||
    (typeof auth?.id === 'string' ? auth.id.trim() : '') ||
    candidateEmail ||
    'Pending ID';

  const candidateName =
    record.candidateName?.trim() ||
    (typeof auth?.name === 'string' ? auth.name.trim() : '') ||
    'Candidate';

  const jobId = (record.jobId || record.sprintId).trim();
  const companyName =
    record.companyName?.trim() || record.trackLabel?.trim() || 'Partner Employer';
  const submittedAt = record.submittedAt || new Date().toISOString();
  const minutes = Math.max(1, Math.round((record.elapsedSeconds || 0) / 60));
  const summaryNote =
    record.approachExplanation?.trim() || record.notes?.trim() || undefined;

  upsertCandidateApplication({
    id: `app-${record.sprintId}-${candidateEmail || candidateId}`,
    candidateId,
    candidateName,
    candidateEmail,
    jobId,
    jobTitle: record.roleTitle,
    companyName,
    stage: 'Submitted',
    updatedAt: submittedAt,
  });

  const submission: CandidateSubmissionSync = {
    id: record.submissionId,
    candidateId,
    candidateName,
    candidateEmail,
    jobId,
    sprintId: record.sprintId,
    openingTitle: record.roleTitle,
    versionLabel: `Submitted · ${minutes} min`,
    submittedAt,
    status: 'Submitted',
    artifacts: (record.files ?? []).map((file, idx) => ({
      label: file.name || file.path || `Deliverable ${idx + 1}`,
      meta: record.trackLabel || 'Workspace artifact',
      url: file.url,
    })),
    summaryNote,
    profile: {
      email: candidateEmail,
      roleTrack: record.trackLabel,
      ...record.profile,
    },
    workspace: {
      repoUrl: record.repoUrl,
      liveDemoUrl: record.liveDemoUrl,
      figmaUrl: record.figmaUrl,
      branch: record.branch,
      lastSavedAt: submittedAt,
      notes: summaryNote,
      files: (record.files ?? [])
        .filter((file) => Boolean(file.path || file.name))
        .map((file) => ({
          path: file.path || file.name || 'deliverable',
          url: file.url,
        })),
    },
    assessmentsTaken: record.assessmentsTaken,
  };

  upsertCandidateSubmission(submission);
  return submission;
}

/**
 * Call this when an employer shortlists a candidate so the candidate's
 * application stage in the snapshot updates to 'Shortlisted'.
 */
export function syncEmployerShortlistToCandidateSnapshot(input: {
  submissionId?: string;
  candidateId?: string;
  candidateEmail?: string;
  jobId?: string;
  updatedAt?: string;
}): void {
  const current = readCandidateAdminSnapshot();
  const updatedAt = input.updatedAt || new Date().toISOString();
  const matchedSub = input.submissionId
    ? current.submissions.find(
        (s) => normalizeIdentity(s.id) === normalizeIdentity(input.submissionId),
      )
    : undefined;

  const targetIdentity = {
    candidateId: matchedSub?.candidateId || input.candidateId,
    candidateEmail:
      input.candidateEmail ||
      matchedSub?.candidateEmail ||
      matchedSub?.profile?.email,
  };
  const targetJobId = normalizeIdentity(input.jobId || matchedSub?.jobId);

  let changed = false;
  const nextApps = current.applications.map((app) => {
    const sameCand = sameCandidateIdentity(app, targetIdentity);
    const sameJob =
      !targetJobId ||
      targetJobId === 'unassigned-job' ||
      normalizeIdentity(app.jobId) === targetJobId;
    if (sameCand && sameJob) {
      changed = true;
      return {
        ...app,
        stage: 'Shortlisted' as const,
        updatedAt,
      };
    }
    return app;
  });

  if (changed) {
    writeCandidateAdminSnapshot({ ...current, applications: nextApps });
  }
}

export function publishCandidateReleasedResult(
  result: CandidateReleasedResultSync,
): void {
  const current = readCandidateAdminSnapshot();
  const matchedSubmission = current.submissions.find(
    (item) =>
      normalizeIdentity(item.id) === normalizeIdentity(result.submissionId),
  );
  const canonicalCandidateId =
    matchedSubmission?.candidateId || result.candidateId;
  const canonicalEmail =
    result.candidateEmail ||
    matchedSubmission?.candidateEmail ||
    matchedSubmission?.profile?.email;

  const normalizedResult: CandidateReleasedResultSync = {
    ...result,
    candidateId: canonicalCandidateId,
    candidateEmail: canonicalEmail,
  };

  const nextResults = [
    normalizedResult,
    ...current.releasedResults.filter(
      (item) =>
        normalizeIdentity(item.submissionId) !==
        normalizeIdentity(normalizedResult.submissionId),
    ),
  ];
  const nextSubs = current.submissions.map((item) =>
    normalizeIdentity(item.id) ===
    normalizeIdentity(normalizedResult.submissionId)
      ? { ...item, status: 'Released' as const }
      : item,
  );
  writeCandidateAdminSnapshot({
    ...current,
    submissions: nextSubs,
    releasedResults: nextResults,
  });

  syncReleasedResultToEmployerSnapshot({
    submissionId: normalizedResult.submissionId,
    candidateId: canonicalCandidateId,
    candidateName: normalizedResult.candidateName,
    openingTitle: normalizedResult.openingTitle,
    score100: normalizedResult.score100,
    decision: normalizedResult.decision,
    reportSummary: normalizedResult.reportSummary,
    releasedAt: normalizedResult.releasedAt,
    feedback: normalizedResult.feedback,
  });
}

export function getReleasedResultForCandidate(params: {
  submissionId?: string;
  candidateId?: string;
  candidateEmail?: string;
}): CandidateReleasedResultSync | null {
  const snap = readCandidateAdminSnapshot();
  const normalizedSubId = normalizeIdentity(params.submissionId);
  const normalizedCandidateId = normalizeIdentity(params.candidateId);
  const normalizedEmail = normalizeIdentity(params.candidateEmail);

  if (normalizedSubId) {
    const bySub = snap.releasedResults.find(
      (r) => normalizeIdentity(r.submissionId) === normalizedSubId,
    );
    if (bySub) return bySub;
  }

  if (normalizedEmail) {
    const byEmail = snap.releasedResults.find(
      (r) => normalizeIdentity(r.candidateEmail) === normalizedEmail,
    );
    if (byEmail) return byEmail;
  }

  if (normalizedCandidateId) {
    const byCand = snap.releasedResults.find(
      (r) => normalizeIdentity(r.candidateId) === normalizedCandidateId,
    );
    if (byCand) return byCand;
  }

  return null;
}

export function subscribeCandidateAdminSnapshot(
  listener: () => void,
): () => void {
  if (typeof window === 'undefined') return () => {};

  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === CANDIDATE_ADMIN_STORAGE_KEY) {
      listener();
    }
  };

  const channel = getCandidateBroadcastChannel();
  const onChannelMessage = () => {
    listener();
  };

  window.addEventListener('storage', onStorage);
  window.addEventListener(CANDIDATE_SYNC_EVENT, listener);
  channel?.addEventListener('message', onChannelMessage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CANDIDATE_SYNC_EVENT, listener);
    channel?.removeEventListener('message', onChannelMessage);
  };
}