const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? ''
).replace(/\/+$/, '');

export interface SubmissionFileEvidence {
  id: string;
  fileName: string;
  contentType?: string;
  sizeBytes?: number;
  uploadedAt?: string;
}

export interface SubmissionLinkEvidence {
  id: string;
  url: string;
  label?: string;
}

export interface SubmissionRecord {
  submissionId: string;
  sprintId?: string;
  roleTitle?: string;
  status?: 'draft' | 'submitted' | 'locked' | 'verified' | string;
  responseText?: string;
  approachExplanation?: string;
  elapsedSeconds?: number;
  files?: unknown[];
  evidenceFiles?: SubmissionFileEvidence[];
  evidenceLinks?: SubmissionLinkEvidence[];
  uxCanvas?: unknown;
  submittedAt?: string;
  updatedAt?: string;
}

export interface CreateDraftSubmissionPayload {
  sprintId: string;
  roleTitle?: string;
  trackLabel?: string;
  responseText?: string;
  approachExplanation?: string;
  elapsedSeconds?: number;
  files?: unknown[];
  uxCanvas?: unknown;
}

export interface UpdateDraftSubmissionPayload {
  responseText?: string;
  approachExplanation?: string;
  elapsedSeconds?: number;
  completedDeliverables?: number;
  totalDeliverables?: number;
  files?: unknown[];
  uxCanvas?: unknown;
}

function getAuthToken(): string | null {
  try {
    const raw =
      localStorage.getItem('vettedsprint_auth') ??
      sessionStorage.getItem('vettedsprint_auth');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      token?: string;
      accessToken?: string;
      data?: { token?: string; accessToken?: string };
    };
    return (
      parsed.token ??
      parsed.accessToken ??
      parsed.data?.token ??
      parsed.data?.accessToken ??
      null
    );
  } catch {
    return null;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getAuthToken();

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (
    !(init.body instanceof FormData) &&
    init.body &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(
      `Submissions API ${res.status} (${path}): ${detail || res.statusText}`,
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unwrapSubmission(raw: unknown): SubmissionRecord {
  if (!isPlainRecord(raw)) {
    return { submissionId: '' };
  }

  const nestedCandidate = isPlainRecord(raw.submission)
    ? raw.submission
    : isPlainRecord(raw.data)
      ? raw.data
      : raw;

  const rawId =
    nestedCandidate.submissionId ?? nestedCandidate.id ?? nestedCandidate._id;
  const submissionId = typeof rawId === 'string' ? rawId : rawId ? String(rawId) : '';

  return {
    ...(nestedCandidate as unknown as Partial<SubmissionRecord>),
    submissionId,
  };
}

function unwrapSubmissionList(raw: unknown): SubmissionRecord[] {
  if (Array.isArray(raw)) {
    return raw.map(unwrapSubmission).filter((s) => Boolean(s.submissionId));
  }
  if (isPlainRecord(raw)) {
    const list =
      raw.submissions ?? raw.items ?? raw.queue ?? raw.data ?? [];
    if (Array.isArray(list)) {
      return list.map(unwrapSubmission).filter((s) => Boolean(s.submissionId));
    }
  }
  return [];
}

export const submissionsApi = {
  // POST /api/v1/submissions
  createDraft(payload: CreateDraftSubmissionPayload): Promise<SubmissionRecord> {
    return requestJson<unknown>('/api/v1/submissions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then(unwrapSubmission);
  },

  // GET /api/v1/submissions
  listOwn(): Promise<SubmissionRecord[]> {
    return requestJson<unknown>('/api/v1/submissions').then(
      unwrapSubmissionList,
    );
  },

  // GET /api/v1/submissions/{submissionId}
  getById(submissionId: string): Promise<SubmissionRecord> {
    return requestJson<unknown>(
      `/api/v1/submissions/${encodeURIComponent(submissionId)}`,
    ).then(unwrapSubmission);
  },

  // PATCH /api/v1/submissions/{submissionId}
  updateDraft(
    submissionId: string,
    payload: UpdateDraftSubmissionPayload,
  ): Promise<SubmissionRecord> {
    return requestJson<unknown>(
      `/api/v1/submissions/${encodeURIComponent(submissionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ).then(unwrapSubmission);
  },

  // POST /api/v1/submissions/{submissionId}/files
  uploadEvidenceFile(
    submissionId: string,
    file: File,
    fieldName = 'file',
  ): Promise<SubmissionFileEvidence> {
    const formData = new FormData();
    formData.append(fieldName, file);
    return requestJson<SubmissionFileEvidence>(
      `/api/v1/submissions/${encodeURIComponent(submissionId)}/files`,
      {
        method: 'POST',
        body: formData,
      },
    );
  },

  // GET /api/v1/submissions/{submissionId}/files/{fileId}/download
  async getFileDownloadUrl(
    submissionId: string,
    fileId: string,
  ): Promise<{ url: string; expiresInSeconds: number }> {
    const data = await requestJson<{
      url?: string;
      downloadUrl?: string;
      signedUrl?: string;
      expiresInSeconds?: number;
    }>(
      `/api/v1/submissions/${encodeURIComponent(submissionId)}/files/${encodeURIComponent(fileId)}/download`,
    );
    return {
      url: data.url ?? data.downloadUrl ?? data.signedUrl ?? '',
      expiresInSeconds: data.expiresInSeconds ?? 300,
    };
  },

  // DELETE /api/v1/submissions/{submissionId}/files/{fileId}
  deleteEvidenceFile(submissionId: string, fileId: string): Promise<void> {
    return requestJson<void>(
      `/api/v1/submissions/${encodeURIComponent(submissionId)}/files/${encodeURIComponent(fileId)}`,
      { method: 'DELETE' },
    );
  },

  // POST /api/v1/submissions/{submissionId}/links
  addEvidenceLink(
    submissionId: string,
    payload: { url: string; label?: string },
  ): Promise<SubmissionLinkEvidence> {
    return requestJson<SubmissionLinkEvidence>(
      `/api/v1/submissions/${encodeURIComponent(submissionId)}/links`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  // DELETE /api/v1/submissions/{submissionId}/links/{linkId}
  deleteEvidenceLink(submissionId: string, linkId: string): Promise<void> {
    return requestJson<void>(
      `/api/v1/submissions/${encodeURIComponent(submissionId)}/links/${encodeURIComponent(linkId)}`,
      { method: 'DELETE' },
    );
  },

  // POST /api/v1/submissions/{submissionId}/finalize
  finalize(submissionId: string): Promise<SubmissionRecord> {
    return requestJson<unknown>(
      `/api/v1/submissions/${encodeURIComponent(submissionId)}/finalize`,
      { method: 'POST' },
    ).then(unwrapSubmission);
  },

  // GET /api/v1/submissions/queue
  listAdminQueue(params?: {
    status?: string;
    track?: string;
  }): Promise<SubmissionRecord[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.track) qs.set('track', params.track);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<unknown>(`/api/v1/submissions/queue${suffix}`).then(
      unwrapSubmissionList,
    );
  },
};