import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Clock, CheckCircle2, Send } from 'lucide-react';
import {
  saveSprintSubmission,
  type SprintSubmissionRecord,
  type SubmittedFileSnapshot,
  type UxArtboardSnapshot,
  type UxArtboardStateId,
  type UxCanvasSubmission,
} from '../../../utils/sprintSubmissions';
import { getEmployerSprintDuration } from '../../../utils/sprintTimer';

interface EmployerRubricItem {
  title: string;
  weight: string;
  description: string;
}

interface EmployerPostedRole {
  id?: string;
  sprintId?: string;
  title?: string;
  company?: string;
  location?: string;
  workType?: string;
  compensation?: string;
  sprintName?: string;
  durationMinutes?: number;
  description?: string;
  objective?: string;
  apiIntegration?: string;
  roleExpectations?: string;
  deliverables?: string[];
  instructions?: string[];
  requirements?: string[];
  rubric?: EmployerRubricItem[];
}

const EMPLOYER_JOBS_BY_ID_KEY = 'vettedsprint_employer_jobs_by_id';

function readEmployerRoleById(sprintId?: string): EmployerPostedRole | null {
  if (typeof window === 'undefined' || !sprintId) return null;
  try {
    const raw = localStorage.getItem(EMPLOYER_JOBS_BY_ID_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, unknown>;
    const entry = map[sprintId];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return null;
    }
    return entry as EmployerPostedRole;
  } catch {
    return null;
  }
}

