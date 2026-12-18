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

function employerHeaders(accessToken?: string): HeadersInit | undefined {
  const token = accessToken || getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

export function fetchEmployerSprintReports(jobId?: string, accessToken?: string) {
  const qs = jobId ? `?job_id=${encodeURIComponent(jobId)}` : '';
  return apiRequest<{ items: EmployerCandidateReport[] }>(
    `${EMPLOYER_BASE}/sprint-reports${qs}`,
    { method: 'GET', headers: employerHeaders(accessToken) },
  );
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