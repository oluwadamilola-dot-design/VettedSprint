const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export interface ConsolidatedResultDto {
  submissionId: string;
  reportId?: string;
  status: 'pending_review' | 'needs_moderation' | 'published' | 'verified';
  overallScore?: number;
  criteria?: Array<{
    label: string;
    score: number;
    maxScore?: number;
    note?: string;
    barColor?: 'teal' | 'blue';
  }>;
  strengths?: string;
  improvements?: string;
  reviewerNote?: string;
  publishedAt?: string;
}

export interface ReportShareDto {
  shareId: string;
  reportId: string;
  revokedAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem('vettedsprint_token');
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

export const reportsApi = {
  getConsolidatedResult: (submissionId: string) =>
    apiRequest<ConsolidatedResultDto>(
      `/api/v1/results/${encodeURIComponent(submissionId)}`,
    ),

  moderateResult: (
    submissionId: string,
    payload: { resolvedScore: number; reason: string; criteria?: ConsolidatedResultDto['criteria'] },
  ) =>
    apiRequest<ConsolidatedResultDto>(
      `/api/v1/results/${encodeURIComponent(submissionId)}/moderate`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  issueReport: (payload: { submissionId: string; badgeText?: string; strengths?: string; improvements?: string }) =>
    apiRequest<{ reportId: string; submissionId: string; publishedAt: string }>(
      '/api/v1/reports',
      { method: 'POST', body: JSON.stringify(payload) },
    ),

  listReports: () =>
    apiRequest<{ items: ConsolidatedResultDto[] }>('/api/v1/reports'),

  getReport: (reportId: string) =>
    apiRequest<ConsolidatedResultDto>(
      `/api/v1/reports/${encodeURIComponent(reportId)}`,
    ),

  generatePdf: (reportId: string) =>
    apiRequest<{ status: string }>(`/api/v1/reports/${encodeURIComponent(reportId)}/pdf`, {
      method: 'POST',
    }),

  getDownloadUrl: (reportId: string) =>
    apiRequest<{ url: string; expiresAt?: string }>(
      `/api/v1/reports/${encodeURIComponent(reportId)}/download`,
    ),

  createShare: (payload: { reportId: string; expiresInHours?: number }) =>
    apiRequest<ReportShareDto>('/api/v1/sharing', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listShares: (reportId?: string) =>
    apiRequest<{ items: ReportShareDto[] }>(
      reportId ? `/api/v1/sharing?reportId=${encodeURIComponent(reportId)}` : '/api/v1/sharing',
    ),

  revokeShare: (shareId: string) =>
    apiRequest<ReportShareDto>(
      `/api/v1/sharing/${encodeURIComponent(shareId)}/revoke`,
      { method: 'POST' },
    ),

  getEmployerReport: (tokenOrShareId: string) =>
    apiRequest<ConsolidatedResultDto>(
      `/api/v1/employer/report?token=${encodeURIComponent(tokenOrShareId)}`,
    ),

  getEmployerDownloadUrl: (tokenOrShareId: string) =>
    apiRequest<{ url: string; expiresAt?: string }>(
      `/api/v1/employer/download?token=${encodeURIComponent(tokenOrShareId)}`,
    ),
};