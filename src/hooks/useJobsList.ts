import { useCallback, useEffect, useState } from 'react';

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

const JOBS_ENDPOINT = '/api/jobs';

function isMissingRouteMessage(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return (
    normalized.includes('route not found') ||
    normalized.includes('not found') ||
    normalized.includes('404')
  );
}

export function useJobsList(): UseJobsListResult {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchJobs = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(JOBS_ENDPOINT, {
        headers: { Accept: 'application/json' },
      });

      if (response.status === 404) {
        setJobs([]);
        setError(null);
        return;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        setJobs([]);
        setError(null);
        return;
      }

      const payload: unknown = await response.json();

      if (!response.ok) {
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'error' in payload &&
          typeof (payload as { error?: unknown }).error === 'string'
            ? (payload as { error: string }).error
            : `Request failed (${response.status})`;

        if (isMissingRouteMessage(message)) {
          setJobs([]);
          setError(null);
          return;
        }

        setError(message);
        return;
      }

      const list = Array.isArray(payload)
        ? payload
        : typeof payload === 'object' &&
            payload !== null &&
            'jobs' in payload &&
            Array.isArray((payload as { jobs?: unknown }).jobs)
          ? (payload as { jobs: JobListItem[] }).jobs
          : [];

      setJobs(list);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load jobs';
      if (isMissingRouteMessage(message)) {
        setJobs([]);
        setError(null);
      } else {
        setError(message);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs]);

  return {
    jobs,
    isLoading,
    error,
    refetch: fetchJobs,
  };
}