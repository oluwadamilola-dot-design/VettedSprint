import { apiRequest } from '../config/api';

export interface JobPosting {
  id: string | number;
  title?: string;
  role?: string;
  company?: string;
}

const JOBS_API_ENABLED = import.meta.env.VITE_ENABLE_JOBS_API !== 'false';
const JOBS_ENDPOINT = import.meta.env.VITE_JOBS_ENDPOINT || '/api/v1/jobs';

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

export async function fetchJobsData(): Promise<JobPosting[]> {
  if (!JOBS_API_ENABLED || jobsRouteMissing) {
    return [];
  }

  try {
    const payload = await apiRequest<
      JobPosting[] | { jobs?: JobPosting[]; data?: JobPosting[] }
    >(JOBS_ENDPOINT, {
      method: 'GET',
    });

    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.jobs)) return payload.jobs;
    if (Array.isArray(payload?.data)) return payload.data;
    return [];
  } catch (err) {
    if (extractStatusCode(err) === 404) {
      jobsRouteMissing = true;
      return [];
    }
    throw err;
  }
}

export function resetJobsRouteGuard(): void {
  jobsRouteMissing = false;
}