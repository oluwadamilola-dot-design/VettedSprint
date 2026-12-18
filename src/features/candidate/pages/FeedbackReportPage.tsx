import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  LayoutGrid,
  Briefcase,
  ClipboardCheck,
  Code2,
  FileText,
  User,
  LogOut,
  CheckCircle2,
  Download,
  ThumbsUp,
  TrendingUp,
  Sparkles,
  Play,
  FileCode2,
  Layers,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import {
  readAllSprintSubmissions,
  SUBMISSIONS_UPDATED_EVENT,
  type SprintSubmissionRecord,
  type SubmittedFileSnapshot,
  type UxArtboardSnapshot,
  type UxArtboardStateId,
} from '../../../utils/sprintSubmissions';

type CandidateNavSection =
  | 'dashboard'
  | 'job-openings'
  | 'assessments'
  | 'workspace'
  | 'feedback-report'
  | 'profile';

interface CriterionScore {
  label: string;
  score: number;
  maxScore: number;
  note: string;
  barColor: 'teal' | 'blue';
}

interface UxCanvasChecks {
  preserveState: boolean;
  recoveryCta: boolean;
  a11yContrast: boolean;
}

interface FeedbackReportRecord {
  id: string;
  submissionId: string;
  sprintId: string;
  dropdownLabel: string;
  overallScore: number;
  badgeText: string;
  title: string;
  metaSummary: string;
  criteriaCountLabel: string;
  criteria: CriterionScore[];
  strengths: string;
  improvements: string;
  submissionMethod: string;
  submissionDetail: string;
  sessionChecks: string[];
  submittedExplanation: string;
  files: SubmittedFileSnapshot[];
  uxChecks: UxCanvasChecks;
  uxScreens: Array<{
    id: UxArtboardStateId;
    label: string;
    title: string;
    helper: string;
    ctaLabel: string;
    secondaryLabel: string;
    tone: UxArtboardSnapshot['tone'];
  }>;
}

interface ReportLocationState {
  section?: CandidateNavSection;
  activeTab?: CandidateNavSection;
  submission?: SprintSubmissionRecord;
}

const UX_STATE_ORDER: UxArtboardStateId[] = [
  'empty',
  'uploading',
  'error',
  'verified',
];

const NAV_ITEMS: {
  section: CandidateNavSection;
  label: string;
  to: string;
  icon: typeof LayoutGrid;
}[] = [
  { section: 'dashboard', label: 'Dashboard', to: '/candidate/dashboard', icon: LayoutGrid },
  { section: 'job-openings', label: 'Job openings', to: '/candidate/openings', icon: Briefcase },
  { section: 'assessments', label: 'Assessments', to: '/candidate/assessments', icon: ClipboardCheck },
  { section: 'workspace', label: 'Workspace', to: '/candidate/workspace', icon: Code2 },
  { section: 'feedback-report', label: 'Feedback Report', to: '/candidate/reports', icon: FileText },
  { section: 'profile', label: 'Profile', to: '/candidate/profile', icon: User },
];

function formatDurationMinutes(elapsedSeconds: number): string {
  const mins = Math.max(1, Math.round((elapsedSeconds || 0) / 60));
  return `${mins} min`;
}

