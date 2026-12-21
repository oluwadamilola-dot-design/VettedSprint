import { syncSprintSubmissionToAdmin } from '../services/candidateAdminSync';

export type UxArtboardStateId = 'empty' | 'uploading' | 'error' | 'verified';

export interface UxArtboardSnapshot {
  id: UxArtboardStateId;
  label: string;
  stepBadge: string;
  title: string;
  helper: string;
  ctaLabel: string;
  secondaryLabel: string;
  tone: 'neutral' | 'info' | 'error' | 'success';
}

export interface UxCanvasSubmission {
  activeStateId: UxArtboardStateId;
  device: 'desktop' | 'mobile';
  mode: 'wireframe' | 'interactive';
  checks: {
    preserveState: boolean;
    recoveryCta: boolean;
    a11yContrast: boolean;
  };
  screens: Partial<Record<UxArtboardStateId, UxArtboardSnapshot>>;
}

export interface SubmittedFileSnapshot {
  name: string;
  language: string;
  content: string;
}

export type SubmissionReportStatus = 'pending_review' | 'graded' | 'published';

export interface PublishedCriterionScore {
  label: string;
  weight: string;
  score: number;
  maxScore: number;
  note: string;
  barColor?: 'teal' | 'blue';
}

export interface PublishedReportPayload {
  published: boolean;
  publishedAt?: string;
  publishedBy?: string;
  overallScore: number;
  badgeText?: string;
  reviewerNote?: string;
  strengths?: string;
  improvements?: string;
  criteria?: PublishedCriterionScore[];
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
  files: SubmittedFileSnapshot[];
  notes?: string;
  approachExplanation?: string;
  uxCanvas?: UxCanvasSubmission;
  // Admin grading & publish fields
  reportStatus?: SubmissionReportStatus;
  reportPublished?: boolean;
  publishedAt?: string;
  publishedReport?: PublishedReportPayload;
}

export interface SubmissionMetrics {
  submissionsCount: number;
  verifiedCount: number;
  publishedCount: number;
  records: SprintSubmissionRecord[];
}

export const SUBMISSIONS_STORAGE_KEY = 'vettedsprint_submissions_by_id';
export const LATEST_REPORT_ID_KEY = 'vettedsprint_latest_report_id';
export const SUBMISSIONS_UPDATED_EVENT = 'vettedsprint:submissions-updated';

function parseSubmissionStorage(
  raw: string | null,
): Record<string, SprintSubmissionRecord> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, SprintSubmissionRecord>;
  } catch {
    return {};
  }
}

function getRecordRecencyKey(record: SprintSubmissionRecord): string {
  return (
    record.publishedReport?.publishedAt ||
    record.publishedAt ||
    record.submittedAt ||
    ''
  );
}

function readSubmissionsMap(): Record<string, SprintSubmissionRecord> {
  if (typeof window === 'undefined') return {};

  let localMap: Record<string, SprintSubmissionRecord> = {};
  let sessionMap: Record<string, SprintSubmissionRecord> = {};

  try {
    localMap = parseSubmissionStorage(
      localStorage.getItem(SUBMISSIONS_STORAGE_KEY),
    );
  } catch {
    // ignore localStorage read errors
  }

  try {
    sessionMap = parseSubmissionStorage(
      sessionStorage.getItem(SUBMISSIONS_STORAGE_KEY),
    );
  } catch {
    // ignore sessionStorage read errors
  }

  const merged: Record<string, SprintSubmissionRecord> = { ...localMap };
  for (const [key, record] of Object.entries(sessionMap)) {
    const existing = merged[key];
    if (
      !existing ||
      getRecordRecencyKey(record).localeCompare(getRecordRecencyKey(existing)) >=
        0
    ) {
      merged[key] = record;
    }
  }
  return merged;
}

function writeSubmissionsMap(
  map: Record<string, SprintSubmissionRecord>,
  fallbackRecord?: SprintSubmissionRecord,
): void {
  if (typeof window === 'undefined') return;

  const serialized = JSON.stringify(map);
  let wroteLocal = false;
  let wroteSession = false;

  try {
    localStorage.setItem(SUBMISSIONS_STORAGE_KEY, serialized);
    wroteLocal = true;
  } catch {
    // ignore localStorage quota/security errors
  }

  try {
    sessionStorage.setItem(SUBMISSIONS_STORAGE_KEY, serialized);
    wroteSession = true;
  } catch {
    // ignore sessionStorage quota/security errors
  }

  if (!wroteLocal && !wroteSession && fallbackRecord) {
    try {
      sessionStorage.setItem(
        SUBMISSIONS_STORAGE_KEY,
        JSON.stringify({ [fallbackRecord.submissionId]: fallbackRecord }),
      );
    } catch {
      // ignore storage fallback errors
    }
  }
}

function notifySubmissionsUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event(SUBMISSIONS_UPDATED_EVENT));
  } catch {
    // ignore event errors
  }
}

function mirrorSubmissionToAdminSnapshot(
  record: SprintSubmissionRecord,
): void {
  if (typeof window === 'undefined') return;
  try {
    syncSprintSubmissionToAdmin({
      submissionId: record.submissionId,
      sprintId: record.sprintId,
      jobId: record.sprintId,
      roleTitle: record.roleTitle,
      trackLabel: record.trackLabel,
      submittedAt: record.submittedAt,
      elapsedSeconds: record.elapsedSeconds,
      completedDeliverables: record.completedDeliverables,
      totalDeliverables: record.totalDeliverables,
      approachExplanation: record.approachExplanation,
      notes: record.notes,
      files: (record.files ?? []).map((file) => ({
        name: file.name,
        path: file.name,
      })),
    });
  } catch {
    // ignore admin sync bridge errors
  }
}

