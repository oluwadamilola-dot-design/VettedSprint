export type ShortlistStage = 'shortlisted' | 'reviewing' | 'interview';
export type ShortlistActorRole = 'employer' | 'admin' | 'candidate';

export interface ShortlistSyncRecord {
  id: string;
  candidateId?: string;
  candidateName?: string;
  candidateEmail?: string;
  jobId?: string;
  sprintId?: string;
  reportId?: string;
  submissionId?: string;
  roleTitle?: string;
  stage: ShortlistStage;
  shortlistedBy: 'employer';
  employerId?: string;
  employerName?: string;
  updatedAt: string;
  notes?: string;
}

export interface ShortlistFilter {
  id?: string;
  jobId?: string;
  sprintId?: string;
  submissionId?: string;
  candidateId?: string;
  candidateEmail?: string;
}

export const SHORTLIST_STORAGE_KEY = 'vettedsprint_shortlists';
export const SHORTLIST_SYNC_EVENT = 'vettedsprint:shortlists-updated';

const LEGACY_SHORTLIST_KEYS = [
  'vettedsprint_shortlists',
  'vettedsprint_shortlisted_candidates',
  'vettedsprint_admin_shortlists',
  'shortlisted_candidates',
] as const;

function norm(value?: string | null): string {
  return (value ?? '').trim().toLowerCase();
}

function normalizeStage(value: unknown): ShortlistStage {
  const s = norm(typeof value === 'string' ? value : '');
  if (s.includes('interview')) return 'interview';
  if (s.includes('review')) return 'reviewing';
  return 'shortlisted';
}

function getJobKey(rec: { jobId?: string; sprintId?: string }): string {
  return norm(rec.jobId || rec.sprintId);
}

function parseRecordsFromRaw(raw: string | null): ShortlistSyncRecord[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object'
        ? Object.values(parsed as Record<string, unknown>)
        : [];

    const records: ShortlistSyncRecord[] = [];
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;

      // Enforce employer-only origin; ignore any legacy/invalid admin-created records
      const actor = norm(
        typeof obj.shortlistedBy === 'string'
          ? obj.shortlistedBy
          : typeof obj.actorRole === 'string'
            ? obj.actorRole
            : 'employer',
      );
      if (actor === 'admin') continue;

      const id =
        (typeof obj.id === 'string' && obj.id.trim()) ||
        (typeof obj.shortlistId === 'string' && obj.shortlistId.trim()) ||
        (typeof obj.submissionId === 'string' && obj.submissionId.trim()) ||
        (typeof obj.candidateId === 'string' && obj.candidateId.trim()) ||
        '';
      if (!id) continue;

      records.push({
        id,
        candidateId:
          typeof obj.candidateId === 'string'
            ? obj.candidateId.trim()
            : undefined,
        candidateName:
          typeof obj.candidateName === 'string'
            ? obj.candidateName.trim()
            : typeof obj.name === 'string'
              ? obj.name.trim()
              : undefined,
        candidateEmail:
          typeof obj.candidateEmail === 'string'
            ? obj.candidateEmail.trim()
            : typeof obj.email === 'string'
              ? obj.email.trim()
              : undefined,
        jobId: typeof obj.jobId === 'string' ? obj.jobId.trim() : undefined,
        sprintId:
          typeof obj.sprintId === 'string' ? obj.sprintId.trim() : undefined,
        reportId:
          typeof obj.reportId === 'string' ? obj.reportId.trim() : undefined,
        submissionId:
          typeof obj.submissionId === 'string'
            ? obj.submissionId.trim()
            : undefined,
        roleTitle:
          typeof obj.roleTitle === 'string'
            ? obj.roleTitle.trim()
            : typeof obj.jobTitle === 'string'
              ? obj.jobTitle.trim()
              : undefined,
        stage: normalizeStage(obj.stage ?? obj.status),
        shortlistedBy: 'employer',
        employerId:
          typeof obj.employerId === 'string' ? obj.employerId.trim() : undefined,
        employerName:
          typeof obj.employerName === 'string'
            ? obj.employerName.trim()
            : undefined,
        updatedAt:
          typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
            ? obj.updatedAt.trim()
            : new Date().toISOString(),
        notes: typeof obj.notes === 'string' ? obj.notes : undefined,
      });
    }
    return records;
  } catch {
    return [];
  }
}