function buildReportFromSubmission(
  record: SprintSubmissionRecord,
): FeedbackReportRecord {
  const total = Math.max(1, record.totalDeliverables || 1);
  const completed = Math.min(
    total,
    Math.max(0, record.completedDeliverables || 0),
  );
  const overallScore = Math.round((completed / total) * 100);
  const submittedDate = new Date(record.submittedAt).toLocaleDateString();

  const uxChecks: UxCanvasChecks = {
    preserveState: Boolean(record.uxCanvas?.checks?.preserveState),
    recoveryCta: Boolean(record.uxCanvas?.checks?.recoveryCta),
    a11yContrast: Boolean(record.uxCanvas?.checks?.a11yContrast),
  };

  const checkedCount = [
    uxChecks.preserveState,
    uxChecks.recoveryCta,
    uxChecks.a11yContrast,
  ].filter(Boolean).length;

  const uxScreens = record.uxCanvas
    ? UX_STATE_ORDER.map((id) => record.uxCanvas?.screens?.[id])
        .filter((screen): screen is UxArtboardSnapshot => Boolean(screen))
        .filter(
          (screen) =>
            screen.title.trim().length > 0 ||
            screen.helper.trim().length > 0 ||
            screen.ctaLabel.trim().length > 0,
        )
        .map((screen) => ({
          id: screen.id,
          label: screen.label,
          title: screen.title,
          helper: screen.helper,
          ctaLabel: screen.ctaLabel,
          secondaryLabel: screen.secondaryLabel,
          tone: screen.tone,
        }))
    : [];

  const sessionChecks = [
    `Captured ${record.files.length} file snapshot${record.files.length === 1 ? '' : 's'}`,
    `Completed ${completed} of ${total} listed deliverables`,
  ];
  if (uxScreens.length > 0 || record.uxCanvas) {
    sessionChecks.push(
      `Recorded ${uxScreens.length} UX artboard state${uxScreens.length === 1 ? '' : 's'}`,
    );
    sessionChecks.push(`UX checks: ${checkedCount}/3 verified`);
  }

  return {
    id: record.reportId,
    submissionId: record.submissionId,
    sprintId: record.sprintId,
    dropdownLabel: `${record.roleTitle} (${overallScore}/100)`,
    overallScore,
    badgeText:
      overallScore >= 70 ? 'Platform-verified sprint' : 'Submitted sprint',
    title: `${record.roleTitle} — Assessment Report`,
    metaSummary: `${record.trackLabel} · ${formatDurationMinutes(record.elapsedSeconds)} · Submitted ${submittedDate}`,
    criteriaCountLabel: '1 scored criterion',
    criteria: [
      {
        label: 'Deliverables Completed',
        score: overallScore,
        maxScore: 100,
        note: `${completed} of ${total} deliverables completed in workspace`,
        barColor: overallScore >= 85 ? 'teal' : 'blue',
      },
    ],
    strengths:
      completed === total
        ? 'Completed all requested deliverables and submitted a structured workspace snapshot.'
        : `Completed ${completed} of ${total} deliverables within the sprint window.`,
    improvements:
      completed < total
        ? 'Finish remaining deliverables and add edge-case notes before final submission.'
        : 'Continue documenting error recovery, edge cases, and rollout tradeoffs.',
    submissionMethod: 'VettedSprint Workspace',
    submissionDetail: `Submission ${record.submissionId} persisted with ${record.files.length} file snapshot(s).`,
    sessionChecks,
    submittedExplanation:
      record.approachExplanation?.trim() ||
      record.notes?.trim() ||
      'No written explanation was attached to this submission.',
    files: record.files ?? [],
    uxChecks,
    uxScreens,
  };
}

