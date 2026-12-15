export interface TrackOption {
  id: string;
  label: string;
  defaultSprintId: string;
}

export const ALL_TRACKS: TrackOption[] = [
  { id: 'Backend Engineering', label: 'Backend Engineering', defaultSprintId: 'sprint-1' },
  { id: 'Data Analysis', label: 'Data Analysis', defaultSprintId: 'sprint-2' },
  { id: 'Product Management', label: 'Product Management', defaultSprintId: 'sprint-3' },
  { id: 'Cybersecurity', label: 'Cybersecurity', defaultSprintId: 'sprint-4' },
  { id: 'Frontend Engineering', label: 'Frontend Engineering', defaultSprintId: 'sprint-5' },
  { id: 'DevOps & Cloud', label: 'DevOps & Cloud', defaultSprintId: 'sprint-6' },
  { id: 'UI/UX Design', label: 'UI/UX Design', defaultSprintId: 'sprint-7' },
  { id: 'Virtual Assistance', label: 'Virtual Assistance', defaultSprintId: 'sprint-8' },
  { id: 'HR & People Ops', label: 'HR & People Ops', defaultSprintId: 'sprint-9' },
  { id: 'QA & Testing', label: 'QA & Testing', defaultSprintId: 'sprint-10' },
  { id: 'Operations', label: 'Operations', defaultSprintId: 'sprint-11' },
];

const STORAGE_KEY = 'vettedsprint_candidate_tracks';

export function getCandidateTracks(fallbackTrack = 'UI/UX Design'): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [fallbackTrack];
}

export function saveCandidateTracks(tracks: string[]): string[] {
  const unique = Array.from(new Set(tracks)).filter(Boolean);
  const safeTracks = unique.length > 0 ? unique : ['UI/UX Design'];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safeTracks));
  } catch {
    // ignore storage errors
  }
  return safeTracks;
}