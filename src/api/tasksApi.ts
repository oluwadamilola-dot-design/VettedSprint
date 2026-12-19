const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? ''
).replace(/\/+$/, '');

export type TaskVersionStatus = 'draft' | 'published' | 'archived' | string;

export interface TaskRubricCriterion {
  id?: string;
  title: string;
  weight: number | string;
  maxScore?: number;
  description?: string;
}

export interface TaskStarterResource {
  id?: string;
  fileName: string;
  tag?: string;
  url?: string;
}

export interface TaskVersionRecord {
  versionId: string;
  taskId?: string;
  versionNumber?: number;
  status: TaskVersionStatus;
  title?: string;
  description?: string;
  trackLabel?: string;
  durationMinutes?: number;
  instructions?: string[];
  starterResources?: TaskStarterResource[];
  rubric?: TaskRubricCriterion[];
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TaskRecord {
  taskId: string;
  slug?: string;
  title: string;
  trackLabel?: string;
  companyOrOrg?: string;
  activeVersionId?: string;
  latestDraftVersionId?: string;
  versions: TaskVersionRecord[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateTaskPayload {
  title: string;
  trackLabel?: string;
  companyOrOrg?: string;
  description?: string;
  durationMinutes?: number;
  instructions?: string[];
  starterResources?: TaskStarterResource[];
  rubric?: TaskRubricCriterion[];
}

export interface CreateTaskVersionPayload {
  title?: string;
  description?: string;
  trackLabel?: string;
  durationMinutes?: number;
  instructions?: string[];
  starterResources?: TaskStarterResource[];
  rubric?: TaskRubricCriterion[];
  cloneFromVersionId?: string;
}

export interface UpdateTaskVersionPayload {
  title?: string;
  description?: string;
  trackLabel?: string;
  durationMinutes?: number;
  instructions?: string[];
  starterResources?: TaskStarterResource[];
  rubric?: TaskRubricCriterion[];
}

export interface PublishTaskVersionPayload {
  rubric?: TaskRubricCriterion[];
  releaseNotes?: string;
}

export interface ListTasksParams {
  track?: string;
  status?: string;
  q?: string;
}

export interface RubricValidationResult {
  valid: boolean;
  errors: string[];
}

function getAuthToken(): string | null {
  try {
    // 1. Direct token keys (matches reportsApi.ts & auth storage)
    const direct =
      localStorage.getItem('vettedsprint_token') ??
      sessionStorage.getItem('vettedsprint_token');
    if (direct && direct.trim()) {
      return direct.trim().replace(/^Bearer\s+/i, '');
    }

    // 2. Fallback to JSON auth payload
    const raw =
      localStorage.getItem('vettedsprint_auth') ??
      sessionStorage.getItem('vettedsprint_auth');
    if (!raw) return null;

    const parsed = JSON.parse(raw) as {
      token?: string;
      accessToken?: string;
      data?: { token?: string; accessToken?: string };
    };
    const token =
      parsed.token ??
      parsed.accessToken ??
      parsed.data?.token ??
      parsed.data?.accessToken ??
      null;

    return token ? token.trim().replace(/^Bearer\s+/i, '') : null;
  } catch {
    return null;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStringId(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  return value ? String(value).trim() : '';
}

function unwrapTaskVersion(raw: unknown): TaskVersionRecord {
  if (!isPlainRecord(raw)) {
    return { versionId: '', status: 'draft' };
  }
  const candidate = isPlainRecord(raw.version)
    ? raw.version
    : isPlainRecord(raw.data)
      ? raw.data
      : raw;

  const rawId = candidate.versionId ?? candidate.id ?? candidate._id ?? '';
  const status =
    typeof candidate.status === 'string' ? candidate.status : 'draft';

  return {
    ...(candidate as unknown as Partial<TaskVersionRecord>),
    versionId: toStringId(rawId),
    status,
  };
}

function unwrapTask(raw: unknown): TaskRecord {
  if (!isPlainRecord(raw)) {
    return { taskId: '', title: '', versions: [] };
  }
  const candidate = isPlainRecord(raw.task)
    ? raw.task
    : isPlainRecord(raw.data)
      ? raw.data
      : raw;

  const rawId = candidate.taskId ?? candidate.id ?? candidate._id ?? '';
  const rawVersions =
    candidate.versions ?? candidate.taskVersions ?? candidate.items ?? [];
  const versions = Array.isArray(rawVersions)
    ? rawVersions.map(unwrapTaskVersion).filter((v) => Boolean(v.versionId))
    : [];

  const title =
    typeof candidate.title === 'string'
      ? candidate.title
      : versions[0]?.title ?? '';

  return {
    ...(candidate as unknown as Partial<TaskRecord>),
    taskId: toStringId(rawId),
    title,
    versions,
  };
}

function unwrapTaskList(raw: unknown): TaskRecord[] {
  if (Array.isArray(raw)) {
    return raw.map(unwrapTask).filter((t) => Boolean(t.taskId));
  }
  if (isPlainRecord(raw)) {
    const list = raw.tasks ?? raw.items ?? raw.results ?? raw.data ?? [];
    if (Array.isArray(list)) {
      return list.map(unwrapTask).filter((t) => Boolean(t.taskId));
    }
  }
  return [];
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
      `Tasks API ${res.status} (${path}): ${detail || res.statusText}`,
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export function validateRubricForPublish(
  rubric?: TaskRubricCriterion[],
): RubricValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(rubric) || rubric.length === 0) {
    errors.push(
      'At least one rubric criterion is required before publishing.',
    );
    return { valid: false, errors };
  }

  let numericWeightSum = 0;
  let hasNumericWeights = false;

  rubric.forEach((criterion, index) => {
    if (!criterion.title?.trim()) {
      errors.push(`Criterion ${index + 1} is missing a title.`);
    }
    const parsedWeight = Number(criterion.weight);
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      errors.push(`Criterion ${index + 1} must have a positive weight.`);
    } else {
      hasNumericWeights = true;
      numericWeightSum += parsedWeight;
    }
  });

  if (hasNumericWeights && Math.abs(numericWeightSum - 100) > 0.01) {
    errors.push(
      `Rubric weights must sum to 100% (currently ${numericWeightSum}%).`,
    );
  }

  return { valid: errors.length === 0, errors };
}

export const tasksApi = {
  // POST /api/v1/tasks
  create(payload: CreateTaskPayload): Promise<TaskRecord> {
    return requestJson<unknown>('/api/v1/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then(unwrapTask);
  },

  // GET /api/v1/tasks
  list(params?: ListTasksParams): Promise<TaskRecord[]> {
    const qs = new URLSearchParams();
    if (params?.track) qs.set('track', params.track);
    if (params?.status) qs.set('status', params.status);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<unknown>(`/api/v1/tasks${suffix}`).then(unwrapTaskList);
  },

  // GET /api/v1/tasks/{taskId}
  getById(taskId: string): Promise<TaskRecord> {
    return requestJson<unknown>(
      `/api/v1/tasks/${encodeURIComponent(taskId)}`,
    ).then(unwrapTask);
  },

  // POST /api/v1/tasks/{taskId}/versions
  createVersion(
    taskId: string,
    payload: CreateTaskVersionPayload = {},
  ): Promise<TaskVersionRecord> {
    return requestJson<unknown>(
      `/api/v1/tasks/${encodeURIComponent(taskId)}/versions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ).then(unwrapTaskVersion);
  },

  // PATCH /api/v1/tasks/{taskId}/versions/{versionId}
  updateDraftVersion(
    taskId: string,
    versionId: string,
    payload: UpdateTaskVersionPayload,
  ): Promise<TaskVersionRecord> {
    return requestJson<unknown>(
      `/api/v1/tasks/${encodeURIComponent(taskId)}/versions/${encodeURIComponent(versionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ).then(unwrapTaskVersion);
  },

  // POST /api/v1/tasks/{taskId}/versions/{versionId}/publish
  publishVersion(
    taskId: string,
    versionId: string,
    payload?: PublishTaskVersionPayload,
    options?: { skipClientRubricCheck?: boolean },
  ): Promise<TaskVersionRecord> {
    if (!options?.skipClientRubricCheck && payload?.rubric) {
      const check = validateRubricForPublish(payload.rubric);
      if (!check.valid) {
        return Promise.reject(
          new Error(`Cannot publish task version: ${check.errors.join(' ')}`),
        );
      }
    }

    return requestJson<unknown>(
      `/api/v1/tasks/${encodeURIComponent(taskId)}/versions/${encodeURIComponent(versionId)}/publish`,
      {
        method: 'POST',
        body: payload ? JSON.stringify(payload) : undefined,
      },
    ).then(unwrapTaskVersion);
  },
};

export default tasksApi;