export function FeedbackReportPage() {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as ReportLocationState | null) ?? null;

  const [submissions, setSubmissions] = useState<SprintSubmissionRecord[]>(() =>
    readAllSprintSubmissions(),
  );

  useEffect(() => {
    const refresh = () => setSubmissions(readAllSprintSubmissions());
    window.addEventListener('storage', refresh);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, refresh);
    };
  }, []);

  const feedbackReports = useMemo<Record<string, FeedbackReportRecord>>(() => {
    const map: Record<string, FeedbackReportRecord> = {};
    const source = [...submissions];
    if (
      locationState?.submission &&
      !source.some(
        (item) => item.reportId === locationState.submission?.reportId,
      )
    ) {
      source.unshift(locationState.submission);
    }

    for (const sub of source) {
      const built = buildReportFromSubmission(sub);
      map[built.id] = built;
      map[sub.submissionId] = built;
    }
    return map;
  }, [submissions, locationState?.submission]);

  const reportList = useMemo<FeedbackReportRecord[]>(() => {
    const unique = new Map<string, FeedbackReportRecord>();
    for (const entry of Object.values(feedbackReports)) {
      unique.set(entry.id, entry);
    }
    return Array.from(unique.values());
  }, [feedbackReports]);

  const storedAuth = useMemo(() => {
    try {
      const raw = localStorage.getItem('vettedsprint_auth');
      return raw
        ? (JSON.parse(raw) as {
            name?: string;
            track?: string;
            location?: string;
          })
        : null;
    } catch {
      return null;
    }
  }, []);

  const candidateName = storedAuth?.name || 'Amara Okafor';
  const candidateTrack = (storedAuth?.track || 'Backend Engineering').split(' ')[0];
  const candidateCity = (storedAuth?.location || 'Lagos, Nigeria').split(',')[0];

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (reportId && feedbackReports[reportId]) {
      return feedbackReports[reportId].id;
    }
    if (locationState?.submission?.reportId) {
      return locationState.submission.reportId;
    }
    return reportList[0]?.id ?? '';
  });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (reportId && feedbackReports[reportId]) {
      setSelectedId(feedbackReports[reportId].id);
      return;
    }
    if (locationState?.submission?.reportId) {
      setSelectedId(locationState.submission.reportId);
      return;
    }
    if (!selectedId && reportList[0]) {
      setSelectedId(reportList[0].id);
    }
  }, [reportId, feedbackReports, locationState?.submission?.reportId, reportList, selectedId]);

  const report = useMemo(
    () => (selectedId ? feedbackReports[selectedId] ?? null : null),
    [selectedId, feedbackReports],
  );

  const sessionSprintState = useMemo(() => {
    if (typeof window === 'undefined') {
      return { started: false, sprintId: '' };
    }
    try {
      const started =
        sessionStorage.getItem('vettedsprint_started_assessment') === 'true';
      const sprintId =
        sessionStorage.getItem('vettedsprint_active_sprint_id')?.trim() || '';
      return { started: started && Boolean(sprintId), sprintId };
    } catch {
      return { started: false, sprintId: '' };
    }
  }, []);

  const resolvedNavItems = useMemo(
    () =>
      NAV_ITEMS.map((item) => {
        if (item.section === 'workspace') {
          return {
            ...item,
            to: sessionSprintState.started
              ? `/candidate/workspace/${sessionSprintState.sprintId}`
              : '/candidate/openings',
          };
        }
        if (item.section === 'feedback-report' && report) {
          return { ...item, to: `/candidate/reports/${report.id}` };
        }
        return item;
      }),
    [sessionSprintState, report],
  );

  function goToSection(section: CandidateNavSection, targetTo: string) {
    if (section === 'workspace') {
      let isStarted = false;
      let startedSprintId = '';
      if (typeof window !== 'undefined') {
        try {
          isStarted =
            sessionStorage.getItem('vettedsprint_started_assessment') === 'true';
          startedSprintId =
            sessionStorage.getItem('vettedsprint_active_sprint_id')?.trim() ||
            '';
        } catch {
          isStarted = false;
        }
      }

      if (!isStarted || !startedSprintId) {
        navigate('/candidate/openings', {
          state: {
            section: 'job-openings',
            activeTab: 'job-openings',
            workspaceBlockedNotice:
              'You have not started an assessment yet. Select a role in Job openings and click "Begin assessment" to open the workspace.',
          },
        });
        return;
      }

      navigate(`/candidate/workspace/${startedSprintId}`, {
        state: { section: 'workspace', activeTab: 'workspace' },
      });
      return;
    }

    navigate(targetTo, { state: { section, activeTab: section } });
  }

  function handleSelectReport(nextId: string) {
    setSelectedId(nextId);
    if (nextId && feedbackReports[nextId]) {
      navigate(`/candidate/reports/${encodeURIComponent(nextId)}`, {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    } else {
      navigate('/candidate/reports', {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    }
  }

  function handleDownloadSummary() {
    if (!report) return;

    const checkedCount = [
      report.uxChecks.preserveState,
      report.uxChecks.recoveryCta,
      report.uxChecks.a11yContrast,
    ].filter(Boolean).length;

    const content = [
      report.title,
      `Score: ${report.overallScore}/100 (${report.badgeText})`,
      report.metaSummary,
      '',
      ...report.criteria.map(
        (c) => `${c.label}: ${c.score}/${c.maxScore} - ${c.note}`,
      ),
      '',
      `Strengths: ${report.strengths}`,
      `Next improvements: ${report.improvements}`,
      `UX checks (${checkedCount}/3): preserveState=${report.uxChecks.preserveState}, recoveryCta=${report.uxChecks.recoveryCta}, a11yContrast=${report.uxChecks.a11yContrast}`,
      `Submitted explanation: ${report.submittedExplanation}`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.id}-feedback-summary.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`Downloaded summary for ${report.title}.`);
  }

  function handleSignOut() {
    try {
      sessionStorage.removeItem('vettedsprint_started_assessment');
      sessionStorage.removeItem('vettedsprint_active_sprint_id');
      sessionStorage.removeItem('vettedsprint_workspace_readonly');
      sessionStorage.removeItem('vettedsprint_viewed_submission_id');
      localStorage.removeItem('vettedsprint_auth');
    } catch {
      // ignore storage errors
    }
    navigate('/login');
  }

  const scoreDeg = report
    ? Math.max(0, Math.min(100, report.overallScore)) * 3.6
    : 0;

  return (
    <div className="flex min-h-screen bg-[#F3F7F6] font-sans text-[#0F172A]">
      <aside className="flex w-52 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white px-3.5 py-5">
        <div>
          <div className="flex items-center px-3">
            <BrandLogo to="/" className="h-7 w-auto shrink-0" />
          </div>

          <nav className="mt-7 space-y-1" aria-label="Candidate navigation">
            {resolvedNavItems.map((item) => {
              const Icon = item.icon;
              const isCurrent = item.section === 'feedback-report';
              const isWorkspaceLocked =
                item.section === 'workspace' && !sessionSprintState.started;

              return (
                <button
                  key={item.section}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  aria-disabled={isWorkspaceLocked || undefined}
                  onClick={() => goToSection(item.section, item.to)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                    isCurrent
                      ? 'bg-[#DFF2EE] font-semibold text-[#0B7B71]'
                      : isWorkspaceLocked
                        ? 'font-medium text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                        : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${
                        isCurrent
                          ? 'text-[#0B7B71]'
                          : isWorkspaceLocked
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {isWorkspaceLocked && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                      Locked
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="px-2 pb-3">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#0B7B71]" />
              <p className="truncate text-xs font-semibold text-[#0F172A]">
                {candidateName}
              </p>
            </div>
            <p className="mt-0.5 pl-4 text-[11px] text-slate-400">
              {candidateTrack} · {candidateCity}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#EBF5F3] px-3 py-2 text-xs font-semibold text-[#0B7B71] transition-colors hover:bg-[#D8ECE8]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-6 py-7 lg:px-10">
        <div className="mx-auto max-w-5xl space-y-5">
          {notice && (
            <div className="flex items-center justify-between rounded-xl border border-[#0B7B71]/25 bg-[#E6F4F2] px-4 py-2.5 text-xs text-[#09645C]">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0B7B71]" />
                <span>{notice}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-col justify-between gap-2.5 text-xs sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <button
                type="button"
                onClick={() => goToSection('job-openings', '/candidate/openings')}
                className="hover:text-[#0F172A]"
              >
                Openings
              </button>
              <span>→</span>
              <button
                type="button"
                onClick={() =>
                  goToSection(
                    'workspace',
                    sessionSprintState.started
                      ? `/candidate/workspace/${sessionSprintState.sprintId}`
                      : '/candidate/openings',
                  )
                }
                className="hover:text-[#0F172A]"
              >
                Sprint
              </button>
              <span>→</span>
              <button
                type="button"
                onClick={() => goToSection('assessments', '/candidate/assessments')}
                className="hover:text-[#0F172A]"
              >
                Submitted
              </button>
              <span>→</span>
              <span className="font-semibold text-[#0F172A]">
                Feedback Report
              </span>
            </div>

            {reportList.length > 0 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="report-switcher"
                  className="text-[11px] text-slate-400"
                >
                  Previous reports:
                </label>
                <select
                  id="report-switcher"
                  value={report?.id ?? ''}
                  onChange={(e) => handleSelectReport(e.target.value)}
                  className="rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-[11px] font-medium text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                >
                  {reportList.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.dropdownLabel}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {report ? (
            <>
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:px-6">
                <div className="flex items-center gap-4">
                  <div
                    className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
                    style={{
                      background: `conic-gradient(#0B7B71 ${scoreDeg}deg, #E2E8F0 0deg)`,
                    }}
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white">
                      <span className="text-xs font-extrabold text-[#0B7B71]">
                        {report.overallScore}/100
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#DFF2EE] px-2.5 py-0.5 text-[10px] font-bold text-[#0B7B71]">
                      <CheckCircle2 className="h-3 w-3" />
                      {report.badgeText}
                    </span>
                    <h1 className="mt-1.5 text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
                      {report.title}
                    </h1>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {report.metaSummary}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadSummary}
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download feedback summary</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-5 lg:col-span-7">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#0F172A]">
                        Skills assessed &amp; criterion scores
                      </h2>
                      <span className="text-[11px] text-slate-400">
                        {report.criteriaCountLabel}
                      </span>
                    </div>

                    <div className="mt-5 space-y-4">
                      {report.criteria.map((c) => (
                        <div key={c.label}>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#0F172A]">
                              {c.label}
                            </span>
                            <span
                              className={`font-bold ${
                                c.barColor === 'blue'
                                  ? 'text-[#1F53C4]'
                                  : 'text-[#0B7B71]'
                              }`}
                            >
                              {c.score} / {c.maxScore}
                            </span>
                          </div>

                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                c.barColor === 'blue'
                                  ? 'bg-[#1F53C4]'
                                  : 'bg-[#0B7B71]'
                              }`}
                              style={{ width: `${c.score}%` }}
                            />
                          </div>

                          <p className="mt-1.5 text-xs text-slate-500">{c.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                        <ThumbsUp className="h-3.5 w-3.5 text-[#0B7B71]" />
                        <span>Strengths</span>
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                        {report.strengths}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                        <TrendingUp className="h-3.5 w-3.5 text-[#1F53C4]" />
                        <span>Next improvements</span>
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                        {report.improvements}
                      </p>
                    </div>
                  </div>

                  {report.files.length > 0 && (
                    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                        <FileCode2 className="h-4 w-4 text-[#0B7B71]" />
                        <span>Submitted files</span>
                      </div>
                      <div className="mt-3 space-y-3">
                        {report.files.map((file) => (
                          <div
                            key={file.name}
                            className="overflow-hidden rounded-lg border border-slate-200/80 bg-slate-50"
                          >
                            <div className="flex items-center justify-between border-b border-slate-200/70 bg-white px-3 py-1.5 text-[11px]">
                              <span className="font-mono font-semibold text-slate-900">
                                {file.name}
                              </span>
                              <span className="text-slate-500">
                                {file.language}
                              </span>
                            </div>
                            <pre className="max-h-52 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-800">
                              {file.content}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {report.uxScreens.length > 0 && (
                    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                          <Layers className="h-4 w-4 text-[#1F53C4]" />
                          <span>UX artboard states</span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#0B7B71]">
                          {
                            [
                              report.uxChecks.preserveState,
                              report.uxChecks.recoveryCta,
                              report.uxChecks.a11yContrast,
                            ].filter(Boolean).length
                          }
                          /3 UX checks passed
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {(
                          [
                            ['preserveState', 'Preserve state'],
                            ['recoveryCta', 'Recovery CTA'],
                            ['a11yContrast', 'A11y contrast'],
                          ] as const
                        ).map(([key, label]) => {
                          const passed = report.uxChecks[key];
                          return (
                            <span
                              key={key}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                passed
                                  ? 'bg-[#DFF2EE] text-[#0B7B71]'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>
                                {label}: {passed ? 'Passed' : 'Unchecked'}
                              </span>
                            </span>
                          );
                        })}
                      </div>

                      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {report.uxScreens.map((screen) => (
                          <div
                            key={screen.id}
                            className="rounded-lg border border-slate-200/80 bg-[#FAFBFB] p-3.5"
                          >
                            <span className="inline-block rounded-full bg-[#DFF2EE] px-2 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                              {screen.label}
                            </span>
                            {screen.title && (
                              <p className="mt-2 text-xs font-bold text-slate-900">
                                {screen.title}
                              </p>
                            )}
                            {screen.helper && (
                              <p className="mt-1 text-[11px] text-slate-600">
                                {screen.helper}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-5 lg:col-span-5">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7B71]" />
                      <h2 className="text-sm font-bold leading-snug text-[#0F172A]">
                        Platform Submission &amp; Session Record
                      </h2>
                    </div>

                    <div className="mt-4">
                      <p className="text-xs font-bold text-[#0F172A]">
                        Method: {report.submissionMethod}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                        {report.submissionDetail}
                      </p>
                    </div>

                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs font-semibold text-[#0B7B71]">
                      {report.sessionChecks.map((check) => (
                        <li key={check} className="flex items-center gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7B71]" />
                          <span>{check}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Your submitted explanation
                    </h2>
                    <blockquote className="mt-3 text-xs leading-relaxed text-slate-500">
                      {report.submittedExplanation}
                    </blockquote>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-2xs sm:p-8">
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F7FAF9] px-6 py-12 text-center">
                <div
                  className="relative flex h-16 w-16 items-center justify-center rounded-full"
                  style={{
                    background: `conic-gradient(#0B7B71 ${scoreDeg}deg, #E2E8F0 0deg)`,
                  }}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white">
                    <span className="text-xs font-extrabold text-[#0B7B71]">
                      0/100
                    </span>
                  </div>
                </div>

                <h1 className="mt-4 text-base font-bold text-[#0F172A]">
                  No feedback report yet
                </h1>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  No assessment has been completed and verified yet. Once you submit
                  a sprint and receive assessor feedback, your detailed report will
                  appear here.
                </p>

                <button
                  type="button"
                  onClick={() => goToSection('job-openings', '/candidate/openings')}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Browse job openings</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}