function recordDedupeKey(rec: ShortlistSyncRecord): string {
  const submission = norm(rec.submissionId);
  if (submission) return `sub:${submission}`;

  const job = getJobKey(rec);
  const candId = norm(rec.candidateId);
  const candEmail = norm(rec.candidateEmail);
  if (job && (candId || candEmail)) {
    return `role:${job}::cand:${candId || candEmail}`;
  }

  return `id:${norm(rec.id)}`;
}

function isSameShortlistEntity(
  a: ShortlistSyncRecord,
  b: ShortlistFilter,
): boolean {
  const aSub = norm(a.submissionId);
  const bSub = norm(b.submissionId);
  if (aSub && bSub) return aSub === bSub;

  const aJob = getJobKey(a);
  const bJob = getJobKey(b);
  const aCandId = norm(a.candidateId);
  const bCandId = norm(b.candidateId);
  const aCandEmail = norm(a.candidateEmail);
  const bCandEmail = norm(b.candidateEmail);

  const sameCandidate =
    (aCandId && bCandId && aCandId === bCandId) ||
    (aCandEmail && bCandEmail && aCandEmail === bCandEmail);

  if (sameCandidate && aJob && bJob) {
    return aJob === bJob;
  }

  const aId = norm(a.id);
  const bId = norm(b.id);
  return Boolean(aId && bId && aId === bId);
}

function matchesFilter(
  rec: ShortlistSyncRecord,
  filters?: ShortlistFilter,
): boolean {
  if (!filters) return true;

  const idFilter = norm(filters.id);
  if (idFilter && norm(rec.id) !== idFilter) return false;

  const subFilter = norm(filters.submissionId);
  const subMatches = Boolean(subFilter && norm(rec.submissionId) === subFilter);

  const jobFilter = getJobKey(filters);
  const recJob = getJobKey(rec);
  if (
    jobFilter &&
    recJob &&
    recJob !== 'unassigned-job' &&
    recJob !== jobFilter
  ) {
    return false;
  }

  const candId = norm(filters.candidateId);
  const candEmail = norm(filters.candidateEmail);
  if (candId || candEmail) {
    const matchesId = Boolean(candId && norm(rec.candidateId) === candId);
    const matchesEmail = Boolean(
      candEmail && norm(rec.candidateEmail) === candEmail,
    );
    if (!matchesId && !matchesEmail && !subMatches) return false;
  } else if (subFilter && !subMatches) {
    return false;
  }

  return true;
}

