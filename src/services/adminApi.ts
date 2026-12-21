import { apiRequest } from '../config/api';
import { getAccessToken, type AuthUser } from './authApi';

const ADMIN_BASE = '/api/v1/admin';

export interface AdminQueueSummary {
  pending_submissions: number;
  pending_jobs: number;
  pending_sprints: number;
  pending_companies: number;
  shortlist_reviews: number;
}

export interface AdminSubmissionRecord {
  id: string;
  sprint_id: string;
  candidate_id: string;
  candidate_name: string;
  status: 'submitted' | 'in_review' | 'scored' | 'flagged';
  rubric_score?: number;
}

export interface AdminJobRecord {
  id: string;
  employer_id: string;
  company_name: string;
  title: string;
  sprint_attached: boolean;
  moderation_status: 'pending' | 'approved' | 'rejected';
}

export interface AdminShortlistRecord {
  id: string;
  employer_id: string;
  candidate_id: string;
  job_id: string;
  clearance_status: 'pending' | 'cleared' | 'hold';
}

export interface AdminCompanyRecord {
  id: string;
  company_name: string;
  domain?: string;
  verified: boolean;
}

interface TaskVersionLike {
  versionId?: string;
  status?: string;
  title?: string;
}

interface TaskRecordLike {
  taskId?: string;
  id?: string;
  title?: string;
  companyOrOrg?: string;
  company_name?: string;
  activeVersionId?: string | null;
  versions?: TaskVersionLike[];
}

type ListPayload<T> =
  | T[]
  | {
      items?: T[];
      tasks?: T[];
      jobs?: T[];
      data?: T[];
    };

function resolveAdminToken(accessToken?: string): string | null {
  if (accessToken?.trim()) return accessToken.trim();
  const fromAuth = getAccessToken() ?? null;
  if (typeof window === 'undefined') return fromAuth;
  return (
    localStorage.getItem('vettedsprint_admin_token') ||
    fromAuth ||
    localStorage.getItem('vettedsprint_token') ||
    null
  );
}

function adminHeaders(accessToken?: string): HeadersInit | undefined {
  const token = resolveAdminToken(accessToken);
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

function withQuery(
  path: string,
  params: Record<string, string | undefined>,
): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) search.set(key, value);
  });
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

function extractStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const record = err as {
    status?: number;
    statusCode?: number;
    response?: { status?: number };
    message?: string;
  };
  if (typeof record.status === 'number') return record.status;
  if (typeof record.statusCode === 'number') return record.statusCode;
  if (typeof record.response?.status === 'number') return record.response.status;
  const match = record.message?.match(/\b(401|403|404)\b/);
  return match ? Number(match[1]) : undefined;
}

function unwrapItems<T>(payload: ListPayload<T> | null | undefined): T[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.tasks)) return payload.tasks;
  if (Array.isArray(payload.jobs)) return payload.jobs;
  if (Array.isArray(payload.data)) return payload.data;
  return [];
}

function mapTaskToAdminJob(task: TaskRecordLike): AdminJobRecord {
  const taskId = String(task.taskId ?? task.id ?? '').trim();
  const versions = Array.isArray(task.versions) ? task.versions : [];
  const activeVersion =
    versions.find((v) => v.versionId && v.versionId === task.activeVersionId) ??
    versions.find((v) => v.status === 'published') ??
    versions[0];

  const isPublished = Boolean(
    task.activeVersionId || versions.some((v) => v.status === 'published'),
  );

  const companyName =
    task.companyOrOrg?.trim() ||
    task.company_name?.trim() ||
    'Employer Workspace';

  return {
    id: taskId,
    employer_id: companyName.toLowerCase().replace(/\s+/g, '-') || 'employer',
    company_name: companyName,
    title:
      activeVersion?.title?.trim() ||
      task.title?.trim() ||
      'Untitled Sprint Role',
    sprint_attached: versions.length > 0 || isPublished,
    moderation_status: isPublished ? 'approved' : 'pending',
  };
}

export function fetchAdminOverview(accessToken?: string) {
  return apiRequest<AdminQueueSummary>(`${ADMIN_BASE}/overview`, {
    method: 'GET',
    headers: adminHeaders(accessToken),
  });
}

// Candidate workspace + dossier -> Admin scoring
export async function fetchAdminSubmissions(
  status?: string,
  accessToken?: string,
): Promise<{ items: AdminSubmissionRecord[] }> {
  try {
    const payload = await apiRequest<ListPayload<AdminSubmissionRecord>>(
      withQuery(`${ADMIN_BASE}/submissions`, { status }),
      { method: 'GET', headers: adminHeaders(accessToken) },
    );
    return { items: unwrapItems(payload) };
  } catch (err) {
    const code = extractStatusCode(err);
    if (code === 404 || code === 401 || code === 403) {
      return { items: [] };
    }
    throw err;
  }
}

export function fetchAdminSubmissionDetail(
  submissionId: string,
  accessToken?: string,
) {
  return apiRequest<AdminSubmissionRecord>(
    `${ADMIN_BASE}/submissions/${encodeURIComponent(submissionId)}`,
    { method: 'GET', headers: adminHeaders(accessToken) },
  );
}

