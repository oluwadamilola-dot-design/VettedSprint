export interface PublishedEmployerJobBrief {
  id: string;
  sprintId: string;
  title: string;
  company: string;
  location: string;
  workType: string;
  compensation: string;
  sprintName: string;
  description: string;
  instructions: string[];
  requirements: string[];
  starterResources: { file: string; tag: string; content?: string }[];
  rubric: { title: string; weight: string; description: string }[];
}

const EMPLOYER_JOBS_BY_ID_KEY = 'vettedsprint_employer_jobs_by_id';
const ACTIVE_SPRINT_ID_KEY = 'vettedsprint_active_sprint_id';
const STARTED_ASSESSMENT_KEY = 'vettedsprint_started_assessment';

export function readPublishedEmployerJobBrief(
  sprintId: string | null | undefined,
): PublishedEmployerJobBrief | null {
  if (!sprintId || typeof window === 'undefined') return null;

  try {
    const raw = localStorage.getItem(EMPLOYER_JOBS_BY_ID_KEY);
    if (!raw) return null;

    const map = JSON.parse(raw) as Record<string, unknown>;
    const direct = map[sprintId];
    if (direct && typeof direct === 'object') {
      return direct as PublishedEmployerJobBrief;
    }

    // Fallback in case a brief was keyed by job.id while sprintId differs
    for (const entry of Object.values(map)) {
      if (entry && typeof entry === 'object') {
        const candidate = entry as PublishedEmployerJobBrief;
        if (candidate.sprintId === sprintId || candidate.id === sprintId) {
          return candidate;
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function prepareCandidateSprintLaunch(job: {
  id: string;
  sprintId?: string;
}): string {
  const resolvedSprintId = (job.sprintId || job.id).trim();

  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(ACTIVE_SPRINT_ID_KEY, resolvedSprintId);
      sessionStorage.setItem(STARTED_ASSESSMENT_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  }

  return resolvedSprintId;
}