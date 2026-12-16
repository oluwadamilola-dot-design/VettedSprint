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
  screens: Record<UxArtboardStateId, UxArtboardSnapshot>;
}

export interface SubmittedFileSnapshot {
  name: string;
  language: string;
  content: string;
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
}

const SUBMISSIONS_STORAGE_KEY = 'vettedsprint_submissions_by_id';
const LATEST_REPORT_ID_KEY = 'vettedsprint_latest_report_id';

function readSubmissionsMap(): Record<string, SprintSubmissionRecord> {
  if (typeof window === 'undefined') return {};

  try {
    const raw =
      localStorage.getItem(SUBMISSIONS_STORAGE_KEY) ||
      sessionStorage.getItem(SUBMISSIONS_STORAGE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    return parsed as Record<string, SprintSubmissionRecord>;
  } catch {
    return {};
  }
}

function writeSubmissionsMap(
  map: Record<string, SprintSubmissionRecord>,
): void {
  if (typeof window === 'undefined') return;

  const serialized = JSON.stringify(map);
  try {
    localStorage.setItem(SUBMISSIONS_STORAGE_KEY, serialized);
  } catch {
    // ignore localStorage errors
  }

  try {
    sessionStorage.setItem(SUBMISSIONS_STORAGE_KEY, serialized);
  } catch {
    // ignore sessionStorage errors
  }
}

export function saveSprintSubmission(
  record: SprintSubmissionRecord,
): SprintSubmissionRecord {
  const normalized: SprintSubmissionRecord = {
    ...record,
    submissionId: record.submissionId || `sub-${Date.now()}`,
    reportId: record.reportId || record.submissionId || `report-${Date.now()}`,
    submittedAt: record.submittedAt || new Date().toISOString(),
    files: Array.isArray(record.files) ? record.files : [],
  };

  const map = readSubmissionsMap();
  map[normalized.reportId] = normalized;
  map[normalized.submissionId] = normalized;
  writeSubmissionsMap(map);

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LATEST_REPORT_ID_KEY, normalized.reportId);
      sessionStorage.setItem(LATEST_REPORT_ID_KEY, normalized.reportId);
    } catch {
      // ignore storage errors
    }
  }

  return normalized;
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
  const uniqueByReportId = new Map<string, SprintSubmissionRecord>();

  for (const record of Object.values(map)) {
    if (!record || typeof record !== 'object') continue;
    const key = record.reportId || record.submissionId;
    if (!key) continue;
    uniqueByReportId.set(key, record);
  }

  return Array.from(uniqueByReportId.values()).sort((a, b) =>
    (b.submittedAt || '').localeCompare(a.submittedAt || ''),
  );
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