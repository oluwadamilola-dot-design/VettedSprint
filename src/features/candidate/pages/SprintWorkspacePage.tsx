import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  FileCode2,
  Layers,
  MapPin,
  Play,
  Plug,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import { submissionsApi } from '../../../api/submissionsApi';
import { syncSprintSubmissionToAdmin } from '../../../services/candidateAdminSync';
import {
  createDefaultUxCanvas,
  DEFAULT_UX_SCREENS,
  normalizeUxCanvas,
  UX_ARTBOARD_STATES,
} from '../../../utils/uxCanvas';
import {
  getSprintSubmissionById,
  writeCompletedSprintSubmission,
  type SubmittedFileSnapshot,
  type UxArtboardSnapshot,
  type UxArtboardStateId,
  type UxCanvasSubmission,
} from '../../../utils/sprintSubmissions';
import {
  getEmployerSprintDuration,
  setEmployerSprintDuration,
} from '../../../utils/sprintTimer';
import {
  readPublishedEmployerJobBrief,
  type PublishedEmployerJobBrief,
} from '../../../utils/publishedSprintBrief';

interface ExtendedJobBrief extends PublishedEmployerJobBrief {
  roleTitle?: string;
  companyName?: string;
  track?: string;
  trackLabel?: string;
  durationMinutes?: number;
  objective?: string;
  apiIntegration?: string | string[];
  api_integration?: string | string[];
  apiIntegrations?: string | string[];
  integration?: string | string[];
  deliverables?: string[];
  taskVersionId?: string;
  activeVersionId?: string;
  versionId?: string;
}

interface CodeRunResult {
  ranAt: string;
  ok: boolean;
  logs: string[];
  errors: string[];
  checksPassed: number;
  checksTotal: number;
}

interface ResolvedCandidateIdentity {
  candidateId?: string;
  candidateName?: string;
  candidateEmail?: string;
}

const DEFAULT_BACKEND_FILES: SubmittedFileSnapshot[] = [
  { name: 'rateLimiter.ts', language: 'typescript', content: '' },
  { name: 'rateLimiter.test.ts', language: 'typescript', content: '' },
  { name: 'notes.md', language: 'markdown', content: '' },
];

function resolveCandidateIdentity(): ResolvedCandidateIdentity {
  if (typeof window === 'undefined') return {};
  const keys = [
    'vettedsprint_auth',
    'vettedsprint_session',
    'vettedsprint_user',
    'vettedsprint_candidate_profile',
  ];

  for (const key of keys) {
    try {
      const raw =
        window.localStorage.getItem(key) ||
        window.sessionStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const nested =
        parsed.user && typeof parsed.user === 'object'
          ? (parsed.user as Record<string, unknown>)
          : parsed;

      const candidateId =
        (typeof nested.candidateId === 'string' && nested.candidateId.trim()) ||
        (typeof parsed.candidateId === 'string' && parsed.candidateId.trim()) ||
        (typeof nested.id === 'string' && nested.id.trim()) ||
        undefined;

      const candidateName =
        (typeof nested.name === 'string' && nested.name.trim()) ||
        (typeof nested.fullName === 'string' && nested.fullName.trim()) ||
        (typeof parsed.name === 'string' && parsed.name.trim()) ||
        undefined;

      const candidateEmail =
        (typeof nested.email === 'string' && nested.email.trim()) ||
        (typeof parsed.email === 'string' && parsed.email.trim()) ||
        undefined;

      if (candidateId || candidateName || candidateEmail) {
        return { candidateId, candidateName, candidateEmail };
      }
    } catch {
      // ignore malformed auth/session storage entries
    }
  }

  return {};
}

function isGenericDeliverableStub(content: string): boolean {
  const trimmed = content.trim();
  return (
    !trimmed ||
    /^\/\/\s*Setup Project$/i.test(trimmed) ||
    /^\/\/\s*Deliverable\s+\d+/i.test(trimmed)
  );
}

function inferLanguage(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.py')) return 'python';
  return 'typescript';
}

function deliverableToFileName(label: string, index: number): string {
  const trimmed = label.trim();
  if (!trimmed) return `deliverable_${index + 1}.ts`;

  if (/^[a-z0-9_-]+\.(ts|tsx|js|jsx|py|md|json|css)$/i.test(trimmed)) {
    return trimmed;
  }

  const slug = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (/note|doc|readme|spec|explanation|tradeoff/i.test(trimmed)) {
    return `${slug || `notes_${index + 1}`}.md`;
  }
  if (/test|spec|check/i.test(trimmed)) {
    return `${slug || `test_${index + 1}`}.test.ts`;
  }
  return `${slug || `deliverable_${index + 1}`}.ts`;
}

