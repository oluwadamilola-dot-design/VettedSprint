import type {
  UxArtboardSnapshot,
  UxArtboardStateId,
  UxCanvasSubmission,
} from './sprintSubmissions';

export const UX_ARTBOARD_STATES: readonly UxArtboardStateId[] = [
  'empty',
  'uploading',
  'error',
  'verified',
];

const VALID_TONES: ReadonlyArray<UxArtboardSnapshot['tone']> = [
  'neutral',
  'info',
  'error',
  'success',
];

function normalizeTone(
  tone: unknown,
  fallback: UxArtboardSnapshot['tone'],
): UxArtboardSnapshot['tone'] {
  return typeof tone === 'string' &&
    (VALID_TONES as readonly string[]).includes(tone)
    ? (tone as UxArtboardSnapshot['tone'])
    : fallback;
}

export const DEFAULT_UX_SCREENS: Record<UxArtboardStateId, UxArtboardSnapshot> = {
  empty: {
    id: 'empty',
    label: 'Empty state',
    stepBadge: 'State 1/4',
    title: '',
    helper: '',
    ctaLabel: '',
    secondaryLabel: '',
    tone: 'neutral',
  },
  uploading: {
    id: 'uploading',
    label: 'Uploading state',
    stepBadge: 'State 2/4',
    title: '',
    helper: '',
    ctaLabel: '',
    secondaryLabel: '',
    tone: 'info',
  },
  error: {
    id: 'error',
    label: 'Error state',
    stepBadge: 'State 3/4',
    title: '',
    helper: '',
    ctaLabel: '',
    secondaryLabel: '',
    tone: 'error',
  },
  verified: {
    id: 'verified',
    label: 'Verified state',
    stepBadge: 'State 4/4',
    title: '',
    helper: '',
    ctaLabel: '',
    secondaryLabel: '',
    tone: 'success',
  },
};

function buildArtboard(
  id: UxArtboardStateId,
  override?: Partial<UxArtboardSnapshot>,
): UxArtboardSnapshot {
  const base = DEFAULT_UX_SCREENS[id];
  return {
    id,
    label: typeof override?.label === 'string' ? override.label : base.label,
    stepBadge:
      typeof override?.stepBadge === 'string'
        ? override.stepBadge
        : base.stepBadge,
    title: typeof override?.title === 'string' ? override.title : base.title,
    helper:
      typeof override?.helper === 'string' ? override.helper : base.helper,
    ctaLabel:
      typeof override?.ctaLabel === 'string' ? override.ctaLabel : base.ctaLabel,
    secondaryLabel:
      typeof override?.secondaryLabel === 'string'
        ? override.secondaryLabel
        : base.secondaryLabel,
    tone: normalizeTone(override?.tone, base.tone),
  };
}

export function createDefaultUxCanvas(): UxCanvasSubmission {
  return {
    activeStateId: 'empty',
    device: 'desktop',
    mode: 'wireframe',
    checks: {
      preserveState: false,
      recoveryCta: false,
      a11yContrast: false,
    },
    screens: {
      empty: buildArtboard('empty'),
      uploading: buildArtboard('uploading'),
      error: buildArtboard('error'),
      verified: buildArtboard('verified'),
    },
  };
}

export function normalizeUxCanvas(
  canvas?: Partial<UxCanvasSubmission> | null,
): UxCanvasSubmission {
  const defaults = createDefaultUxCanvas();
  if (!canvas) return defaults;

  const rawScreens = canvas.screens;

  const activeStateId: UxArtboardStateId =
    typeof canvas.activeStateId === 'string' &&
    (UX_ARTBOARD_STATES as readonly string[]).includes(canvas.activeStateId)
      ? (canvas.activeStateId as UxArtboardStateId)
      : defaults.activeStateId;

  const device: UxCanvasSubmission['device'] =
    canvas.device === 'mobile' || canvas.device === 'desktop'
      ? canvas.device
      : defaults.device;

  const mode: UxCanvasSubmission['mode'] =
    canvas.mode === 'interactive' || canvas.mode === 'wireframe'
      ? canvas.mode
      : defaults.mode;

  const screens: Record<UxArtboardStateId, UxArtboardSnapshot> = {
    empty: buildArtboard('empty', rawScreens?.empty),
    uploading: buildArtboard('uploading', rawScreens?.uploading),
    error: buildArtboard('error', rawScreens?.error),
    verified: buildArtboard('verified', rawScreens?.verified),
  };

  return {
    activeStateId,
    device,
    mode,
    checks: {
      preserveState: Boolean(canvas.checks?.preserveState),
      recoveryCta: Boolean(canvas.checks?.recoveryCta),
      a11yContrast: Boolean(canvas.checks?.a11yContrast),
    },
    screens,
  };
}

export function getScreenSnapshot(
  screens: Partial<Record<UxArtboardStateId, UxArtboardSnapshot>> | undefined,
  stateId: UxArtboardStateId,
): UxArtboardSnapshot {
  return buildArtboard(stateId, screens?.[stateId]);
}