export function readAllShortlists(): ShortlistSyncRecord[] {
  if (typeof window === 'undefined') return [];
  const merged = new Map<string, ShortlistSyncRecord>();

  for (const key of LEGACY_SHORTLIST_KEYS) {
    try {
      const items = parseRecordsFromRaw(localStorage.getItem(key));
      for (const item of items) {
        const dedupeKey = recordDedupeKey(item);
        const prev = merged.get(dedupeKey);
        if (!prev || prev.updatedAt <= item.updatedAt) {
          merged.set(dedupeKey, item);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  const canonical = Array.from(merged.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );

  // Keep canonical key aligned so stale legacy entries do not resurrect
  try {
    localStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(canonical));
  } catch {
    // ignore storage errors
  }

  return canonical;
}

export function writeAllShortlists(records: ShortlistSyncRecord[]): void {
  if (typeof window === 'undefined') return;
  const employerOnly = records.filter((r) => r.shortlistedBy === 'employer');

  const deduped = new Map<string, ShortlistSyncRecord>();
  for (const rec of employerOnly) {
    const key = recordDedupeKey(rec);
    const prev = deduped.get(key);
    if (!prev || prev.updatedAt <= rec.updatedAt) {
      deduped.set(key, rec);
    }
  }

  const normalized = Array.from(deduped.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );

  try {
    localStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(normalized));
    for (const key of LEGACY_SHORTLIST_KEYS) {
      if (key !== SHORTLIST_STORAGE_KEY) {
        localStorage.removeItem(key);
      }
    }
    window.dispatchEvent(
      new CustomEvent(SHORTLIST_SYNC_EVENT, { detail: normalized }),
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Employer-only shortlist write. Admins cannot shortlist candidates.
 */
export function upsertEmployerShortlistRecord(
  actorRole: ShortlistActorRole,
  input: Omit<ShortlistSyncRecord, 'shortlistedBy' | 'updatedAt'> & {
    updatedAt?: string;
  },
): ShortlistSyncRecord[] {
  if (actorRole !== 'employer') {
    return readAllShortlists();
  }

  const existing = readAllShortlists();
  const nextRecord: ShortlistSyncRecord = {
    ...input,
    shortlistedBy: 'employer',
    stage: normalizeStage(input.stage),
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  };

  const filtered = existing.filter(
    (rec) => !isSameShortlistEntity(rec, nextRecord),
  );

  const next = [nextRecord, ...filtered];
  writeAllShortlists(next);
  return next;
}

/**
 * @deprecated Prefer `upsertEmployerShortlistRecord`. Kept for compatibility.
 */
export function upsertShortlistRecord(
  actorRole: ShortlistActorRole,
  input: Omit<ShortlistSyncRecord, 'shortlistedBy' | 'updatedAt'> & {
    updatedAt?: string;
  },
): ShortlistSyncRecord[] {
  return upsertEmployerShortlistRecord(actorRole, input);
}

/**
 * Employer-only shortlist removal. Supports a targeted filter object or a single
 * id/submissionId string so unshortlisting one role never removes another.
 */
export function removeShortlistRecord(
  actorRole: ShortlistActorRole,
  target: string | ShortlistFilter,
): ShortlistSyncRecord[] {
  if (actorRole !== 'employer') {
    return readAllShortlists();
  }

  const filter: ShortlistFilter =
    typeof target === 'string'
      ? { id: target, submissionId: target }
      : target;

  const next = readAllShortlists().filter(
    (rec) => !isSameShortlistEntity(rec, filter),
  );
  writeAllShortlists(next);
  return next;
}

/**
 * Admin-side read: all employer-created shortlists (optionally filtered).
 */
export function readAdminEmployerShortlists(
  filters?: ShortlistFilter,
): ShortlistSyncRecord[] {
  return readAllShortlists().filter(
    (rec) => rec.shortlistedBy === 'employer' && matchesFilter(rec, filters),
  );
}

/**
 * @deprecated Prefer `readAdminEmployerShortlists`. Kept for compatibility.
 */
export function readAdminShortlists(
  filters?: ShortlistFilter,
): ShortlistSyncRecord[] {
  return readAdminEmployerShortlists(filters);
}

/**
 * Candidate-side read: only employer-created shortlists belonging to this candidate.
 */
export function readCandidateShortlists(identity: {
  candidateId?: string;
  candidateEmail?: string;
  submissionId?: string;
  jobId?: string;
  sprintId?: string;
}): ShortlistSyncRecord[] {
  const candId = norm(identity.candidateId);
  const candEmail = norm(identity.candidateEmail);
  const subId = norm(identity.submissionId);
  if (!candId && !candEmail && !subId) return [];

  return readAllShortlists().filter(
    (rec) =>
      rec.shortlistedBy === 'employer' &&
      matchesFilter(rec, {
        candidateId: identity.candidateId,
        candidateEmail: identity.candidateEmail,
        submissionId: identity.submissionId,
        jobId: identity.jobId,
        sprintId: identity.sprintId,
      }),
  );
}

export function isCandidateShortlistedForRole(
  identity: {
    candidateId?: string;
    candidateEmail?: string;
    submissionId?: string;
  },
  role: { jobId?: string; sprintId?: string; submissionId?: string },
): ShortlistSyncRecord | undefined {
  const candId = norm(identity.candidateId);
  const candEmail = norm(identity.candidateEmail);
  const subId = norm(role.submissionId || identity.submissionId);
  if (!candId && !candEmail && !subId) return undefined;

  return readAllShortlists().find(
    (rec) =>
      rec.shortlistedBy === 'employer' &&
      matchesFilter(rec, {
        candidateId: identity.candidateId,
        candidateEmail: identity.candidateEmail,
        jobId: role.jobId,
        sprintId: role.sprintId,
        submissionId: role.submissionId || identity.submissionId,
      }),
  );
}

export function subscribeShortlists(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const onCustom = () => callback();
  const onStorage = (event: StorageEvent) => {
    if (
      !event.key ||
      (LEGACY_SHORTLIST_KEYS as readonly string[]).includes(event.key)
    ) {
      callback();
    }
  };

  window.addEventListener(SHORTLIST_SYNC_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SHORTLIST_SYNC_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}