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

function adminHeaders(accessToken?: string): HeadersInit | undefined {
  const token = accessToken || getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

function withQuery(path: string, params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) search.set(key, value);
  });
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

export function fetchAdminOverview(accessToken?: string) {
  return apiRequest<AdminQueueSummary>(`${ADMIN_BASE}/overview`, {
    method: 'GET',
    headers: adminHeaders(accessToken),
  });
}

// Candidate workspace + dossier -> Admin scoring
export function fetchAdminSubmissions(status?: string, accessToken?: string) {
  return apiRequest<{ items: AdminSubmissionRecord[] }>(
    withQuery(`${ADMIN_BASE}/submissions`, { status }),
    { method: 'GET', headers: adminHeaders(accessToken) },
  );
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
export function fetchAdminCandidates(focusId?: string, accessToken?: string) {
  return apiRequest<{ items: AuthUser[] }>(
    withQuery(`${ADMIN_BASE}/candidates`, { focus: focusId }),
    { method: 'GET', headers: adminHeaders(accessToken) },
  );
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

// Employer posted jobs & post job/sprint -> Admin moderation
export function fetchAdminJobs(status?: string, accessToken?: string) {
  return apiRequest<{ items: AdminJobRecord[] }>(
    withQuery(`${ADMIN_BASE}/jobs`, { status }),
    { method: 'GET', headers: adminHeaders(accessToken) },
  );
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
export function fetchAdminShortlists(status?: string, accessToken?: string) {
  return apiRequest<{ items: AdminShortlistRecord[] }>(
    withQuery(`${ADMIN_BASE}/shortlists`, { status }),
    { method: 'GET', headers: adminHeaders(accessToken) },
  );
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
export function fetchAdminCompanies(focusId?: string, accessToken?: string) {
  return apiRequest<{ items: AdminCompanyRecord[] }>(
    withQuery(`${ADMIN_BASE}/employers`, { focus: focusId }),
    { method: 'GET', headers: adminHeaders(accessToken) },
  );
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