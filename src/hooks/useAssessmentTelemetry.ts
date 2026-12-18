import { useCallback, useEffect, useRef, useState } from 'react';

export interface PasteEventLog {
  fieldKey: string;
  pastedLength: number;
  timestamp: string;
}

export interface AssessmentTelemetrySnapshot {
  sprintId: string | null;
  startedAt: string;
  exitCount: number;
  pasteCount: number;
  elapsedSeconds: number;
  pasteEvents: PasteEventLog[];
}

export interface UseAssessmentTelemetryOptions {
  enabled: boolean;
  sprintId: string | null;
  exitDebounceMs?: number;
}

export function useAssessmentTelemetry({
  enabled,
  sprintId,
  exitDebounceMs = 800,
}: UseAssessmentTelemetryOptions) {
  const startedAtRef = useRef<string>(new Date().toISOString());
  const startTimeMsRef = useRef<number>(Date.now());
  const lastExitAtRef = useRef<number>(0);

  const [exitCount, setExitCount] = useState(0);
  const [pasteCount, setPasteCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [pasteEvents, setPasteEvents] = useState<PasteEventLog[]>([]);

  const recordExit = useCallback(() => {
    if (!enabled) return;
    const now = Date.now();
    if (now - lastExitAtRef.current < exitDebounceMs) return;
    lastExitAtRef.current = now;
    setExitCount((prev) => prev + 1);
  }, [enabled, exitDebounceMs]);

  useEffect(() => {
    if (!enabled) {
      startTimeMsRef.current = Date.now();
      return;
    }

    startTimeMsRef.current = Date.now();
    startedAtRef.current = new Date(startTimeMsRef.current).toISOString();

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordExit();
      }
    };

    const handleWindowBlur = () => {
      recordExit();
    };

    const intervalId = window.setInterval(() => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - startTimeMsRef.current) / 1000)),
      );
    }, 1000);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [enabled, sprintId, recordExit]);

  const recordPaste = useCallback(
    (fieldKey: string, pastedText = '') => {
      if (!enabled) return;
      setPasteCount((prev) => prev + 1);
      setPasteEvents((prev) => [
        ...prev,
        {
          fieldKey,
          pastedLength: pastedText.length,
          timestamp: new Date().toISOString(),
        },
      ]);
    },
    [enabled],
  );

  const resetTelemetry = useCallback(() => {
    const nowMs = Date.now();
    startTimeMsRef.current = nowMs;
    startedAtRef.current = new Date(nowMs).toISOString();
    lastExitAtRef.current = 0;
    setExitCount(0);
    setPasteCount(0);
    setElapsedSeconds(0);
    setPasteEvents([]);
  }, []);

  const getTelemetrySnapshot = useCallback((): AssessmentTelemetrySnapshot => {
    const liveElapsed = enabled
      ? Math.max(0, Math.floor((Date.now() - startTimeMsRef.current) / 1000))
      : elapsedSeconds;

    return {
      sprintId,
      startedAt: startedAtRef.current,
      exitCount,
      pasteCount,
      elapsedSeconds: liveElapsed,
      pasteEvents,
    };
  }, [enabled, sprintId, elapsedSeconds, exitCount, pasteCount, pasteEvents]);

  return {
    startedAt: startedAtRef.current,
    exitCount,
    pasteCount,
    elapsedSeconds,
    pasteEvents,
    recordPaste,
    resetTelemetry,
    getTelemetrySnapshot,
  };
}