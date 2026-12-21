const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export type TaskVersionStatus = 'draft' | 'published' | 'archived';

export type AssignmentStatus =
  | 'assigned'
  | 'in_progress'
  | 'finalized'
  | 'moderated';

export type ConsolidatedResultStatus =
  | 'pending_review'
  | 'needs_moderation'
  | 'published'
  | 'verified'
  | 'released';

export interface RubricCriterionDto {
  id?: string;
  name: string;
  weight: number;
  maxScore?: number;
  description?: string;
}

export interface TaskRubricDto {
  rubricId?: string;
  taskId?: string;
  versionId?: string;
  name?: string;
  version?: string;
  passMark?: number;
  criteria: RubricCriterionDto[];
  updatedAt?: string;
}

export type TaskRubricInput = Omit<TaskRubricDto, 'taskId' | 'versionId'>;

export interface TaskVersionDto {
  versionId: string;
  versionNumber?: number;
  status: TaskVersionStatus;
  title?: string;
  summary?: string;
  brief?: string;
  roleTitle?: string;
  trackLabel?: string;
  rubric?: TaskRubricDto;
  createdAt?: string;
  publishedAt?: string | null;
}

export interface TaskDto {
  taskId: string;
  title: string;
  roleTitle?: string;
  trackLabel?: string;
  status?: TaskVersionStatus;
  activeVersionId?: string | null;
  versions?: TaskVersionDto[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AssignmentDto {
  assignmentId: string;
  submissionId: string;
  assessorId?: string;
  status: AssignmentStatus;
  startedAt?: string | null;
  finalizedAt?: string | null;
  weightedScore?: number | null;
  createdAt?: string;
}

export interface AssignmentDetailDto extends AssignmentDto {
  submission?: Record<string, unknown>;
  rubric?: TaskRubricDto;
  files?: Array<{
    fileId: string;
    name: string;
    size?: number;
    contentType?: string;
  }>;
}

export interface CriterionScoreInput {
  criterionId: string;
  score: number;
  maxScore?: number;
  note?: string;
}

export interface FinalizeAssignmentResultDto {
  assignmentId: string;
  submissionId: string;
  weightedScore: number;
  status: AssignmentStatus;
  finalizedAt: string;
}

export interface CriterionBreakdownDto {
  label: string;
  score: number;
  maxScore?: number;
  weight?: number | string;
  note?: string;
  barColor?: 'teal' | 'blue';
}

export interface ConsolidatedResultDto {
  submissionId: string;
  reportId?: string;
  status: ConsolidatedResultStatus;
  overallScore?: number;
  criteria?: CriterionBreakdownDto[];
  strengths?: string;
  improvements?: string;
  reviewerNote?: string;
  publishedAt?: string;
}

export interface IssuedReportDto {
  reportId: string;
  submissionId: string;
  publishedAt: string;
  status?: string;
}

export interface ReportShareDto {
  shareId: string;
  reportId: string;
  revokedAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface SignedUrlDto {
  url: string;
  expiresAt?: string;
}

export interface VerifyReportResponseDto {
  valid: boolean;
  reportId: string;
  submissionId?: string;
  issuedAt?: string;
  status?: string;
}

export interface AuditRecordDto {
  id: string;
  actorId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface MetricsSummaryDto {
  totalSubmissions?: number;
  completedAssessments?: number;
  publishedReports?: number;
  averageScore?: number;
  medianTurnaroundHours?: number;
  [key: string]: unknown;
}

function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem('vettedsprint_token') ||
    localStorage.getItem('vettedsprint_admin_token') ||
    null
  );
}

function enc(value: string): string {
  return encodeURIComponent(value);
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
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

export const tasksApi = {
  createTask: (payload: {
    title: string;
    roleTitle?: string;
    trackLabel?: string;
    summary?: string;
    brief?: string;
    rubric?: TaskRubricInput;
  }) =>
    apiRequest<TaskDto>('/api/v1/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listTasks: (params?: { status?: string; track?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.track) qs.set('track', params.track);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ items?: TaskDto[] } | TaskDto[]>(
      `/api/v1/tasks${suffix}`,
    );
  },

  getTask: (taskId: string) =>
    apiRequest<TaskDto>(`/api/v1/tasks/${enc(taskId)}`),

  createVersion: (
    taskId: string,
    payload: {
      title?: string;
      summary?: string;
      brief?: string;
      rubric?: TaskRubricInput;
    },
  ) =>
    apiRequest<TaskVersionDto>(`/api/v1/tasks/${enc(taskId)}/versions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateDraftVersion: (
    taskId: string,
    versionId: string,
    payload: {
      title?: string;
      summary?: string;
      brief?: string;
      rubric?: TaskRubricInput;
    },
  ) =>
    apiRequest<TaskVersionDto>(
      `/api/v1/tasks/${enc(taskId)}/versions/${enc(versionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  publishVersion: (
    taskId: string,
    versionId: string,
    payload?: {
      rubric?: TaskRubricInput;
      passMark?: number;
      notes?: string;
    },
  ) =>
    apiRequest<TaskVersionDto>(
      `/api/v1/tasks/${enc(taskId)}/versions/${enc(versionId)}/publish`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      },
    ),

  getRubric: (taskId: string, versionId: string) =>
    apiRequest<TaskRubricDto>(
      `/api/v1/tasks/${enc(taskId)}/versions/${enc(versionId)}/rubric`,
    ),

  upsertRubric: (
    taskId: string,
    versionId: string,
    payload: TaskRubricInput,
  ) =>
    apiRequest<TaskRubricDto>(
      `/api/v1/tasks/${enc(taskId)}/versions/${enc(versionId)}/rubric`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),
};

export const assignmentsApi = {
  create: (payload: { submissionId: string; assessorId?: string }) =>
    apiRequest<AssignmentDto>('/api/v1/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  list: (params?: {
    submissionId?: string;
    assessorId?: string;
    status?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.submissionId) qs.set('submissionId', params.submissionId);
    if (params?.assessorId) qs.set('assessorId', params.assessorId);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ items?: AssignmentDto[] } | AssignmentDto[]>(
      `/api/v1/assignments${suffix}`,
    );
  },

  get: (assignmentId: string) =>
    apiRequest<AssignmentDetailDto>(`/api/v1/assignments/${enc(assignmentId)}`),

  getFileDownloadUrl: (assignmentId: string, fileId: string) =>
    apiRequest<SignedUrlDto>(
      `/api/v1/assignments/${enc(assignmentId)}/files/${enc(fileId)}/download`,
    ),

  start: (assignmentId: string) =>
    apiRequest<AssignmentDto>(`/api/v1/assignments/${enc(assignmentId)}/start`, {
      method: 'POST',
    }),

  saveDraftScores: (
    assignmentId: string,
    payload: { scores: CriterionScoreInput[]; notes?: string },
  ) =>
    apiRequest<{ assignmentId: string; savedAt?: string }>(
      `/api/v1/assignments/${enc(assignmentId)}/scores`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  finalize: (assignmentId: string, payload?: { summary?: string }) =>
    apiRequest<FinalizeAssignmentResultDto>(
      `/api/v1/assignments/${enc(assignmentId)}/finalize`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      },
    ),
};

export const reportsApi = {
  getConsolidatedResult: (submissionId: string) =>
    apiRequest<ConsolidatedResultDto>(
      `/api/v1/results/${enc(submissionId)}`,
    ),

  moderateResult: (
    submissionId: string,
    payload: {
      resolvedScore: number;
      reason: string;
      criteria?: CriterionBreakdownDto[];
    },
  ) =>
    apiRequest<ConsolidatedResultDto>(
      `/api/v1/results/${enc(submissionId)}/moderate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  issueReport: (payload: {
    submissionId: string;
    badgeText?: string;
    strengths?: string;
    improvements?: string;
    reviewerNote?: string;
  }) =>
    apiRequest<IssuedReportDto>('/api/v1/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listReports: () =>
    apiRequest<{ items: ConsolidatedResultDto[] }>('/api/v1/reports'),

  getReport: (reportId: string) =>
    apiRequest<ConsolidatedResultDto>(`/api/v1/reports/${enc(reportId)}`),

  generatePdf: (reportId: string) =>
    apiRequest<{ status: string }>(`/api/v1/reports/${enc(reportId)}/pdf`, {
      method: 'POST',
    }),

  getDownloadUrl: (reportId: string) =>
    apiRequest<SignedUrlDto>(`/api/v1/reports/${enc(reportId)}/download`),

  createShare: (payload: { reportId: string; expiresInHours?: number }) =>
    apiRequest<ReportShareDto>('/api/v1/sharing', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listShares: (reportId?: string) =>
    apiRequest<{ items: ReportShareDto[] }>(
      reportId ? `/api/v1/sharing?reportId=${enc(reportId)}` : '/api/v1/sharing',
    ),

  revokeShare: (shareId: string) =>
    apiRequest<ReportShareDto>(`/api/v1/sharing/${enc(shareId)}/revoke`, {
      method: 'POST',
    }),

  getEmployerReport: (tokenOrShareId: string) =>
    apiRequest<ConsolidatedResultDto>(
      `/api/v1/employer/report?token=${enc(tokenOrShareId)}`,
    ),

  getEmployerDownloadUrl: (tokenOrShareId: string) =>
    apiRequest<SignedUrlDto>(
      `/api/v1/employer/download?token=${enc(tokenOrShareId)}`,
    ),

  verifyReport: (payload: {
    reportId?: string;
    reference?: string;
    shareId?: string;
  }) =>
    apiRequest<VerifyReportResponseDto>('/api/v1/verification/report', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAudit: (params?: {
    actorId?: string;
    action?: string;
    entityId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params?.actorId) qs.set('actorId', params.actorId);
    if (params?.action) qs.set('action', params.action);
    if (params?.entityId) qs.set('entityId', params.entityId);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.limit != null) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ items?: AuditRecordDto[] } | AuditRecordDto[]>(
      `/api/v1/audit${suffix}`,
    );
  },

  getMetricsSummary: () =>
    apiRequest<MetricsSummaryDto>('/api/v1/metrics/summary'),
};