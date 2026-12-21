export interface EmployerProfileRecord {
  id: string;
  companyName: string;
  contactName: string;
  email: string;
  verificationStatus: 'pending' | 'verified' | 'flagged';
  updatedAt: string;
}

export interface EmployerJobRecord {
  id: string;
  employerId: string;
  title: string;
  roleTrack: string;
  status: 'draft' | 'published' | 'paused';
  submissionCount: number;
  createdAt: string;
}

export interface ShortlistedCandidateRecord {
  id: string;
  submissionId: string;
  candidateName: string;
  employerId: string;
  jobId: string;
  stage: 'shortlisted' | 'reviewing' | 'interview';
  updatedAt: string;
}

export interface EmployerReleasedResultRecord {
  submissionId: string;
  candidateId: string;
  candidateName: string;
  openingTitle: string;
  score100: number;
  decision: 'Passed' | 'Hold' | 'Not selected';
  reportSummary: string;
  releasedAt: string;
  feedback?: string;
}

export interface EmployerAdminSnapshot {
  profiles: EmployerProfileRecord[];
  jobs: EmployerJobRecord[];
  shortlisted: ShortlistedCandidateRecord[];
  releasedResults: EmployerReleasedResultRecord[];
}

const STORAGE_KEY = 'vettedsprint_employer_admin_sync_v1';
const CHANNEL_NAME = 'vettedsprint_employer_admin_channel';

const EMPTY_SNAPSHOT: EmployerAdminSnapshot = {
  profiles: [],
  jobs: [],
  shortlisted: [],
  releasedResults: [],
};

export function readEmployerAdminSnapshot(): EmployerAdminSnapshot {
  if (typeof window === 'undefined') return EMPTY_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<EmployerAdminSnapshot>;
    return {
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      shortlisted: Array.isArray(parsed.shortlisted) ? parsed.shortlisted : [],
      releasedResults: Array.isArray(parsed.releasedResults)
        ? parsed.releasedResults
        : [],
    };
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

export function writeEmployerAdminSnapshot(snapshot: EmployerAdminSnapshot): void {
  if (typeof window === 'undefined') return;
  const normalized: EmployerAdminSnapshot = {
    profiles: Array.isArray(snapshot.profiles) ? snapshot.profiles : [],
    jobs: Array.isArray(snapshot.jobs) ? snapshot.jobs : [],
    shortlisted: Array.isArray(snapshot.shortlisted) ? snapshot.shortlisted : [],
    releasedResults: Array.isArray(snapshot.releasedResults)
      ? snapshot.releasedResults
      : [],
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage(normalized);
    channel.close();
  }
}

export function subscribeEmployerAdminSnapshot(
  onUpdate: (snapshot: EmployerAdminSnapshot) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      onUpdate(readEmployerAdminSnapshot());
    }
  };

  window.addEventListener('storage', handleStorage);

  let channel: BroadcastChannel | null = null;
  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<EmployerAdminSnapshot>) => {
      if (event.data) onUpdate(readEmployerAdminSnapshot());
    };
  }

  return () => {
    window.removeEventListener('storage', handleStorage);
    channel?.close();
  };
}

function upsertById<T extends { id: string }>(items: T[], nextItem: T): T[] {
  const index = items.findIndex((item) => item.id === nextItem.id);
  if (index === -1) return [nextItem, ...items];
  const copy = [...items];
  copy[index] = nextItem;
  return copy;
}

export function publishEmployerProfileToAdmin(profile: EmployerProfileRecord): EmployerAdminSnapshot {
  const current = readEmployerAdminSnapshot();
  const next: EmployerAdminSnapshot = {
    ...current,
    profiles: upsertById(current.profiles, profile),
  };
  writeEmployerAdminSnapshot(next);
  return next;
}

export function publishEmployerJobToAdmin(job: EmployerJobRecord): EmployerAdminSnapshot {
  const current = readEmployerAdminSnapshot();
  const next: EmployerAdminSnapshot = {
    ...current,
    jobs: upsertById(current.jobs, job),
  };
  writeEmployerAdminSnapshot(next);
  return next;
}

export function publishShortlistedCandidateToAdmin(
  candidate: ShortlistedCandidateRecord
): EmployerAdminSnapshot {
  const current = readEmployerAdminSnapshot();
  const next: EmployerAdminSnapshot = {
    ...current,
    shortlisted: upsertById(current.shortlisted, candidate),
  };
  writeEmployerAdminSnapshot(next);
  return next;
}

export function syncReleasedResultToEmployerSnapshot(
  result: EmployerReleasedResultRecord
): EmployerAdminSnapshot {
  const current = readEmployerAdminSnapshot();
  const next: EmployerAdminSnapshot = {
    ...current,
    releasedResults: [
      result,
      ...current.releasedResults.filter(
        (item) => item.submissionId !== result.submissionId
      ),
    ],
  };
  writeEmployerAdminSnapshot(next);
  return next;
}