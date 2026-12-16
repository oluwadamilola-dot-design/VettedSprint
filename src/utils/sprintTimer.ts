const EMPLOYER_SPRINT_DURATIONS_KEY = 'vettedsprint_employer_sprint_durations';

export function setEmployerSprintDuration(
  sprintId: string,
  durationSeconds: number,
): void {
  if (!sprintId || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return;
  }
  const rounded = Math.round(durationSeconds);
  try {
    const raw = localStorage.getItem(EMPLOYER_SPRINT_DURATIONS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[sprintId] = rounded;
    localStorage.setItem(EMPLOYER_SPRINT_DURATIONS_KEY, JSON.stringify(map));
    sessionStorage.setItem(
      `vettedsprint_duration_seconds_${sprintId}`,
      String(rounded),
    );
  } catch {
    // ignore storage errors
  }
}

export function getEmployerSprintDuration(sprintId: string | null): number | null {
  if (!sprintId || typeof window === 'undefined') return null;

  try {
    const sessionVal = sessionStorage.getItem(
      `vettedsprint_duration_seconds_${sprintId}`,
    );
    if (sessionVal !== null && Number(sessionVal) > 0) {
      return Math.round(Number(sessionVal));
    }

    const raw = localStorage.getItem(EMPLOYER_SPRINT_DURATIONS_KEY);
    if (raw) {
      const map = JSON.parse(raw) as Record<string, number>;
      const stored = map[sprintId];
      if (typeof stored === 'number' && stored > 0) {
        return Math.round(stored);
      }
    }
  } catch {
    // ignore storage errors
  }

  return null;
}

export function resolveEmployerSprintDurationSeconds(
  sprintId: string | null,
): number | null {
  return getEmployerSprintDuration(sprintId);
}

export function startSprintTimerSession(sprintId: string): number | null {
  const duration = getEmployerSprintDuration(sprintId);
  if (!sprintId || duration === null || typeof window === 'undefined') {
    return null;
  }

  try {
    sessionStorage.setItem('vettedsprint_started_assessment', 'true');
    sessionStorage.setItem('vettedsprint_active_sprint_id', sprintId);
    sessionStorage.setItem(
      `vettedsprint_timer_started_at_${sprintId}`,
      String(Date.now()),
    );
    sessionStorage.removeItem(`vettedsprint_elapsed_${sprintId}`);
    sessionStorage.removeItem(`vettedsprint_remaining_${sprintId}`);
  } catch {
    // ignore storage errors
  }

  return duration;
}

export function formatCountdown(totalRemainingSeconds: number | null): string {
  if (totalRemainingSeconds === null || !Number.isFinite(totalRemainingSeconds)) {
    return '--:--';
  }
  const safe = Math.max(0, Math.floor(totalRemainingSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getRemainingSprintSeconds(
  sprintId: string | null,
  isSubmitted: boolean,
): number | null {
  const totalDuration = getEmployerSprintDuration(sprintId);
  if (!sprintId || totalDuration === null || isSubmitted) return null;

  try {
    const explicitRemaining = sessionStorage.getItem(
      `vettedsprint_remaining_${sprintId}`,
    );
    if (explicitRemaining !== null) {
      const parsed = Number(explicitRemaining);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(totalDuration, Math.floor(parsed)));
      }
    }

    const elapsedRaw = sessionStorage.getItem(
      `vettedsprint_elapsed_${sprintId}`,
    );
    let elapsed = 0;
    if (elapsedRaw !== null) {
      const parsed = Number(elapsedRaw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        elapsed = Math.floor(parsed);
      }
    }

    const startedAtRaw = sessionStorage.getItem(
      `vettedsprint_timer_started_at_${sprintId}`,
    );
    if (startedAtRaw) {
      const startedAtMs = Number(startedAtRaw);
      if (Number.isFinite(startedAtMs) && startedAtMs > 0) {
        elapsed += Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
      }
    }

    return Math.max(0, totalDuration - elapsed);
  } catch {
    return totalDuration;
  }
}