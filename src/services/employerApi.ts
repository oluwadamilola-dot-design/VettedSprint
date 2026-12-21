import { apiRequest } from '../config/api';
import { getAccessToken } from './authApi';

const EMPLOYER_BASE = '/api/v1/employer';

export interface EmployerCandidateReport {
  submission_id: string;
  candidate_id: string;
  candidate_name: string;
  job_id: string;
  job_title: string;
  sprint_id: string;
  clearance_status: 'pending' | 'cleared' | 'hold';
  weighted_score_100?: number;
  summary_feedback?: string;
  released_at?: string;
}

export interface EmployerWorkspaceSnapshot {
  submission_id: string;
  candidate_id: string;
  sprint_id: string;
  read_only: true;
  artifacts: Array<{
    id: string;
    label: string;
    kind: 'link' | 'file' | 'code' | 'notes';
    url?: string;
    content?: string;
    updated_at?: string;
  }>;
  criteria_breakdown: Array<{
    criterion_id: string;
    criterion_name: string;
    weight: number;
    score?: number;
    feedback?: string;
  }>;
}

type EmployerReportsResponse =
  | EmployerCandidateReport[]
  | {
      items?: EmployerCandidateReport[];
      reports?: EmployerCandidateReport[];
      data?: EmployerCandidateReport[];
    };

function employerHeaders(accessToken?: string): HeadersInit | undefined {
  const token = accessToken?.trim() || getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

function extractStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const record = err as {
    status?: number;
    statusCode?: number;
    response?: { status?: number };
  };
  return record.status ?? record.statusCode ?? record.response?.status;
}

export async function fetchEmployerSprintReports(
  jobId?: string,
  accessToken?: string,
): Promise<{ items: EmployerCandidateReport[] }> {
  const qs = jobId ? `?job_id=${encodeURIComponent(jobId)}` : '';

  try {
    const payload = await apiRequest<EmployerReportsResponse>(
      `${EMPLOYER_BASE}/sprint-reports${qs}`,
      { method: 'GET', headers: employerHeaders(accessToken) },
    );

    if (Array.isArray(payload)) return { items: payload };
    if (Array.isArray(payload?.items)) return { items: payload.items };
    if (Array.isArray(payload?.reports)) return { items: payload.reports };
    if (Array.isArray(payload?.data)) return { items: payload.data };
    return { items: [] };
  } catch (err) {
    const status = extractStatusCode(err);
    if (status === 404 || status === 401 || status === 403) {
      return { items: [] };
    }
    throw err;
  }
}

export function fetchEmployerCandidateWorkspace(
  submissionId: string,
  accessToken?: string,
) {
  return apiRequest<EmployerWorkspaceSnapshot>(
    `${EMPLOYER_BASE}/submissions/${encodeURIComponent(submissionId)}/workspace`,
    { method: 'GET', headers: employerHeaders(accessToken) },
  );
}