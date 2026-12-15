import { create } from 'zustand';

export type SprintTrackId =
  | 'frontend'
  | 'backend'
  | 'cybersecurity'
  | 'uiux'
  | 'data-analysis'
  | 'data-science'
  | 'product-management'
  | 'virtual-assistance';

export interface IntegrityTelemetry {
  tabSwitchCount: number;
  blockedPasteCount: number;
  lastBlurAt: string | null;
  submittedInBrowser: boolean;
}

interface SprintSessionState {
  sprintId: string | null;
  track: SprintTrackId;
  timeRemainingSeconds: number;
  isRunning: boolean;
  isSubmitted: boolean;
  explanationOfApproach: string;
  artifactPayload: Record<string, unknown>;
  lastSavedAt: string | null;
  telemetry: IntegrityTelemetry;
  startSprint: (sprintId: string, track: SprintTrackId, durationMinutes?: number) => void;
  tickSecond: () => void;
  setExplanationOfApproach: (text: string) => void;
  updateArtifact: (patch: Record<string, unknown>) => void;
  recordTabSwitch: () => void;
  recordBlockedPaste: () => void;
  markSubmitted: () => void;
  resetSession: () => void;
}

const DEFAULT_DURATION_SECONDS = 30 * 60;

const initialTelemetry: IntegrityTelemetry = {
  tabSwitchCount: 0,
  blockedPasteCount: 0,
  lastBlurAt: null,
  submittedInBrowser: false,
};

export const useSprintSession = create<SprintSessionState>((set) => ({
  sprintId: null,
  track: 'backend',
  timeRemainingSeconds: DEFAULT_DURATION_SECONDS,
  isRunning: false,
  isSubmitted: false,
  explanationOfApproach: '',
  artifactPayload: {},
  lastSavedAt: null,
  telemetry: { ...initialTelemetry },

  startSprint: (sprintId, track, durationMinutes = 30) =>
    set({
      sprintId,
      track,
      timeRemainingSeconds: durationMinutes * 60,
      isRunning: true,
      isSubmitted: false,
      explanationOfApproach: '',
      artifactPayload: {},
      lastSavedAt: new Date().toISOString(),
      telemetry: { ...initialTelemetry },
    }),

  tickSecond: () =>
    set((state) => {
      if (!state.isRunning || state.isSubmitted) return state;
      if (state.timeRemainingSeconds <= 1) {
        return { timeRemainingSeconds: 0, isRunning: false };
      }
      return { timeRemainingSeconds: state.timeRemainingSeconds - 1 };
    }),

  setExplanationOfApproach: (explanationOfApproach) =>
    set({
      explanationOfApproach,
      lastSavedAt: new Date().toISOString(),
    }),

  updateArtifact: (patch) =>
    set((state) => ({
      artifactPayload: { ...state.artifactPayload, ...patch },
      lastSavedAt: new Date().toISOString(),
    })),

  recordTabSwitch: () =>
    set((state) => {
      if (!state.isRunning || state.isSubmitted) return state;
      return {
        telemetry: {
          ...state.telemetry,
          tabSwitchCount: state.telemetry.tabSwitchCount + 1,
          lastBlurAt: new Date().toISOString(),
        },
      };
    }),

  recordBlockedPaste: () =>
    set((state) => {
      if (!state.isRunning || state.isSubmitted) return state;
      return {
        telemetry: {
          ...state.telemetry,
          blockedPasteCount: state.telemetry.blockedPasteCount + 1,
        },
      };
    }),

  markSubmitted: () =>
    set((state) => ({
      isRunning: false,
      isSubmitted: true,
      lastSavedAt: new Date().toISOString(),
      telemetry: {
        ...state.telemetry,
        submittedInBrowser: true,
      },
    })),

  resetSession: () =>
    set({
      sprintId: null,
      timeRemainingSeconds: DEFAULT_DURATION_SECONDS,
      isRunning: false,
      isSubmitted: false,
      explanationOfApproach: '',
      artifactPayload: {},
      lastSavedAt: null,
      telemetry: { ...initialTelemetry },
    }),
}));