function normalizeStringList(value: string | string[] | undefined): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  return value
    .split(/\r?\n|•|;/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function stripTypeScriptSyntaxForEval(source: string): string {
  return source
    .replace(/^\s*import\s+.*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/export\s+interface\s+\w+\s*\{[\s\S]*?\n\}/g, '')
    .replace(/export\s+type\s+\w+\s*=[\s\S]*?;\s*/g, '')
    .replace(/export\s+(class|function|const|let)\s+/g, '$1 ')
    .replace(/\b(private|public|protected|readonly)\s+/g, '')
    .replace(/:\s*RateLimitResult\b/g, '')
    .replace(/:\s*number\b/g, '')
    .replace(/:\s*string\b/g, '')
    .replace(/:\s*boolean\b/g, '')
    .replace(/:\s*void\b/g, '')
    .replace(/\?\s*:/g, ':');
}

function isSubmittedFileSnapshotArray(
  value: unknown,
): value is SubmittedFileSnapshot[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (item) =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SubmittedFileSnapshot).name === 'string' &&
        typeof (item as SubmittedFileSnapshot).content === 'string',
    )
  );
}

function runCodeChecks(
  files: SubmittedFileSnapshot[],
  isUxTrack: boolean,
  uxCanvas: UxCanvasSubmission,
): CodeRunResult {
  const ranAt = new Date().toLocaleTimeString();
  const logs: string[] = [];
  const errors: string[] = [];

  if (isUxTrack) {
    const screens = Object.values(uxCanvas.screens);
    const titledScreens = screens.filter(
      (s) => s.title.trim().length > 0,
    ).length;
    const checksTotal = 4;
    let checksPassed = 0;

    if (titledScreens >= 2) {
      checksPassed += 1;
      logs.push(`PASS: ${titledScreens}/4 UX state artboards have titles.`);
    } else {
      errors.push('FAIL: Add titles to at least 2 UX state artboards.');
    }
    if (uxCanvas.checks.preserveState) {
      checksPassed += 1;
      logs.push('PASS: State preservation across retries verified.');
    } else {
      errors.push('WARN: State preservation check is unchecked.');
    }
    if (uxCanvas.checks.recoveryCta) {
      checksPassed += 1;
      logs.push('PASS: Error recovery CTA check enabled.');
    } else {
      errors.push('WARN: Error recovery CTA check is unchecked.');
    }
    if (uxCanvas.checks.a11yContrast) {
      checksPassed += 1;
      logs.push('PASS: Accessibility contrast verified.');
    } else {
      errors.push('WARN: Accessibility contrast check is unchecked.');
    }

    return {
      ranAt,
      ok: errors.length === 0,
      logs,
      errors,
      checksPassed,
      checksTotal,
    };
  }

  const codeFiles = files.filter((f) => /\.(ts|tsx|js|jsx)$/i.test(f.name));
  if (codeFiles.length === 0) {
    return {
      ranAt,
      ok: false,
      logs: [],
      errors: ['No runnable code files found in workspace.'],
      checksPassed: 0,
      checksTotal: 1,
    };
  }

  const combinedSource = codeFiles
    .map((f) => stripTypeScriptSyntaxForEval(f.content))
    .join('\n\n')
    .trim();

  if (!combinedSource) {
    return {
      ranAt,
      ok: false,
      logs: [],
      errors: [
        'Workspace files are empty. Write your implementation before running checks.',
      ],
      checksPassed: 0,
      checksTotal: 1,
    };
  }

  let checksTotal = 1;
  let checksPassed = 0;

  try {
    const sandboxLogs: string[] = [];
    const sandboxConsole = {
      log: (...args: unknown[]) =>
        sandboxLogs.push(args.map((a) => String(a)).join(' ')),
      warn: (...args: unknown[]) =>
        sandboxLogs.push(`WARN: ${args.map((a) => String(a)).join(' ')}`),
      error: (...args: unknown[]) =>
        errors.push(args.map((a) => String(a)).join(' ')),
    };

    const runner = new Function(
      'console',
      `${combinedSource}\nreturn typeof TokenBucketLimiter === 'function' ? TokenBucketLimiter : null;`,
    );
    const LimiterCtor = runner(sandboxConsole) as
      | (new (cap?: number, refill?: number) => {
          consume: (
            tokens?: number,
            nowMs?: number,
          ) => {
            allowed: boolean;
            remaining: number;
            retryAfterSeconds?: number;
          };
        })
      | null;

    logs.push(...sandboxLogs);
    checksPassed += 1;
    logs.push(
      `PASS: Compiled ${codeFiles.length} code file(s) with no syntax/runtime errors.`,
    );

    if (LimiterCtor) {
      checksTotal += 2;
      const limiter = new LimiterCtor(3, 1);
      const first = limiter.consume(2, 1000);
      if (first.allowed && first.remaining === 1) {
        checksPassed += 1;
        logs.push(
          'PASS: TokenBucketLimiter allows initial burst and decrements remaining.',
        );
      } else {
        errors.push(
          `FAIL: Unexpected consume result (${JSON.stringify(first)}).`,
        );
      }

      const overflow = limiter.consume(2, 1000);
      if (!overflow.allowed) {
        checksPassed += 1;
        logs.push('PASS: TokenBucketLimiter blocks overflow requests.');
      } else {
        errors.push('FAIL: TokenBucketLimiter should reject burst overflow.');
      }
    }
  } catch (err) {
    errors.push(
      `RUNTIME/SYNTAX ERROR: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  return {
    ranAt,
    ok: errors.length === 0 && checksPassed === checksTotal,
    logs,
    errors,
    checksPassed,
    checksTotal,
  };
}

export function SprintWorkspacePage() {
  const { sprintId: paramSprintId } = useParams();
  const navigate = useNavigate();

  const sprintId = useMemo(() => {
    if (paramSprintId?.trim()) return paramSprintId.trim();
    try {
      return (
        sessionStorage.getItem('vettedsprint_active_sprint_id')?.trim() ||
        'sprint-default'
      );
    } catch {
      return 'sprint-default';
    }
  }, [paramSprintId]);

  const brief = useMemo<ExtendedJobBrief | null>(
    () => readPublishedEmployerJobBrief(sprintId) as ExtendedJobBrief | null,
    [sprintId],
  );

  const existingDraft = useMemo(() => {
    try {
      const viewedId =
        sessionStorage.getItem('vettedsprint_viewed_submission_id')?.trim() ||
        '';
      return viewedId ? getSprintSubmissionById(viewedId) : null;
    } catch {
      return null;
    }
  }, []);

  const resolvedTaskIds = useMemo(() => {
    const draftRecord = existingDraft as
      | (Record<string, unknown> & {
          taskId?: string;
          taskVersionId?: string;
        })
      | null;

    const taskId =
      brief?.taskId?.trim() ||
      (typeof draftRecord?.taskId === 'string'
        ? draftRecord.taskId.trim()
        : undefined) ||
      undefined;

    const taskVersionId =
      brief?.taskVersionId?.trim() ||
      brief?.activeVersionId?.trim() ||
      brief?.versionId?.trim() ||
      (typeof draftRecord?.taskVersionId === 'string'
        ? draftRecord.taskVersionId.trim()
        : undefined) ||
      undefined;

    return { taskId, taskVersionId };
  }, [brief, existingDraft]);

  const isReadOnlyFromStorage = useMemo(() => {
    try {
      return (
        sessionStorage.getItem('vettedsprint_workspace_readonly') === 'true'
      );
    } catch {
      return false;
    }
  }, []);

  const [isLockedByBackend, setIsLockedByBackend] = useState(false);
  const isReadOnly = isReadOnlyFromStorage || isLockedByBackend;

  const [backendSubmissionId, setBackendSubmissionId] = useState<string | null>(
    () => existingDraft?.submissionId || null,
  );
  const [syncState, setSyncState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const roleTitle =
    existingDraft?.roleTitle ||
    brief?.title ||
    brief?.roleTitle ||
    'Junior Backend Engineer';
  const companyName =
    brief?.company || brief?.companyName || 'VettedSprint Hiring Team';
  const locationText = brief?.location?.trim() || '';
  const workTypeText = brief?.workType?.trim() || '';
  const compensationText = brief?.compensation?.trim() || '';
  const trackLabel =
    existingDraft?.trackLabel ||
    brief?.trackLabel ||
    brief?.track ||
    brief?.sprintName ||
    'Backend Sprint';

  const summaryText =
    brief?.description?.trim() ||
    'Implement the requested solution, verify edge cases with the runner, and document your tradeoffs.';

  const objectiveText = brief?.objective?.trim() || '';

  const apiIntegrationItems = useMemo(() => {
    const raw =
      brief?.apiIntegration ??
      brief?.api_integration ??
      brief?.apiIntegrations ??
      brief?.integration;
    return normalizeStringList(raw);
  }, [brief]);

  const instructions = useMemo(() => {
    return Array.isArray(brief?.instructions)
      ? brief.instructions.filter((item) => item && item.trim().length > 0)
      : [];
  }, [brief?.instructions]);

  const isUxTrack = useMemo(() => {
    const combined = `${trackLabel} ${roleTitle}`.toLowerCase();
    return (
      combined.includes('ui/ux') ||
      combined.includes('ux') ||
      combined.includes('design')
    );
  }, [trackLabel, roleTitle]);

  const deliverables = useMemo(() => {
    if (brief?.deliverables && brief.deliverables.length > 0) {
      return brief.deliverables;
    }
    if (isUxTrack) {
      return [
        'State Artboards',
        'Recovery Flows',
        'Accessibility Checks',
        'Explanation of Approach',
      ];
    }
    return [
      'Core Implementation',
      'Automated / Smoke Checks',
      'Edge-Case Notes',
      'Explanation of Approach',
    ];
  }, [brief?.deliverables, isUxTrack]);

  const [showBriefDetails, setShowBriefDetails] = useState(true);

  const initialDeliverableFiles = useMemo<SubmittedFileSnapshot[]>(() => {
    if (existingDraft?.files && existingDraft.files.length > 0) {
      return existingDraft.files;
    }
    if (brief?.deliverables && brief.deliverables.length > 0) {
      return brief.deliverables.map((label, idx) => {
        const name = deliverableToFileName(label, idx);
        return {
          name,
          language: inferLanguage(name),
          content: '',
        };
      });
    }
    if (
      !isUxTrack &&
      brief?.starterResources &&
      brief.starterResources.length > 0
    ) {
      const hasGenericStubsOnly = brief.starterResources.every((r) =>
        /^deliverable_\d+\.md$/i.test(r.file),
      );
      if (!hasGenericStubsOnly) {
        return brief.starterResources.map((res) => ({
          name: res.file,
          language: inferLanguage(res.file),
          content: res.content ?? '',
        }));
      }
    }
    return DEFAULT_BACKEND_FILES;
  }, [
    existingDraft?.files,
    brief?.deliverables,
    brief?.starterResources,
    isUxTrack,
  ]);

  const [files, setFiles] = useState<SubmittedFileSnapshot[]>(
    () => initialDeliverableFiles,
  );
  const [activeFileIndex, setActiveFileIndex] = useState<number>(0);

  useEffect(() => {
    setFiles(initialDeliverableFiles);
    setActiveFileIndex(0);
  }, [initialDeliverableFiles]);

  const [approachExplanation, setApproachExplanation] = useState<string>(
    () => existingDraft?.approachExplanation || existingDraft?.notes || '',
  );
  const [uxCanvas, setUxCanvas] = useState<UxCanvasSubmission>(() =>
    normalizeUxCanvas(existingDraft?.uxCanvas ?? createDefaultUxCanvas()),
  );
  const [runResult, setRunResult] = useState<CodeRunResult | null>(null);
  const [isRunningCode, setIsRunningCode] = useState(false);

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    () => existingDraft?.elapsedSeconds ?? 0,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const autoSubmittedRef = useRef(false);
  const hydratedFromBackendRef = useRef<string | null>(null);
  const hasDirtyChangesRef = useRef(false);

  useEffect(() => {
    if (brief?.durationMinutes && brief.durationMinutes > 0) {
      setEmployerSprintDuration(
        sprintId,
        Math.round(brief.durationMinutes * 60),
      );
    }
  }, [brief?.durationMinutes, sprintId]);

  const targetSeconds = useMemo(
    () => getEmployerSprintDuration(sprintId) ?? 30 * 60,
    [sprintId],
  );

  useEffect(() => {
    if (isReadOnly) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isReadOnly]);

  // Warn before closing/reloading when draft has unsaved changes
  useEffect(() => {
    if (isReadOnly) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasDirtyChangesRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isReadOnly]);

  // Hydrate existing draft from backend when available
  useEffect(() => {
    if (!backendSubmissionId) return;
    if (hydratedFromBackendRef.current === backendSubmissionId) return;
    hydratedFromBackendRef.current = backendSubmissionId;

    let cancelled = false;
    submissionsApi
      .getById(backendSubmissionId)
      .then((remote) => {
        if (cancelled) return;
        if (isSubmittedFileSnapshotArray(remote.files)) {
          setFiles(remote.files);
        }
        const remoteExplanation =
          remote.approachExplanation ?? remote.responseText;
        if (typeof remoteExplanation === 'string' && remoteExplanation.trim()) {
          setApproachExplanation(remoteExplanation);
        }
        if (remote.uxCanvas) {
          setUxCanvas(
            normalizeUxCanvas(
              remote.uxCanvas as Partial<UxCanvasSubmission>,
            ),
          );
        }
        if (typeof remote.elapsedSeconds === 'number') {
          setElapsedSeconds((prev) =>
            Math.max(prev, remote.elapsedSeconds ?? 0),
          );
        }
        if (
          remote.status === 'submitted' ||
          remote.status === 'locked' ||
          remote.status === 'verified'
        ) {
          setIsLockedByBackend(true);
        }
      })
      .catch(() => {
        // Keep local draft fallback if backend is unreachable
      });

    return () => {
      cancelled = true;
    };
  }, [backendSubmissionId]);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  const safeActiveIndex =
    files.length === 0 ? 0 : Math.min(activeFileIndex, files.length - 1);

  const activeFile: SubmittedFileSnapshot =
    files[safeActiveIndex] ??
    files[0] ?? {
      name: 'solution.ts',
      language: 'typescript',
      content: '',
    };

  const activeScreen: UxArtboardSnapshot = useMemo(() => {
    const normalized = normalizeUxCanvas(uxCanvas);
    return (
      normalized.screens[normalized.activeStateId] ??
      DEFAULT_UX_SCREENS[normalized.activeStateId]
    );
  }, [uxCanvas]);

  const checkedUxCount = [
    uxCanvas.checks.preserveState,
    uxCanvas.checks.recoveryCta,
    uxCanvas.checks.a11yContrast,
  ].filter(Boolean).length;

  const deliverableStatus = useMemo(() => {
    const hasEditedCode = files.some(
      (f) =>
        /\.(ts|tsx|js|jsx|py)$/i.test(f.name) &&
        !isGenericDeliverableStub(f.content) &&
        f.content.trim().length > 0,
    );
    const hasNotes = files.some(
      (f) => f.name.endsWith('.md') && f.content.trim().length > 0,
    );
    const runnerPassed = Boolean(runResult && runResult.ok);
    const explanationReady = approachExplanation.trim().length >= 25;
    const uxReady =
      Object.values(uxCanvas.screens).filter((s) => s.title.trim().length > 0)
        .length >= 2 && checkedUxCount >= 2;

    return deliverables.map((_, idx) => {
      if (isUxTrack) {
        if (idx === 0) return uxReady;
        if (idx === 1) return checkedUxCount >= 1;
        if (idx === 2) return checkedUxCount >= 2;
        return explanationReady;
      }
      if (idx === 0) return hasEditedCode;
      if (idx === 1) return runnerPassed;
      if (idx === 2) return hasNotes || runnerPassed;
      return explanationReady;
    });
  }, [
    deliverables,
    files,
    runResult,
    approachExplanation,
    isUxTrack,
    uxCanvas.screens,
    checkedUxCount,
  ]);

  const completedDeliverablesCount = useMemo(
    () => deliverableStatus.filter(Boolean).length,
    [deliverableStatus],
  );

  const allDeliverablesComplete =
    deliverables.length > 0 && completedDeliverablesCount >= deliverables.length;

  const syncDraftToBackend = useCallback(async (): Promise<string | null> => {
    if (isReadOnly) return backendSubmissionId;
    setSyncState('saving');

    try {
      let subId = backendSubmissionId;
      const trimmedExplanation = approachExplanation.trim();

      if (!subId) {
        const created = await submissionsApi.createDraft({
          sprintId,
          roleTitle,
          trackLabel,
          files,
          approachExplanation: trimmedExplanation,
          responseText: trimmedExplanation,
          elapsedSeconds,
          uxCanvas,
          ...(resolvedTaskIds.taskId
            ? { taskId: resolvedTaskIds.taskId }
            : {}),
          ...(resolvedTaskIds.taskVersionId
            ? { taskVersionId: resolvedTaskIds.taskVersionId }
            : {}),
        });
        subId = created.submissionId || null;
        if (subId) {
          hydratedFromBackendRef.current = subId;
          setBackendSubmissionId(subId);
        }
      }

      if (subId) {
        await submissionsApi.updateDraft(subId, {
          files,
          approachExplanation: trimmedExplanation,
          responseText: trimmedExplanation,
          elapsedSeconds,
          completedDeliverables: completedDeliverablesCount,
          totalDeliverables: deliverables.length,
          uxCanvas,
          ...(resolvedTaskIds.taskId
            ? { taskId: resolvedTaskIds.taskId }
            : {}),
          ...(resolvedTaskIds.taskVersionId
            ? { taskVersionId: resolvedTaskIds.taskVersionId }
            : {}),
        });
      }

      hasDirtyChangesRef.current = false;
      setSyncState('saved');
      return subId;
    } catch {
      setSyncState('error');
      return backendSubmissionId;
    }
  }, [
    isReadOnly,
    backendSubmissionId,
    sprintId,
    roleTitle,
    trackLabel,
    files,
    approachExplanation,
    elapsedSeconds,
    completedDeliverablesCount,
    deliverables.length,
    uxCanvas,
    resolvedTaskIds.taskId,
    resolvedTaskIds.taskVersionId,
  ]);

  // Debounced autosave to backend on candidate edits
  useEffect(() => {
    if (isReadOnly || !hasDirtyChangesRef.current) return;
    const handle = window.setTimeout(() => {
      void syncDraftToBackend();
    }, 1800);
    return () => window.clearTimeout(handle);
  }, [files, approachExplanation, uxCanvas, isReadOnly, syncDraftToBackend]);

  const handleRunCode = useCallback(() => {
    setIsRunningCode(true);
    const result = runCodeChecks(files, isUxTrack, uxCanvas);
    setRunResult(result);
    setIsRunningCode(false);
  }, [files, isUxTrack, uxCanvas]);

  const submitSprint = useCallback(
    async (reason: 'manual' | 'timeout') => {
      if (isReadOnly || isSubmitting) return;
      setIsSubmitting(true);

      const timestamp = Date.now();
      const submittedAt = new Date().toISOString();
      const normalizedCanvas = normalizeUxCanvas(uxCanvas);
      const syncedId = await syncDraftToBackend();

      let finalizedSubmissionId =
        syncedId || existingDraft?.submissionId || `sub-${timestamp}`;
      const reportId = existingDraft?.reportId || `report-${timestamp}`;

      if (syncedId) {
        try {
          const finalized = await submissionsApi.finalize(syncedId);
          finalizedSubmissionId = finalized.submissionId || syncedId;
          setBackendSubmissionId(finalizedSubmissionId);
          setIsLockedByBackend(true);
        } catch {
          // Proceed with local snapshot mirror if finalize fails
        }
      }

      const trimmedExplanation = approachExplanation.trim();
      const identity = resolveCandidateIdentity();

      const saved = writeCompletedSprintSubmission({
        submissionId: finalizedSubmissionId,
        sprintId,
        reportId,
        roleTitle,
        trackLabel,
        submittedAt,
        elapsedSeconds,
        completedDeliverables: completedDeliverablesCount,
        totalDeliverables: deliverables.length,
        files,
        approachExplanation: trimmedExplanation,
        notes: trimmedExplanation,
        uxCanvas: normalizedCanvas,
      });

      try {
        syncSprintSubmissionToAdmin({
          submissionId: finalizedSubmissionId,
          sprintId,
          jobId: resolvedTaskIds.taskId || sprintId,
          candidateId: identity.candidateId,
          candidateName: identity.candidateName,
          candidateEmail: identity.candidateEmail,
          roleTitle,
          companyName,
          trackLabel,
          submittedAt,
          elapsedSeconds,
          completedDeliverables: completedDeliverablesCount,
          totalDeliverables: deliverables.length,
          approachExplanation: trimmedExplanation,
          notes: trimmedExplanation,
          files: files.map((file) => ({
            name: file.name,
            path: file.name,
          })),
          profile: {
            email: identity.candidateEmail,
            location: locationText || undefined,
            roleTrack: trackLabel,
          },
        });
      } catch (err) {
        console.warn('[workspace] syncSprintSubmissionToAdmin failed:', err);
      }

      hasDirtyChangesRef.current = false;
      const resolvedReportId = saved?.reportId ?? reportId;

      try {
        sessionStorage.setItem('vettedsprint_latest_report_id', resolvedReportId);
        sessionStorage.setItem('vettedsprint_sprint_submitted', 'true');
        sessionStorage.setItem('vettedsprint_submitted_sprint_id', sprintId);
        sessionStorage.removeItem('vettedsprint_started_assessment');
      } catch {
        // ignore storage errors
      }

      setStatusMessage(
        reason === 'timeout'
          ? `Time elapsed — sprint auto-submitted (${completedDeliverablesCount}/${deliverables.length} deliverables).`
          : `Submitted ${resolvedReportId}. Opening report...`,
      );
      setIsSubmitting(false);
      navigate(`/candidate/reports/${encodeURIComponent(resolvedReportId)}`, {
        state: {
          section: 'feedback-report',
          activeTab: 'feedback-report',
          submission: saved,
        },
      });
    },
    [
      isReadOnly,
      isSubmitting,
      uxCanvas,
      syncDraftToBackend,
      existingDraft,
      sprintId,
      roleTitle,
      companyName,
      locationText,
      trackLabel,
      elapsedSeconds,
      completedDeliverablesCount,
      deliverables.length,
      files,
      approachExplanation,
      resolvedTaskIds.taskId,
      navigate,
    ],
  );

  useEffect(() => {
    if (isReadOnly || autoSubmittedRef.current) return;
    if (elapsedSeconds >= targetSeconds) {
      autoSubmittedRef.current = true;
      setRunResult(runCodeChecks(files, isUxTrack, uxCanvas));
      void submitSprint('timeout');
    }
  }, [
    elapsedSeconds,
    targetSeconds,
    isReadOnly,
    files,
    isUxTrack,
    uxCanvas,
    submitSprint,
  ]);

  function handleUpdateFileContent(content: string) {
    if (isReadOnly) return;
    hasDirtyChangesRef.current = true;
    setFiles((prev) =>
      prev.map((file, idx) =>
        idx === safeActiveIndex ? { ...file, content } : file,
      ),
    );
  }

  function handleSelectArtboardState(stateId: UxArtboardStateId) {
    setUxCanvas((prev) => ({
      ...normalizeUxCanvas(prev),
      activeStateId: stateId,
    }));
  }

  function handleUpdateScreenField(
    field: 'title' | 'helper' | 'ctaLabel' | 'secondaryLabel',
    value: string,
  ) {
    if (isReadOnly) return;
    hasDirtyChangesRef.current = true;
    setUxCanvas((prev) => {
      const normalized = normalizeUxCanvas(prev);
      const currentId = normalized.activeStateId;
      return {
        ...normalized,
        screens: {
          ...normalized.screens,
          [currentId]: {
            ...normalized.screens[currentId],
            [field]: value,
            id: currentId,
          },
        },
      };
    });
  }

  function handleToggleCheck(key: keyof UxCanvasSubmission['checks']) {
    if (isReadOnly) return;
    hasDirtyChangesRef.current = true;
    setUxCanvas((prev) => {
      const normalized = normalizeUxCanvas(prev);
      return {
        ...normalized,
        checks: {
          ...normalized.checks,
          [key]: !normalized.checks[key],
        },
      };
    });
  }

  const remainingSeconds = Math.max(0, targetSeconds - elapsedSeconds);
  const formattedRemaining = useMemo(() => {
    const mins = Math.floor(remainingSeconds / 60);
    const secs = remainingSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [remainingSeconds]);

  const hasBriefSections =
    Boolean(objectiveText) ||
    instructions.length > 0 ||
    apiIntegrationItems.length > 0;

  const sidebarBody = (
    <div className="flex h-full w-full min-w-0 flex-col bg-white">
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <BrandLogo to="/" className="h-7 w-auto shrink-0" />
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close workspace navigation"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Workspace routes" className="mt-4 space-y-1">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              navigate('/candidate/dashboard');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Layers className="h-4 w-4 shrink-0 text-slate-500" />
            <span className="truncate">Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              navigate('/candidate/openings');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Building2 className="h-4 w-4 shrink-0 text-slate-500" />
            <span className="truncate">Openings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              navigate('/candidate/assessments');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-slate-500" />
            <span className="truncate">Assessments</span>
          </button>
          <div className="flex w-full items-center gap-2.5 rounded-lg bg-[#DCECE9] px-3 py-2 text-xs font-semibold text-[#0B7B71]">
            <Code2 className="h-4 w-4 shrink-0" />
            <span className="truncate">Sprint workspace</span>
          </div>
        </nav>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#F3F7F6] text-[#0F172A]">
      {/* Fixed desktop sidebar */}
      <aside className="hidden w-56 overflow-x-hidden border-r border-slate-200/80 lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:flex-col">
        {sidebarBody}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] overflow-x-hidden shadow-xl">
            {sidebarBody}
          </aside>
        </div>
      )}

      {/* Main content shell */}
      <div className="flex w-full min-w-0 flex-1 flex-col overflow-x-hidden lg:pl-56">
        <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open workspace navigation"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              <Layers className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/candidate/openings')}
              className="hidden items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F172A] sm:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Openings</span>
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#0F172A]">
                {roleTitle}
              </p>
              <p className="truncate text-[10px] text-slate-500">
                {companyName}
                {locationText ? ` · ${locationText}` : ''}
                {` · ${trackLabel}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isReadOnly && (
              <span className="hidden text-[11px] font-medium text-slate-500 md:inline">
                {syncState === 'saving'
                  ? 'Saving draft...'
                  : syncState === 'saved'
                    ? 'Draft synced'
                    : syncState === 'error'
                      ? 'Offline draft'
                      : ''}
              </span>
            )}

            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-3 py-1.5 text-xs font-semibold text-slate-700">
              <Clock className="h-3.5 w-3.5 text-[#0B7B71]" />
              <span className="font-mono">{formattedRemaining} left</span>
            </div>

            {!isReadOnly && (
              <>
                <button
                  type="button"
                  disabled={isRunningCode}
                  onClick={handleRunCode}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 text-[#0B7B71]" />
                  <span>{isRunningCode ? 'Running...' : 'Run code'}</span>
                </button>

                <button
                  type="button"
                  disabled={!allDeliverablesComplete || isSubmitting}
                  title={
                    allDeliverablesComplete
                      ? 'Submit completed sprint'
                      : 'Complete all deliverables before submitting'
                  }
                  onClick={() => void submitSprint('manual')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isSubmitting ? 'Submitting...' : 'Submit sprint'}</span>
                </button>
              </>
            )}
          </div>
        </header>

        <main className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
          <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-5 lg:col-span-12">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
                    <Building2 className="h-3 w-3" />
                    {companyName}
                  </span>
                  {locationText && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      <MapPin className="h-3 w-3" />
                      {locationText}
                    </span>
                  )}
                  {workTypeText && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {workTypeText}
                    </span>
                  )}
                  {compensationText && (
                    <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1F53C4]">
                      {compensationText}
                    </span>
                  )}
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {trackLabel}
                  </span>
                </div>

                <h1 className="mt-2 text-lg font-bold text-[#0F172A]">
                  {roleTitle}
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {summaryText}
                </p>
              </div>

              <div className="flex flex-col items-start gap-2 sm:items-end">
                <p className="text-[11px] font-medium text-slate-500">
                  {allDeliverablesComplete
                    ? 'All deliverables verified — ready to submit.'
                    : 'Submit unlocks once all deliverables are verified (or auto-submits at 00:00).'}
                </p>
                {hasBriefSections && (
                  <button
                    type="button"
                    onClick={() => setShowBriefDetails((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <span>
                      {showBriefDetails
                        ? 'Hide brief details'
                        : 'Show brief details'}
                    </span>
                    {showBriefDetails ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {showBriefDetails && hasBriefSections && (
              <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                {objectiveText && (
                  <div className="rounded-lg bg-[#F8FAFC] px-3.5 py-2.5">
                    <h2 className="text-xs font-bold text-[#0F172A]">
                      Objective
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      {objectiveText}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {instructions.length > 0 && (
                    <div className="min-w-0">
                      <h2 className="text-xs font-bold text-[#0F172A]">
                        Sprint instructions
                      </h2>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                        {instructions.map((step, idx) => (
                          <li
                            key={`inst-${idx}`}
                            className="flex items-start gap-2"
                          >
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0B7B71]" />
                            <span className="min-w-0">{step}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {apiIntegrationItems.length > 0 && (
                    <div className="min-w-0">
                      <h2 className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <Plug className="h-3.5 w-3.5 text-[#1F53C4]" />
                        <span>API Integration</span>
                      </h2>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                        {apiIntegrationItems.map((item, idx) => (
                          <li
                            key={`api-${idx}`}
                            className="flex items-start gap-2"
                          >
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1F53C4]" />
                            <span className="min-w-0">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-[#0B7B71]/25 bg-[#E6F4F2] px-4 py-2.5 text-xs font-medium text-[#09645C] lg:col-span-12">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="min-w-0">{statusMessage}</span>
            </div>
          )}

          <section className="min-w-0 space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-slate-200/80 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                  <FileCode2 className="h-4 w-4 text-[#0B7B71]" />
                  <span>Code &amp; deliverable files</span>
                </div>
                <div className="flex max-w-full gap-1.5 overflow-x-auto pb-1">
                  {files.map((file, idx) => {
                    const tabLabel = deliverables[idx] || file.name;
                    return (
                      <button
                        key={`${file.name}-${idx}`}
                        type="button"
                        onClick={() => setActiveFileIndex(idx)}
                        className={`shrink-0 rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                          idx === safeActiveIndex
                            ? 'bg-[#0B7B71] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {tabLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <textarea
                rows={12}
                readOnly={isReadOnly}
                value={activeFile.content}
                placeholder="Write your codes here..."
                onChange={(e) => handleUpdateFileContent(e.target.value)}
                className="mt-3 block w-full min-w-0 rounded-lg border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-[#0B7B71] focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                  <Terminal className="h-4 w-4 text-[#0B7B71]" />
                  <span>Test &amp; bug runner output</span>
                </div>
                {runResult && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      runResult.ok
                        ? 'bg-[#E6F4F2] text-[#09645C]'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {runResult.checksPassed}/{runResult.checksTotal} checks
                    passed · {runResult.ranAt}
                  </span>
                )}
              </div>

              {!runResult ? (
                <p className="mt-2.5 text-xs text-slate-500">
                  Click <strong>Run code</strong> to compile your files and check
                  for syntax, runtime, or rate-limiter bugs.
                </p>
              ) : (
                <div className="mt-3 space-y-1.5 overflow-x-auto rounded-lg bg-slate-950 p-3.5 font-mono text-[11px] text-slate-100">
                  {runResult.logs.map((line, i) => (
                    <p key={`log-${i}`} className="text-emerald-300">
                      {line}
                    </p>
                  ))}
                  {runResult.errors.map((err, i) => (
                    <p
                      key={`err-${i}`}
                      className="flex items-start gap-1.5 text-rose-300"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{err}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                  <Code2 className="h-4 w-4 text-[#1F53C4]" />
                  <span>Explanation of approach</span>
                </div>
                <span className="text-[11px] text-slate-500">
                  {approachExplanation.trim().length}/25 min chars
                </span>
              </div>
              <textarea
                rows={4}
                readOnly={isReadOnly}
                value={approachExplanation}
                onChange={(e) => {
                  hasDirtyChangesRef.current = true;
                  setApproachExplanation(e.target.value);
                }}
                placeholder="Document tradeoffs, edge cases, recovery flows, and testing notes (at least 25 characters)..."
                className="mt-3 block w-full min-w-0 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:bg-white focus:outline-none"
              />
            </div>
          </section>

          <section className="min-w-0 space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-slate-200/80 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Deliverables progress (auto-verified)
                </h2>
                <span className="text-xs font-semibold text-[#0B7B71]">
                  {completedDeliverablesCount}/{deliverables.length}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {deliverables.map((label, index) => {
                  const checked = Boolean(deliverableStatus[index]);
                  return (
                    <div
                      key={label}
                      className="flex w-full items-center gap-2.5 rounded-lg bg-[#F8FAFC] px-3 py-2 text-left text-xs text-slate-700"
                    >
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          checked ? 'text-[#0B7B71]' : 'text-slate-300'
                        }`}
                      />
                      <span
                        className={`min-w-0 ${
                          checked ? 'font-semibold text-[#0F172A]' : ''
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {isUxTrack && (
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                    <Layers className="h-4 w-4 text-[#1F53C4]" />
                    <span>UX state artboards</span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {activeScreen.stepBadge}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {UX_ARTBOARD_STATES.map((stateId) => {
                    const isActive = uxCanvas.activeStateId === stateId;
                    return (
                      <button
                        key={stateId}
                        type="button"
                        onClick={() => handleSelectArtboardState(stateId)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${
                          isActive
                            ? 'bg-[#1F53C4] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {stateId}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5 rounded-lg border border-slate-200/80 bg-[#F8FAFC] p-3">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500">
                      Artboard title
                    </label>
                    <input
                      type="text"
                      readOnly={isReadOnly}
                      value={activeScreen.title}
                      onChange={(e) =>
                        handleUpdateScreenField('title', e.target.value)
                      }
                      placeholder={`${activeScreen.label} headline`}
                      className="mt-1 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500">
                      Helper / recovery copy
                    </label>
                    <textarea
                      rows={2}
                      readOnly={isReadOnly}
                      value={activeScreen.helper}
                      onChange={(e) =>
                        handleUpdateScreenField('helper', e.target.value)
                      }
                      placeholder="Describe user guidance or retry behavior..."
                      className="mt-1 block w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label className="block text-[10px] font-semibold text-slate-500">
                        Primary CTA label
                      </label>
                      <input
                        type="text"
                        readOnly={isReadOnly}
                        value={activeScreen.ctaLabel}
                        onChange={(e) =>
                          handleUpdateScreenField('ctaLabel', e.target.value)
                        }
                        placeholder="Primary action"
                        className="mt-1 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[10px] font-semibold text-slate-500">
                        Secondary CTA label
                      </label>
                      <input
                        type="text"
                        readOnly={isReadOnly}
                        value={activeScreen.secondaryLabel}
                        onChange={(e) =>
                          handleUpdateScreenField(
                            'secondaryLabel',
                            e.target.value,
                          )
                        }
                        placeholder="Secondary action"
                        className="mt-1 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-[#0B7B71]" />
                      <span>UX verification checks</span>
                    </span>
                    <span className="text-[11px] font-semibold text-[#0B7B71]">
                      {checkedUxCount}/3
                    </span>
                  </div>

                  {(
                    [
                      ['preserveState', 'Preserve state across retries'],
                      ['recoveryCta', 'Error recovery CTA present'],
                      ['a11yContrast', 'Accessibility contrast verified'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs text-slate-700"
                    >
                      <span className="min-w-0">{label}</span>
                      <input
                        type="checkbox"
                        disabled={isReadOnly}
                        checked={uxCanvas.checks[key]}
                        onChange={() => handleToggleCheck(key)}
                        className="h-4 w-4 shrink-0 accent-[#0B7B71]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

export default SprintWorkspacePage;