export function isSubmissionReportPublished(
  record: SprintSubmissionRecord | null | undefined,
): boolean {
  if (!record) return false;
  if (record.publishedReport?.published === true) return true;
  if (record.reportPublished === true) return true;
  if (record.reportStatus === 'published') return true;
  return false;
}

export function saveSprintSubmission(
  record: SprintSubmissionRecord,
): SprintSubmissionRecord {
  const isPublished = isSubmissionReportPublished(record);
  const normalized: SprintSubmissionRecord = {
    ...record,
    submissionId: record.submissionId || `sub-${Date.now()}`,
    reportId: record.reportId || record.submissionId || `report-${Date.now()}`,
    submittedAt: record.submittedAt || new Date().toISOString(),
    files: Array.isArray(record.files) ? record.files : [],
    reportStatus: isPublished
      ? 'published'
      : (record.reportStatus ?? 'pending_review'),
    reportPublished: isPublished,
  };

  const map = readSubmissionsMap();
  map[normalized.reportId] = normalized;
  map[normalized.submissionId] = normalized;
  writeSubmissionsMap(map, normalized);

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LATEST_REPORT_ID_KEY, normalized.reportId);
      sessionStorage.setItem(LATEST_REPORT_ID_KEY, normalized.reportId);
    } catch {
      // ignore storage errors
    }
  }

  mirrorSubmissionToAdminSnapshot(normalized);
  notifySubmissionsUpdated();
  return normalized;
}

export function writeCompletedSprintSubmission(
  record: Omit<SprintSubmissionRecord, 'files'> & {
    files?: SubmittedFileSnapshot[];
  },
): SprintSubmissionRecord {
  return saveSprintSubmission({
    ...record,
    files: record.files ?? [],
    reportStatus: record.reportStatus ?? 'pending_review',
    reportPublished: false,
    publishedReport: undefined,
  });
}

export function publishSubmissionReport(
  submissionIdOrReportId: string,
  payload: Omit<PublishedReportPayload, 'published'>,
): SprintSubmissionRecord | null {
  const existing = getSprintSubmissionById(submissionIdOrReportId);
  if (!existing) return null;

  const publishedAt = payload.publishedAt || new Date().toISOString();
  const clampedScore = Math.max(
    0,
    Math.min(100, Math.round(payload.overallScore)),
  );

  return saveSprintSubmission({
    ...existing,
    reportStatus: 'published',
    reportPublished: true,
    publishedAt,
    publishedReport: {
      ...payload,
      published: true,
      publishedAt,
      overallScore: clampedScore,
    },
  });
}

export function unpublishSubmissionReport(
  submissionIdOrReportId: string,
): SprintSubmissionRecord | null {
  const existing = getSprintSubmissionById(submissionIdOrReportId);
  if (!existing) return null;

  return saveSprintSubmission({
    ...existing,
    reportStatus: existing.publishedReport ? 'graded' : 'pending_review',
    reportPublished: false,
    publishedAt: undefined,
    publishedReport: existing.publishedReport
      ? { ...existing.publishedReport, published: false }
      : undefined,
  });
}

export function getSprintSubmissionById(
  id: string,
): SprintSubmissionRecord | null {
  if (!id) return null;
  const map = readSubmissionsMap();
  if (map[id]) return map[id];

  return (
    Object.values(map).find(
      (item) => item.reportId === id || item.submissionId === id,
    ) ?? null
  );
}

export function readAllSprintSubmissions(): SprintSubmissionRecord[] {
  const map = readSubmissionsMap();
  const uniqueBySubmission = new Map<string, SprintSubmissionRecord>();

  for (const record of Object.values(map)) {
    if (!record || typeof record !== 'object') continue;
    const key = record.submissionId || record.reportId;
    if (!key) continue;
    uniqueBySubmission.set(key, record);
  }

  return Array.from(uniqueBySubmission.values()).sort((a, b) =>
    (b.submittedAt || '').localeCompare(a.submittedAt || ''),
  );
}

export function readPublishedSprintSubmissions(): SprintSubmissionRecord[] {
  return readAllSprintSubmissions().filter(isSubmissionReportPublished);
}

export function readSubmissionRecordsBySprintId(): Record<
  string,
  SubmissionMetrics
> {
  const records = readAllSprintSubmissions();
  const grouped: Record<string, SubmissionMetrics> = {};

  for (const record of records) {
    const sprintKey = (record.sprintId || '').trim();
    if (!sprintKey) continue;

    const bucket = grouped[sprintKey] ?? {
      submissionsCount: 0,
      verifiedCount: 0,
      publishedCount: 0,
      records: [],
    };

    bucket.submissionsCount += 1;
    if (isSubmissionReportPublished(record)) {
      bucket.publishedCount += 1;
      const score = record.publishedReport?.overallScore ?? 0;
      if (score >= 70) {
        bucket.verifiedCount += 1;
      }
    }
    bucket.records.push(record);
    grouped[sprintKey] = bucket;
  }

  return grouped;
}

export function readLatestSprintSubmission(): SprintSubmissionRecord | null {
  if (typeof window !== 'undefined') {
    try {
      const latestId =
        sessionStorage.getItem(LATEST_REPORT_ID_KEY) ||
        localStorage.getItem(LATEST_REPORT_ID_KEY);
      if (latestId) {
        const matched = getSprintSubmissionById(latestId);
        if (matched) return matched;
      }
    } catch {
      // ignore storage errors
    }
  }

  const all = readAllSprintSubmissions();
  return all[0] ?? null;
}