import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  FileCode2,
  Layers,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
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

interface PublishedJobBrief {
  id: string;
  sprintId?: string;
  title?: string;
  company?: string;
  sprintName?: string;
  durationMinutes?: number;
  objective?: string;
  deliverables?: string[];
  starterResources?: { file: string; tag: string; content?: string }[];
}

const EMPLOYER_JOBS_BY_ID_KEY = 'vettedsprint_employer_jobs_by_id';

const DEFAULT_FILES: SubmittedFileSnapshot[] = [
  {
    name: 'rateLimiter.ts',
    language: 'typescript',
    content: `export interface RateLimitResult {\n  allowed: boolean;\n  remaining: number;\n  retryAfterSeconds?: number;\n}\n\nexport class TokenBucketLimiter {\n  // Implement capacity, refill, and store fallback\n}\n`,
  },
  {
    name: 'notes.md',
    language: 'markdown',
    content: '- Bucket capacity: 20 tokens\n- Fallback: MemoryStoreAdapter\n',
  },
];

function readPublishedBrief(sprintId: string): PublishedJobBrief | null {
  if (typeof window === 'undefined' || !sprintId) return null;
  try {
    const raw = localStorage.getItem(EMPLOYER_JOBS_BY_ID_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, PublishedJobBrief>;
    return map[sprintId] ?? null;
  } catch {
    return null;
  }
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

  const brief = useMemo(() => readPublishedBrief(sprintId), [sprintId]);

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

  const isReadOnly = useMemo(() => {
    try {
      return sessionStorage.getItem('vettedsprint_workspace_readonly') === 'true';
    } catch {
      return false;
    }
  }, []);

  const roleTitle =
    existingDraft?.roleTitle || brief?.title || 'Junior Backend Engineer';
  const trackLabel =
    existingDraft?.trackLabel || brief?.sprintName || 'Backend Sprint';

  const deliverables = useMemo(() => {
    if (brief?.deliverables && brief.deliverables.length > 0) {
      return brief.deliverables;
    }
    return [
      'Setup Project',
      'Core Implementation',
      'Edge-Case Handling',
      'Explanation of Approach',
    ];
  }, [brief?.deliverables]);

  const [completedDeliverables, setCompletedDeliverables] = useState<number>(
    () => existingDraft?.completedDeliverables ?? 1,
  );
  const [files, setFiles] = useState<SubmittedFileSnapshot[]>(() => {
    if (existingDraft?.files && existingDraft.files.length > 0) {
      return existingDraft.files;
    }
    if (brief?.starterResources && brief.starterResources.length > 0) {
      return brief.starterResources.map((res) => ({
        name: res.file,
        language: res.file.endsWith('.ts') ? 'typescript' : 'markdown',
        content: res.content ?? `// ${res.tag}\n`,
      }));
    }
    return DEFAULT_FILES;
  });
  const [activeFileIndex, setActiveFileIndex] = useState<number>(0);

  const [approachExplanation, setApproachExplanation] = useState<string>(
    () =>
      existingDraft?.approachExplanation ||
      existingDraft?.notes ||
      '',
  );

  const [uxCanvas, setUxCanvas] = useState<UxCanvasSubmission>(() =>
    normalizeUxCanvas(existingDraft?.uxCanvas ?? createDefaultUxCanvas()),
  );

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    () => existingDraft?.elapsedSeconds ?? 0,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isReadOnly) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isReadOnly]);

  useEffect(() => {
    if (brief?.durationMinutes && brief.durationMinutes > 0) {
      setEmployerSprintDuration(sprintId, Math.round(brief.durationMinutes * 60));
    }
  }, [brief?.durationMinutes, sprintId]);

  const targetSeconds = useMemo(
    () => getEmployerSprintDuration(sprintId) ?? 30 * 60,
    [sprintId],
  );

  const activeFile: SubmittedFileSnapshot =
    files[activeFileIndex] ??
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

  function handleUpdateFileContent(content: string) {
    if (isReadOnly) return;
    setFiles((prev) =>
      prev.map((file, idx) =>
        idx === activeFileIndex ? { ...file, content } : file,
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

  function handleSubmitSprint() {
    if (isReadOnly) return;
    const timestamp = Date.now();
    const submissionId = existingDraft?.submissionId || `sub-${timestamp}`;
    const reportId = existingDraft?.reportId || `report-${timestamp}`;
    const normalizedCanvas = normalizeUxCanvas(uxCanvas);

    const saved = writeCompletedSprintSubmission({
      submissionId,
      sprintId,
      reportId,
      roleTitle,
      trackLabel,
      submittedAt: new Date().toISOString(),
      elapsedSeconds,
      completedDeliverables: Math.min(
        deliverables.length,
        Math.max(1, completedDeliverables),
      ),
      totalDeliverables: deliverables.length,
      files,
      approachExplanation: approachExplanation.trim(),
      notes: approachExplanation.trim(),
      uxCanvas: normalizedCanvas,
    });

    try {
      sessionStorage.setItem('vettedsprint_latest_report_id', saved.reportId);
    } catch {
      // ignore storage errors
    }

    setStatusMessage(`Submitted ${saved.reportId}. Opening report...`);
    navigate(`/candidate/reports/${encodeURIComponent(saved.reportId)}`, {
      state: {
        section: 'feedback-report',
        activeTab: 'feedback-report',
        submission: saved,
      },
    });
  }

  const formattedClock = useMemo(() => {
    const mins = Math.floor(elapsedSeconds / 60);
    const secs = elapsedSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [elapsedSeconds]);

  const checkedCount = [
    uxCanvas.checks.preserveState,
    uxCanvas.checks.recoveryCta,
    uxCanvas.checks.a11yContrast,
  ].filter(Boolean).length;

  return (
    <div className="min-h-screen bg-[#F3F7F6] text-[#0F172A]">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white px-6">
        <div className="flex items-center gap-4">
          <BrandLogo to="/" className="h-7 w-auto" />
          <button
            type="button"
            onClick={() => navigate('/candidate/openings')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Openings</span>
          </button>
          <div className="hidden sm:block">
            <p className="text-xs font-bold text-[#0F172A]">{roleTitle}</p>
            <p className="text-[10px] text-slate-500">{trackLabel}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-3 py-1.5 text-xs font-semibold text-slate-700">
            <Clock className="h-3.5 w-3.5 text-[#0B7B71]" />
            <span>
              {formattedClock} / {Math.max(1, Math.round(targetSeconds / 60))}m
            </span>
          </div>

          {!isReadOnly && (
            <button
              type="button"
              onClick={handleSubmitSprint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Submit sprint</span>
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-5 px-6 py-6 lg:grid-cols-12">
        {statusMessage && (
          <div className="rounded-xl border border-[#0B7B71]/25 bg-[#E6F4F2] px-4 py-2.5 text-xs font-medium text-[#09645C] lg:col-span-12">
            {statusMessage}
          </div>
        )}

        <section className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <FileCode2 className="h-4 w-4 text-[#0B7B71]" />
                <span>Code &amp; deliverable files</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {files.map((file, idx) => (
                  <button
                    key={file.name}
                    type="button"
                    onClick={() => setActiveFileIndex(idx)}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                      idx === activeFileIndex
                        ? 'bg-[#0B7B71] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {file.name}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={12}
              readOnly={isReadOnly}
              value={activeFile.content}
              onChange={(e) => handleUpdateFileContent(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 focus:border-[#0B7B71] focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <Code2 className="h-4 w-4 text-[#1F53C4]" />
              <span>Explanation of approach</span>
            </div>
            <textarea
              rows={4}
              readOnly={isReadOnly}
              value={approachExplanation}
              onChange={(e) => setApproachExplanation(e.target.value)}
              placeholder="Document tradeoffs, edge cases, recovery flows, and testing notes..."
              className="mt-3 w-full rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:bg-white focus:outline-none"
            />
          </div>
        </section>

        <section className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F172A]">
                Deliverables progress
              </h2>
              <span className="text-xs font-semibold text-[#0B7B71]">
                {completedDeliverables}/{deliverables.length}
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {deliverables.map((label, index) => {
                const checked = index < completedDeliverables;
                return (
                  <button
                    key={label}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() =>
                      setCompletedDeliverables(checked ? index : index + 1)
                    }
                    className="flex w-full items-center gap-2.5 rounded-lg bg-[#F8FAFC] px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-100"
                  >
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        checked ? 'text-[#0B7B71]' : 'text-slate-300'
                      }`}
                    />
                    <span className={checked ? 'font-semibold text-[#0F172A]' : ''}>
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5">
            <div className="flex items-center justify-between">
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
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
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
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#0B7B71]" />
                  <span>UX verification checks</span>
                </span>
                <span className="text-[11px] font-semibold text-[#0B7B71]">
                  {checkedCount}/3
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
                  className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs text-slate-700"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    disabled={isReadOnly}
                    checked={uxCanvas.checks[key]}
                    onChange={() => handleToggleCheck(key)}
                    className="h-4 w-4 accent-[#0B7B71]"
                  />
                </label>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default SprintWorkspacePage;