export function publishSubmissionScore(
  submissionId: string,
  payload: { score: number; notes?: string; status?: 'scored' | 'flagged' },
  accessToken?: string,
) {
  return apiRequest<AdminSubmissionRecord>(
    `${ADMIN_BASE}/submissions/${encodeURIComponent(submissionId)}/score`,
    {
      method: 'POST',
      headers: adminHeaders(accessToken),
      body: JSON.stringify(payload),
    },
  );
}

// Candidate profile -> Admin account & verification audit
export async function fetchAdminCandidates(
  focusId?: string,
  accessToken?: string,
): Promise<{ items: AuthUser[] }> {
  try {
    const payload = await apiRequest<ListPayload<AuthUser>>(
      withQuery(`${ADMIN_BASE}/candidates`, { focus: focusId }),
      { method: 'GET', headers: adminHeaders(accessToken) },
    );
    return { items: unwrapItems(payload) };
  } catch (err) {
    const code = extractStatusCode(err);
    if (code === 404 || code === 401 || code === 403) {
      return { items: [] };
    }
    throw err;
  }
}

export function updateCandidateVerification(
  candidateId: string,
  action: 'verify' | 'suspend' | 'reinstate',
  accessToken?: string,
) {
  return apiRequest<AuthUser>(
    `${ADMIN_BASE}/candidates/${encodeURIComponent(candidateId)}/moderation`,
    {
      method: 'POST',
      headers: adminHeaders(accessToken),
      body: JSON.stringify({ action }),
    },
  );
}

// Employer posted jobs & post job/sprint -> backed by /api/v1/tasks
export async function fetchAdminJobs(
  status?: string,
  accessToken?: string,
): Promise<{ items: AdminJobRecord[] }> {
  try {
    const payload = await apiRequest<ListPayload<TaskRecordLike>>(
      '/api/v1/tasks',
      {
        method: 'GET',
        headers: adminHeaders(accessToken),
      },
    );

    const mapped = unwrapItems(payload)
      .map(mapTaskToAdminJob)
      .filter((item) => Boolean(item.id));

    if (!status || status === 'all') {
      return { items: mapped };
    }

    const normalized = status.trim().toLowerCase();
    return {
      items: mapped.filter(
        (item) => item.moderation_status.toLowerCase() === normalized,
      ),
    };
  } catch (err) {
    const code = extractStatusCode(err);
    if (code === 404 || code === 401 || code === 403) {
      return { items: [] };
    }
    throw err;
  }
}

// Backward-compatible export expected by AdminDashboard.tsx
export const fetchAdminJobOpenings = fetchAdminJobs;

export function moderateEmployerJob(
  jobId: string,
  decision: 'approved' | 'rejected',
  accessToken?: string,
) {
  return apiRequest<AdminJobRecord>(
    `${ADMIN_BASE}/jobs/${encodeURIComponent(jobId)}/moderate`,
    {
      method: 'POST',
      headers: adminHeaders(accessToken),
      body: JSON.stringify({ decision }),
    },
  );
}

export function moderateSprintDraft(
  draftId: string,
  decision: 'approved' | 'changes_requested',
  accessToken?: string,
) {
  return apiRequest<{ id: string; status: string }>(
    `${ADMIN_BASE}/sprint-drafts/${encodeURIComponent(draftId)}/moderate`,
    {
      method: 'POST',
      headers: adminHeaders(accessToken),
      body: JSON.stringify({ decision }),
    },
  );
}

// Shortlisted candidates -> Admin clearance
export async function fetchAdminShortlists(
  status?: string,
  accessToken?: string,
): Promise<{ items: AdminShortlistRecord[] }> {
  try {
    const payload = await apiRequest<ListPayload<AdminShortlistRecord>>(
      withQuery(`${ADMIN_BASE}/shortlists`, { status }),
      { method: 'GET', headers: adminHeaders(accessToken) },
    );
    return { items: unwrapItems(payload) };
  } catch (err) {
    const code = extractStatusCode(err);
    if (code === 404 || code === 401 || code === 403) {
      return { items: [] };
    }
    throw err;
  }
}

export function updateShortlistClearance(
  shortlistId: string,
  clearance_status: 'cleared' | 'hold',
  accessToken?: string,
) {
  return apiRequest<AdminShortlistRecord>(
    `${ADMIN_BASE}/shortlists/${encodeURIComponent(shortlistId)}/clearance`,
    {
      method: 'POST',
      headers: adminHeaders(accessToken),
      body: JSON.stringify({ clearance_status }),
    },
  );
}

// Company profile -> Admin employer verification
export async function fetchAdminCompanies(
  focusId?: string,
  accessToken?: string,
): Promise<{ items: AdminCompanyRecord[] }> {
  try {
    const payload = await apiRequest<ListPayload<AdminCompanyRecord>>(
      withQuery(`${ADMIN_BASE}/employers`, { focus: focusId }),
      { method: 'GET', headers: adminHeaders(accessToken) },
    );
    return { items: unwrapItems(payload) };
  } catch (err) {
    const code = extractStatusCode(err);
    if (code === 404 || code === 401 || code === 403) {
      return { items: [] };
    }
    throw err;
  }
}

export function verifyEmployerCompany(
  companyId: string,
  verified: boolean,
  accessToken?: string,
) {
  return apiRequest<AdminCompanyRecord>(
    `${ADMIN_BASE}/employers/${encodeURIComponent(companyId)}/verify`,
    {
      method: 'POST',
      headers: adminHeaders(accessToken),
      body: JSON.stringify({ verified }),
    },
  );
}