function createEmptyUxCanvas(): UxCanvasSubmission {
  const makeBlankScreen = (
    id: UxArtboardStateId,
    label: string,
    stepBadge: string,
    tone: UxArtboardSnapshot['tone'],
  ): UxArtboardSnapshot => ({
    id,
    label,
    stepBadge,
    title: '',
    helper: '',
    ctaLabel: '',
    secondaryLabel: '',
    tone,
  });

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
      empty: makeBlankScreen('empty', 'Empty', '', 'neutral'),
      uploading: makeBlankScreen('uploading', 'Uploading', '', 'info'),
      error: makeBlankScreen('error', 'Error', '', 'error'),
      verified: makeBlankScreen('verified', 'Verified', '', 'success'),
    },
  };
}

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SprintWorkspacePage() {
  const navigate = useNavigate();
  const params = useParams<{ sprintId?: string; jobId?: string }>();
  const activeSprintId = params.sprintId || params.jobId || 'default-sprint';

  const employerRole = useMemo(
    () => readEmployerRoleById(activeSprintId),
    [activeSprintId],
  );

  const initialDurationSeconds = useMemo(() => {
    const configured = getEmployerSprintDuration(activeSprintId);
    if (typeof configured === 'number' && configured > 0) {
      return configured;
    }
    if (
      typeof employerRole?.durationMinutes === 'number' &&
      employerRole.durationMinutes > 0
    ) {
      return Math.round(employerRole.durationMinutes * 60);
    }
    return 30 * 60;
  }, [activeSprintId, employerRole?.durationMinutes]);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    initialDurationSeconds,
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);

  // Blank candidate inputs — nothing pre-populated for the candidate
  const [solutionDraft, setSolutionDraft] = useState<string>('');
  const [approachExplanation, setApproachExplanation] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [uxCanvas, setUxCanvas] = useState<UxCanvasSubmission>(() =>
    createEmptyUxCanvas(),
  );

  const hasAutoSubmittedRef = useRef(false);

  const submitSprint = useMemo(() => {
    return () => {
      if (isSubmitted) return;
      setIsSubmitted(true);

      const deliverables = employerRole?.deliverables ?? [];
      const primaryFileName = deliverables[0]
        ? `${deliverables[0]
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'submission'}.txt`
        : 'submission.txt';

      const files: SubmittedFileSnapshot[] = solutionDraft.trim()
        ? [
            {
              name: primaryFileName,
              language: 'Candidate Input',
              content: solutionDraft,
            },
          ]
        : [];

      const reportId = `report-${Date.now()}`;
      const record: SprintSubmissionRecord = {
        submissionId: `sub-${Date.now()}`,
        sprintId: activeSprintId,
        reportId,
        roleTitle: employerRole?.title || 'Role Assessment',
        trackLabel: employerRole?.sprintName || 'Micro-Sprint',
        submittedAt: new Date().toISOString(),
        elapsedSeconds,
        completedDeliverables: files.length > 0 ? 1 : 0,
        totalDeliverables: Math.max(1, deliverables.length),
        files,
        notes,
        approachExplanation,
        uxCanvas,
      };

      const saved = saveSprintSubmission(record);
      navigate(`/candidate/reports/${saved.reportId}`, {
        state: { submission: saved },
      });
    };
  }, [
    isSubmitted,
    employerRole,
    solutionDraft,
    activeSprintId,
    elapsedSeconds,
    notes,
    approachExplanation,
    uxCanvas,
    navigate,
  ]);

  useEffect(() => {
    if (isSubmitted) return;

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          if (!hasAutoSubmittedRef.current) {
            hasAutoSubmittedRef.current = true;
            queueMicrotask(() => submitSprint());
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isSubmitted, submitSprint]);

  const activeScreen = uxCanvas.screens[uxCanvas.activeStateId];

  const updateActiveScreen = (
    field: keyof Omit<UxArtboardSnapshot, 'id' | 'label' | 'tone'>,
    value: string,
  ) => {
    setUxCanvas((prev) => ({
      ...prev,
      screens: {
        ...prev.screens,
        [prev.activeStateId]: {
          ...prev.screens[prev.activeStateId],
          [field]: value,
        },
      },
    }));
  };

  const deliverables = employerRole?.deliverables ?? [];
  const instructions = employerRole?.instructions ?? [];
  const requirements = employerRole?.requirements ?? [];
  const rubric = employerRole?.rubric ?? [];

  return (
    <div className="min-h-screen bg-[#F4F8F7] text-[#0F172A]">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3.5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0B7B71]">
            {employerRole?.company || 'Employer'} ·{' '}
            {employerRole?.location || 'Remote'}
            {employerRole?.workType ? ` · ${employerRole.workType}` : ''}
          </p>
          <h1 className="text-base font-bold text-slate-900">
            {employerRole?.title || 'Role Sprint'} —{' '}
            {employerRole?.sprintName || 'Micro-Sprint'}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800">
            <Clock className="h-3.5 w-3.5 text-[#0B7B71]" />
            <span>{formatSeconds(remainingSeconds)}</span>
          </div>

          <button
            type="button"
            disabled={isSubmitted}
            onClick={submitSprint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{isSubmitted ? 'Submitting...' : 'Submit sprint'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="space-y-1">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Role &amp; Sprint Brief
            </h2>
            {employerRole?.compensation && (
              <p className="text-xs font-semibold text-[#1F53C4]">
                Compensation: {employerRole.compensation}
              </p>
            )}
            {employerRole?.description && (
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                {employerRole.description}
              </p>
            )}
          </div>

          {(employerRole?.objective ||
            employerRole?.apiIntegration ||
            employerRole?.roleExpectations ||
            instructions.length > 0) && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h2 className="text-sm font-bold text-slate-900">
                Instructions
              </h2>
              {employerRole?.objective && (
                <p className="text-xs leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">
                    Objective:{' '}
                  </span>
                  {employerRole.objective}
                </p>
              )}
              {employerRole?.apiIntegration && (
                <p className="text-xs leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">
                    Integration:{' '}
                  </span>
                  {employerRole.apiIntegration}
                </p>
              )}
              {employerRole?.roleExpectations && (
                <p className="text-xs leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">
                    Role Expectations:{' '}
                  </span>
                  {employerRole.roleExpectations}
                </p>
              )}
              {instructions.length > 0 && (
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                  {instructions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {requirements.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-100 pt-4">
              <h2 className="text-sm font-bold text-slate-900">
                Requirements
              </h2>
              <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
                {requirements.map((req) => (
                  <li key={req}>{req}</li>
                ))}
              </ul>
            </div>
          )}

          {deliverables.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-100 pt-4">
              <h2 className="text-sm font-bold text-slate-900">
                Deliverables
              </h2>
              <ul className="space-y-1 text-xs text-slate-700">
                {deliverables.map((del) => (
                  <li key={del} className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7B71]" />
                    <span>{del}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {rubric.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h2 className="text-sm font-bold text-slate-900">
                Evaluation Criteria
              </h2>
              <div className="space-y-2">
                {rubric.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>{item.title}</span>
                      <span className="text-[#0B7B71]">{item.weight}</span>
                    </div>
                    {item.description && (
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {item.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Your Submission
            </h2>
            <p className="text-xs text-slate-500">
              All input fields start empty for your solution.
            </p>
          </div>

          <div>
            <label
              htmlFor="candidate-solution-input"
              className="block text-xs font-semibold text-slate-800"
            >
              Work / Solution Input
            </label>
            <textarea
              id="candidate-solution-input"
              rows={10}
              value={solutionDraft}
              onChange={(e) => setSolutionDraft(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                Screen / State Fields — {activeScreen.label}
              </span>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['empty', 'Empty'],
                    ['uploading', 'Uploading'],
                    ['error', 'Error'],
                    ['verified', 'Verified'],
                  ] as const
                ).map(([stateId, label]) => (
                  <button
                    key={stateId}
                    type="button"
                    onClick={() =>
                      setUxCanvas((prev) => ({
                        ...prev,
                        activeStateId: stateId,
                      }))
                    }
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      uxCanvas.activeStateId === stateId
                        ? 'bg-[#0B7B71] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="canvas-state-title"
                className="block text-[11px] font-medium text-slate-700"
              >
                Heading / Title
              </label>
              <input
                id="canvas-state-title"
                type="text"
                value={activeScreen.title}
                onChange={(e) => updateActiveScreen('title', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-[#0B7B71] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="canvas-state-helper"
                className="block text-[11px] font-medium text-slate-700"
              >
                Details / Helper Copy
              </label>
              <textarea
                id="canvas-state-helper"
                rows={2}
                value={activeScreen.helper}
                onChange={(e) => updateActiveScreen('helper', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-[#0B7B71] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="candidate-approach-explanation"
              className="block text-xs font-semibold text-slate-800"
            >
              Explanation of Approach
            </label>
            <textarea
              id="candidate-approach-explanation"
              rows={3}
              value={approachExplanation}
              onChange={(e) => setApproachExplanation(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="candidate-workspace-notes"
              className="block text-xs font-semibold text-slate-800"
            >
              Notes
            </label>
            <textarea
              id="candidate-workspace-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
            />
          </div>
        </section>
      </main>
    </div>
  );
}