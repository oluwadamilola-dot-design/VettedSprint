import { useCallback, useEffect, useRef, useState } from 'react';

export interface JobListItem {
  id: string;
  title?: string;
  company?: string;
  locationLabel?: string;
  compensation?: string;
  sprintTitle?: string;
  applicantsCount?: number;
  isLive?: boolean;
  status?: string;
  [key: string]: unknown;
}

interface UseJobsListResult {
  jobs: JobListItem[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const JOBS_ENDPOINTS = [
  `${API_BASE}/api/v1/jobs`,
  `${API_BASE}/api/jobs`,
];

function isMissingRouteMessage(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return (
    normalized.includes('route not found') ||
    normalized.includes('not found') ||
    normalized.includes('404')
  );
}

function extractJobsList(payload: unknown): JobListItem[] {
  if (Array.isArray(payload)) return payload as JobListItem[];
  if (typeof payload === 'object' && payload !== null) {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.jobs)) return record.jobs as JobListItem[];
    if (Array.isArray(record.items)) return record.items as JobListItem[];
    if (
      typeof record.data === 'object' &&
      record.data !== null &&
      Array.isArray((record.data as Record<string, unknown>).jobs)
    ) {
      return (record.data as Record<string, unknown>).jobs as JobListItem[];
    }
  }
  return [];
}

function getAuthToken(): string | null {
  try {
    return (
      localStorage.getItem('vettedsprint_token') ||
      sessionStorage.getItem('vettedsprint_token') ||
      null
    );
  } catch {
    return null;
  }
}

export function useJobsList(): UseJobsListResult {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchJobs = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError(null);

    const token = getAuthToken();
    const headers: HeadersInit = {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    try {
      let lastError: string | null = null;

      for (const endpoint of JOBS_ENDPOINTS) {
        const response = await fetch(endpoint, {
          headers,
          signal: controller.signal,
        });

        if (response.status === 404) {
          continue;
        }

        const contentType = response.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          continue;
        }

        const payload: unknown = await response.json();

        if (!response.ok) {
          const message =
            typeof payload === 'object' &&
            payload !== null &&
            'error' in payload &&
            typeof (payload as { error?: unknown }).error === 'string'
              ? (payload as { error: string }).error
              : typeof payload === 'object' &&
                  payload !== null &&
                  'detail' in payload &&
                  typeof (payload as { detail?: unknown }).detail === 'string'
                ? (payload as { detail: string }).detail
                : `Request failed (${response.status})`;

          if (isMissingRouteMessage(message)) {
            continue;
          }

          lastError = message;
          break;
        }

        setJobs(extractJobsList(payload));
        setError(null);
        return;
      }

      setJobs([]);
      setError(lastError);
    } catch (err) {
      if (controller.signal.aborted) return;
      const message =
        err instanceof Error ? err.message : 'Unable to load jobs';
      if (isMissingRouteMessage(message)) {
        setJobs([]);
        setError(null);
      } else {
        setError(message);
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchJobs();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchJobs]);

  return {
    jobs,
    isLoading,
    error,
    refetch: fetchJobs,
  };
}