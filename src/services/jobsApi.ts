import { apiRequest } from '../config/api';
import { tasksApi, type TaskRecord } from '../api/tasksApi';

export interface JobPosting {
  id: string | number;
  title?: string;
  role?: string;
  company?: string;
}

const JOBS_API_ENABLED = import.meta.env.VITE_ENABLE_JOBS_API !== 'false';
const JOBS_ENDPOINT = import.meta.env.VITE_JOBS_ENDPOINT || '/api/v1/tasks';

let jobsRouteMissing = false;

function extractStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const record = err as {
    status?: number;
    statusCode?: number;
    response?: { status?: number };
  };
  return record.status ?? record.statusCode ?? record.response?.status;
}

function mapTaskToJobPosting(task: TaskRecord): JobPosting {
  const publishedVersion =
    task.versions?.find(
      (v) => v.versionId === task.activeVersionId && v.status === 'published',
    ) ??
    task.versions?.find((v) => v.status === 'published') ??
    task.versions?.[0];

  const title =
    publishedVersion?.title?.trim() || task.title?.trim() || 'Open Sprint Role';

  return {
    id: task.taskId,
    title,
    role: title,
    company: task.companyOrOrg?.trim() || 'Employer Workspace',
  };
}

export async function fetchJobsData(): Promise<JobPosting[]> {
  if (!JOBS_API_ENABLED || jobsRouteMissing) {
    return [];
  }

  try {
    if (JOBS_ENDPOINT === '/api/v1/tasks') {
      const tasks = await tasksApi.list();
      return tasks.map(mapTaskToJobPosting);
    }

    const payload = await apiRequest<
      | JobPosting[]
      | TaskRecord[]
      | {
          jobs?: JobPosting[];
          tasks?: TaskRecord[];
          items?: TaskRecord[];
          data?: Array<JobPosting | TaskRecord>;
        }
    >(JOBS_ENDPOINT, {
      method: 'GET',
    });

    const rawItems = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.jobs)
        ? payload.jobs
        : Array.isArray(payload?.tasks)
          ? payload.tasks
          : Array.isArray(payload?.items)
            ? payload.items
            : Array.isArray(payload?.data)
              ? payload.data
              : [];

    return rawItems.map((item) => {
      if ('taskId' in item) {
        return mapTaskToJobPosting(item);
      }
      return item;
    });
  } catch (err) {
    const status = extractStatusCode(err);
    if (status === 404) {
      jobsRouteMissing = true;
      return [];
    }
    if (status === 401 || status === 403) {
      return [];
    }
    throw err;
  }
}

export function resetJobsRouteGuard(): void {
  jobsRouteMissing = false;
}