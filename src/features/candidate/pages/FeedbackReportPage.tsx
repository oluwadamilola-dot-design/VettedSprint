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
  Clock,
  Download,
  ThumbsUp,
  TrendingUp,
  Sparkles,
  Play,
  FileCode2,
  Layers,
  Share2,
  Copy,
  Ban,
  X,
  Menu,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import {
  isSubmissionReportPublished,
  readAllSprintSubmissions,
  SUBMISSIONS_UPDATED_EVENT,
  type PublishedCriterionScore,
  type PublishedReportPayload,
  type SprintSubmissionRecord,
  type SubmittedFileSnapshot,
  type UxArtboardSnapshot,
  type UxArtboardStateId,
} from '../../../utils/sprintSubmissions';
import {
  reportsApi,
  type ConsolidatedResultDto,
  type ReportShareDto,
} from '../../../utils/reportsApi';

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
  taskId?: string;
  taskVersionId?: string;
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

function formatReportSubtitle(parts: Array<string | undefined>): string {
  const cleaned = parts
    .map((raw) =>
      raw
        ?.replace(/\([^)]*\)/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((s): s is string => Boolean(s));

  const kept: string[] = [];
  for (const seg of cleaned) {
    const segLower = seg.toLowerCase();
    const existingIdx = kept.findIndex((existing) => {
      const exLower = existing.toLowerCase();
      return (
        exLower === segLower ||
        exLower.includes(segLower) ||
        segLower.includes(exLower)
      );
    });
    if (existingIdx !== -1) {
      if (seg.length > kept[existingIdx].length) {
        kept[existingIdx] = seg;
      }
      continue;
    }
    kept.push(seg);
  }
  return kept.join(' · ');
}

function mergeDtoIntoSubmission(
  existing: SprintSubmissionRecord | undefined,
  dto: ConsolidatedResultDto,
): SprintSubmissionRecord {
  const isPublishedRemote =
    dto.status === 'published' ||
    dto.status === 'verified' ||
    Boolean(dto.publishedAt);
  const reportId =
    dto.reportId || existing?.reportId || `report-${dto.submissionId}`;

  const existingPublished = existing?.publishedReport;
  const existingCriteriaByLabel = new Map(
    (existingPublished?.criteria ?? []).map((item) => [item.label, item]),
  );

  const mappedCriteria: PublishedCriterionScore[] | undefined = dto.criteria
    ? dto.criteria.map((c) => {
        const rawCriterion = c as typeof c & { weight?: string | number };
        const fallbackCriterion = existingCriteriaByLabel.get(c.label);
        const maxScore = c.maxScore ?? fallbackCriterion?.maxScore ?? 100;
        const resolvedWeight =
          rawCriterion.weight !== undefined && rawCriterion.weight !== null
            ? String(rawCriterion.weight)
            : fallbackCriterion?.weight !== undefined
              ? String(fallbackCriterion.weight)
              : String(maxScore);

        return {
          label: c.label,
          score: c.score,
          maxScore,
          weight: resolvedWeight,
          note: c.note ?? fallbackCriterion?.note ?? '',
          barColor:
            c.barColor === 'blue' || c.barColor === 'teal'
              ? c.barColor
              : c.score >= 85
                ? 'teal'
                : 'blue',
        };
      })
    : existingPublished?.criteria;

  const mergedPublished: PublishedReportPayload | undefined = isPublishedRemote
    ? {
        ...existingPublished,
        published: true,
        overallScore:
          dto.overallScore ?? existingPublished?.overallScore ?? 0,
        badgeText: existingPublished?.badgeText || 'Admin-verified sprint',
        reviewerNote: dto.reviewerNote ?? existingPublished?.reviewerNote,
        strengths: dto.strengths ?? existingPublished?.strengths,
        improvements: dto.improvements ?? existingPublished?.improvements,
        publishedAt:
          dto.publishedAt ??
          existingPublished?.publishedAt ??
          new Date().toISOString(),
        criteria: mappedCriteria,
      }
    : existingPublished;

  return {
    ...(existing ?? {}),
    submissionId: dto.submissionId,
    sprintId: existing?.sprintId || 'sprint-remote',
    reportId,
    roleTitle: existing?.roleTitle || 'Assessment Sprint',
    trackLabel: existing?.trackLabel || 'Verified Track',
    submittedAt:
      existing?.submittedAt || dto.publishedAt || new Date().toISOString(),
    elapsedSeconds: existing?.elapsedSeconds ?? 0,
    completedDeliverables: existing?.completedDeliverables ?? 0,
    totalDeliverables: existing?.totalDeliverables ?? 1,
    files: existing?.files ?? [],
    approachExplanation: existing?.approachExplanation ?? '',
    notes: existing?.notes ?? '',
    uxCanvas: existing?.uxCanvas,
    publishedReport: mergedPublished,
  };
}

function buildReportFromSubmission(
  record: SprintSubmissionRecord,
): FeedbackReportRecord {
  const rawRecord = record as SprintSubmissionRecord & {
    taskId?: string;
    taskVersionId?: string;
  };
  const published = record.publishedReport;
  const total = Math.max(1, record.totalDeliverables || 1);
  const completed = Math.min(
    total,
    Math.max(0, record.completedDeliverables || 0),
  );
  const overallScore =
    typeof published?.overallScore === 'number'
      ? Math.max(0, Math.min(100, Math.round(published.overallScore)))
      : 0;

  const submittedDate = new Date(record.submittedAt).toLocaleDateString();
  const publishedDate = published?.publishedAt
    ? new Date(published.publishedAt).toLocaleDateString()
    : null;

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

  const criteria: CriterionScore[] =
    published?.criteria && published.criteria.length > 0
      ? published.criteria.map((c) => ({
          label: c.label,
          score: c.score,
          maxScore: c.maxScore || 100,
          note: c.note ?? '',
          barColor: c.barColor ?? (c.score >= 85 ? 'teal' : 'blue'),
        }))
      : [
          {
            label: 'Overall Admin Score',
            score: overallScore,
            maxScore: 100,
            note: published?.reviewerNote?.trim() || 'Graded and published by admin.',
            barColor: overallScore >= 85 ? 'teal' : 'blue',
          },
        ];

  return {
    id: record.reportId,
    submissionId: record.submissionId,
    sprintId: record.sprintId,
    taskId: rawRecord.taskId,
    taskVersionId: rawRecord.taskVersionId,
    dropdownLabel: `${record.reportId} — ${record.roleTitle}`,
    overallScore,
    badgeText:
      published?.badgeText?.trim() ||
      (overallScore >= 70 ? 'Admin-verified sprint' : 'Reviewed sprint'),
    title: `${record.reportId} Assessment Report`,
    metaSummary: formatReportSubtitle([
      'Remote',
      record.trackLabel,
      formatDurationMinutes(record.elapsedSeconds),
      `Submitted ${submittedDate}`,
      publishedDate ? `Published ${publishedDate}` : undefined,
      'Workspace submission',
    ]),
    criteriaCountLabel: `${criteria.length} scored ${criteria.length === 1 ? 'criterion' : 'criteria'}`,
    criteria,
    strengths:
      published?.strengths?.trim() ||
      'Reviewer strengths will appear here once provided by the admin.',
    improvements:
      published?.improvements?.trim() ||
      'Continue documenting error recovery, edge cases, and rollout tradeoffs.',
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

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [submissions, setSubmissions] = useState<SprintSubmissionRecord[]>(() =>
    readAllSprintSubmissions(),
  );
  const [remoteSubmissions, setRemoteSubmissions] = useState<
    Record<string, SprintSubmissionRecord>
  >({});
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shares, setShares] = useState<ReportShareDto[]>([]);
  const [shareExpiresHours, setShareExpiresHours] = useState<number>(72);
  const [isCreatingShare, setIsCreatingShare] = useState(false);
  const [revokingShareId, setRevokingShareId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  useEffect(() => {
    const refresh = () => setSubmissions(readAllSprintSubmissions());
    window.addEventListener('storage', refresh);
    window.addEventListener(SUBMISSIONS_UPDATED_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(SUBMISSIONS_UPDATED_EVENT, refresh);
    };
  }, []);

  const allSubmissionsSource = useMemo<SprintSubmissionRecord[]>(() => {
    const byKey = new Map<string, SprintSubmissionRecord>();

    for (const item of submissions) {
      byKey.set(item.submissionId, item);
    }

    for (const remote of Object.values(remoteSubmissions)) {
      const existing = byKey.get(remote.submissionId);
      byKey.set(remote.submissionId, {
        ...existing,
        ...remote,
        files: remote.files.length > 0 ? remote.files : existing?.files ?? [],
        uxCanvas: remote.uxCanvas ?? existing?.uxCanvas,
        publishedReport: remote.publishedReport ?? existing?.publishedReport,
      });
    }

    const source = Array.from(byKey.values());
    if (
      locationState?.submission &&
      !source.some(
        (item) => item.submissionId === locationState.submission?.submissionId,
      )
    ) {
      source.unshift(locationState.submission);
    }
    return source;
  }, [submissions, remoteSubmissions, locationState?.submission]);

  const feedbackReports = useMemo<Record<string, FeedbackReportRecord>>(() => {
    const map: Record<string, FeedbackReportRecord> = {};
    for (const sub of allSubmissionsSource) {
      if (!isSubmissionReportPublished(sub)) continue;
      const built = buildReportFromSubmission(sub);
      map[built.id] = built;
      map[sub.submissionId] = built;
    }
    return map;
  }, [allSubmissionsSource]);

  const reportList = useMemo<FeedbackReportRecord[]>(() => {
    const unique = new Map<string, FeedbackReportRecord>();
    for (const entry of Object.values(feedbackReports)) {
      unique.set(entry.id, entry);
    }
    return Array.from(unique.values());
  }, [feedbackReports]);

  const pendingSubmissions = useMemo<SprintSubmissionRecord[]>(() => {
    return allSubmissionsSource.filter(
      (item) => !isSubmissionReportPublished(item),
    );
  }, [allSubmissionsSource]);

  const pendingSubmission = useMemo<SprintSubmissionRecord | null>(() => {
    if (reportId) {
      const matched = pendingSubmissions.find(
        (item) => item.reportId === reportId || item.submissionId === reportId,
      );
      if (matched) return matched;
    }
    return pendingSubmissions[0] ?? null;
  }, [pendingSubmissions, reportId]);

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (reportId && feedbackReports[reportId]) {
      return feedbackReports[reportId].id;
    }
    return reportList[0]?.id ?? '';
  });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (reportId && feedbackReports[reportId]) {
      setSelectedId(feedbackReports[reportId].id);
      return;
    }
    if (!selectedId && reportList[0]) {
      setSelectedId(reportList[0].id);
    }
  }, [reportId, feedbackReports, reportList, selectedId]);

  const report = useMemo(
    () => (selectedId ? (feedbackReports[selectedId] ?? null) : null),
    [selectedId, feedbackReports],
  );

  useEffect(() => {
    let cancelled = false;

    async function syncFromApi() {
      setIsSyncing(true);
      try {
        const listRes = await reportsApi.listReports().catch(() => null);
        if (cancelled) return;

        const nextRemote: Record<string, SprintSubmissionRecord> = {};
        const localBySubId = new Map(
          readAllSprintSubmissions().map((s) => [s.submissionId, s]),
        );

        for (const dto of listRes?.items ?? []) {
          nextRemote[dto.submissionId] = mergeDtoIntoSubmission(
            localBySubId.get(dto.submissionId),
            dto,
          );
        }

        const targetReportId = reportId || selectedId;
        if (targetReportId) {
          const directReport = await reportsApi
            .getReport(targetReportId)
            .catch(() => null);
          if (!cancelled && directReport) {
            nextRemote[directReport.submissionId] = mergeDtoIntoSubmission(
              localBySubId.get(directReport.submissionId) ??
                nextRemote[directReport.submissionId],
              directReport,
            );
          }
        }

        const pendingSubId =
          pendingSubmission?.submissionId ||
          locationState?.submission?.submissionId;
        if (pendingSubId && !nextRemote[pendingSubId]) {
          const consolidated = await reportsApi
            .getConsolidatedResult(pendingSubId)
            .catch(() => null);
          if (!cancelled && consolidated) {
            nextRemote[consolidated.submissionId] = mergeDtoIntoSubmission(
              localBySubId.get(consolidated.submissionId),
              consolidated,
            );
          }
        }

        if (!cancelled && Object.keys(nextRemote).length > 0) {
          setRemoteSubmissions((prev) => ({ ...prev, ...nextRemote }));
        }
      } finally {
        if (!cancelled) setIsSyncing(false);
      }
    }

    void syncFromApi();
    return () => {
      cancelled = true;
    };
  }, [
    reportId,
    selectedId,
    pendingSubmission?.submissionId,
    locationState?.submission?.submissionId,
  ]);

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

  const candidateName = storedAuth?.name || 'Candidate';
  const candidateTrack = (storedAuth?.track || 'Backend Engineering').split(
    ' ',
  )[0];
  const candidateCity = (storedAuth?.location || 'Lagos, Nigeria').split(
    ',',
  )[0];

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
    setMobileNavOpen(false);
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
    if (nextId) {
      navigate(`/candidate/reports/${encodeURIComponent(nextId)}`, {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    } else {
      navigate('/candidate/reports', {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    }
  }

  function downloadTextSummaryFallback(targetReport: FeedbackReportRecord) {
    const checkedCount = [
      targetReport.uxChecks.preserveState,
      targetReport.uxChecks.recoveryCta,
      targetReport.uxChecks.a11yContrast,
    ].filter(Boolean).length;

    const content = [
      targetReport.title,
      `Score: ${targetReport.overallScore}/100 (${targetReport.badgeText})`,
      targetReport.metaSummary,
      '',
      ...targetReport.criteria.map(
        (c) => `${c.label}: ${c.score}/${c.maxScore} - ${c.note}`,
      ),
      '',
      `Strengths: ${targetReport.strengths}`,
      `Next improvements: ${targetReport.improvements}`,
      `UX checks (${checkedCount}/3): preserveState=${targetReport.uxChecks.preserveState}, recoveryCta=${targetReport.uxChecks.recoveryCta}, a11yContrast=${targetReport.uxChecks.a11yContrast}`,
      `Submitted explanation: ${targetReport.submittedExplanation}`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${targetReport.id}-feedback-summary.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`Downloaded text summary fallback for ${targetReport.title}.`);
  }

  async function handleDownloadReport() {
    if (!report || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      await reportsApi.generatePdf(report.id);
      const signed = await reportsApi.getDownloadUrl(report.id);
      if (!signed?.url) {
        throw new Error('No signed PDF URL returned.');
      }
      window.open(signed.url, '_blank', 'noopener,noreferrer');
      setNotice(`Opened signed PDF download for ${report.title}.`);
    } catch {
      downloadTextSummaryFallback(report);
    } finally {
      setIsDownloadingPdf(false);
    }
  }

  async function openShareModal() {
    if (!report) return;
    setShareModalOpen(true);
    try {
      const res = await reportsApi.listShares(report.id);
      setShares(res.items ?? []);
    } catch {
      setShares([]);
    }
  }

  async function handleCreateShare() {
    if (!report || isCreatingShare) return;
    setIsCreatingShare(true);
    try {
      const created = await reportsApi.createShare({
        reportId: report.id,
        expiresInHours: shareExpiresHours,
      });
      setShares((prev) => [created, ...prev]);
      setNotice('Created a new report sharing credential.');
    } catch {
      setNotice('Could not create share link right now. Please try again.');
    } finally {
      setIsCreatingShare(false);
    }
  }

  async function handleRevokeShare(shareId: string) {
    if (revokingShareId) return;
    setRevokingShareId(shareId);
    try {
      const revoked = await reportsApi.revokeShare(shareId);
      setShares((prev) =>
        prev.map((s) => (s.shareId === shareId ? { ...s, ...revoked } : s)),
      );
      setNotice(`Revoked share ${shareId}.`);
    } catch {
      setNotice('Failed to revoke share link.');
    } finally {
      setRevokingShareId(null);
    }
  }

  async function handleCopyShareLink(share: ReportShareDto) {
    const params = new URLSearchParams({
      shareId: share.shareId,
      reportId: share.reportId,
    });
    const shareUrl = `${window.location.origin}/employer/dashboard?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareId(share.shareId);
      window.setTimeout(() => setCopiedShareId(null), 2000);
    } catch {
      setNotice(`Share ID: ${share.shareId}`);
    }
  }

  function handleSignOut() {
    setMobileNavOpen(false);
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

  const sidebarContent = (
    <>
      <div>
        <div className="flex items-center justify-between px-3">
          <BrandLogo to="/" className="h-7 w-auto shrink-0" />
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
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
                className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                  isCurrent
                    ? 'bg-[#DFF2EE] font-semibold text-[#0B7B71]'
                    : isWorkspaceLocked
                      ? 'font-medium text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                      : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isCurrent
                        ? 'text-[#0B7B71]'
                        : isWorkspaceLocked
                          ? 'text-slate-400'
                          : 'text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {isWorkspaceLocked && (
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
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
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#0B7B71]" />
            <p className="truncate text-xs font-semibold text-[#0F172A]">
              {candidateName}
            </p>
          </div>
          <p className="mt-0.5 truncate pl-4 text-[11px] text-slate-400">
            {candidateTrack} · {candidateCity}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#EBF5F3] px-3 py-2 text-xs font-semibold text-[#0B7B71] transition-colors hover:bg-[#D8ECE8]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </>
  );

  const pendingTotal = Math.max(1, pendingSubmission?.totalDeliverables || 1);
  const pendingCompleted = Math.min(
    pendingTotal,
    Math.max(0, pendingSubmission?.completedDeliverables || 0),
  );
  const pendingPct = Math.round((pendingCompleted / pendingTotal) * 100);
  const pendingSubtitle = pendingSubmission
    ? formatReportSubtitle([
        'Remote',
        pendingSubmission.trackLabel,
        pendingSubmission.roleTitle,
        'Workspace submission',
      ])
    : '';

  const switcherOptions = useMemo(() => {
    if (reportList.length > 0) {
      return reportList.map((item) => ({
        value: item.id,
        label: item.dropdownLabel,
      }));
    }
    return pendingSubmissions.map((sub) => ({
      value: sub.reportId || sub.submissionId,
      label: `${sub.reportId || sub.submissionId} — ${sub.roleTitle}`,
    }));
  }, [reportList, pendingSubmissions]);

  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-[#F3F7F6] font-sans text-[#0F172A] lg:flex-row">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <Menu className="h-4 w-4" />
          </button>
          <BrandLogo to="/" className="h-6 w-auto shrink-0" />
        </div>

        {report && (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void openShareModal()}
              aria-label="Share report"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Share2 className="h-4 w-4 text-[#0B7B71]" />
            </button>
            <button
              type="button"
              disabled={isDownloadingPdf}
              onClick={() => void handleDownloadReport()}
              aria-label="Download PDF"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0B7B71] px-3 text-xs font-semibold text-white hover:bg-[#09645C] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
          </div>
        )}
      </header>

      <aside className="hidden w-52 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white px-3.5 py-5 lg:flex">
        {sidebarContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-slate-950/45"
          />
          <aside className="relative z-10 flex w-64 max-w-[82vw] flex-col justify-between bg-white px-3.5 py-5 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-5 sm:px-6 lg:px-10 lg:py-7">
        <div className="mx-auto max-w-5xl space-y-5">
          {notice && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#0B7B71]/25 bg-[#E6F4F2] px-4 py-2.5 text-xs text-[#09645C]">
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-[#0B7B71]" />
                <span className="break-words">{notice}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="shrink-0 font-semibold underline"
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
              <span className="font-semibold text-[#0F172A]">
                Feedback Report
              </span>
              {isSyncing && (
                <span className="ml-2 inline-flex items-center gap-1 text-[#0B7B71]">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              )}
            </div>
          </div>

          {!report && pendingSubmission ? (
            <div className="space-y-5">
              <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                <div className="flex flex-col gap-4 md:flex-row md:flex-nowrap md:items-start md:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                        <Clock className="h-3 w-3" />
                        Pending admin review
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(pendingSubmission.submittedAt).toLocaleDateString()}{' '}
                        · {formatDurationMinutes(pendingSubmission.elapsedSeconds)}
                      </span>
                    </div>

                    <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#0F172A]">
                      {pendingSubmission.reportId || 'CAND-002'} Assessment Report
                    </h1>
                    <p className="mt-1 text-xs text-slate-500">{pendingSubtitle}</p>
                  </div>

                  {switcherOptions.length > 0 && (
                    <div className="w-full shrink-0 md:w-72">
                      <label htmlFor="pending-report-switcher" className="sr-only">
                        Select assessment report
                      </label>
                      <select
                        id="pending-report-switcher"
                        value={
                          pendingSubmission.reportId ||
                          pendingSubmission.submissionId
                        }
                        onChange={(e) => handleSelectReport(e.target.value)}
                        className="min-h-9 w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                      >
                        {switcherOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </section>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="min-w-0 space-y-5 lg:col-span-7">
                  <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#0F172A]">
                        Standardised assessment results
                      </h2>
                      <span className="text-xs text-slate-400">Unpublished</span>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#0F172A]">
                        Deliverables Completed ({pendingPct}%)
                      </span>
                      <span className="font-bold text-[#C2410C]">Pending</span>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-300 transition-all"
                        style={{ width: `${pendingPct}%` }}
                      />
                    </div>

                    <p className="mt-2 text-xs text-slate-500">
                      {pendingCompleted} of {pendingTotal} deliverables completed
                    </p>
                  </section>

                  <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Supporting evidence &amp; approach
                    </h2>

                    <div className="mt-4 rounded-xl bg-[#F8FAFC] p-4">
                      <p className="text-xs font-bold text-[#0F172A]">
                        Candidate explanation of approach
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {pendingSubmission.approachExplanation?.trim() ||
                          pendingSubmission.notes?.trim() ||
                          'No written explanation was attached to this submission.'}
                      </p>
                    </div>

                    <div className="mt-5">
                      <h3 className="text-xs font-bold text-[#0F172A]">
                        Submitted files ({pendingSubmission.files.length})
                      </h3>

                      <div className="mt-2.5 space-y-3">
                        {pendingSubmission.files.map((file, idx) => (
                          <div
                            key={`${file.name}-${idx}`}
                            className="overflow-hidden rounded-xl border border-slate-200/80 bg-white"
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 bg-[#FAFBFB] px-4 py-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0F172A]">
                                <FileCode2 className="h-3.5 w-3.5 text-[#0B7B71]" />
                                {file.name}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {file.language || 'text'}
                              </span>
                            </div>
                            <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-slate-700">
                              {file.content}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </div>

                <aside className="min-w-0 space-y-5 lg:col-span-5">
                  <section className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                      <ShieldCheck className="h-4 w-4 text-[#0B7B71]" />
                      <span>Anti-malpractice audit</span>
                    </h2>

                    <div className="mt-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAFC] px-4 py-3">
                        <span className="text-slate-600">Deliverable progress</span>
                        <span className="font-semibold text-[#0B7B71]">
                          {pendingCompleted}/{pendingTotal} deliverables
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAFC] px-4 py-3">
                        <span className="text-slate-600">
                          Similarity &amp; plagiarism scan
                        </span>
                        <span className="font-semibold text-[#0B7B71]">Clean</span>
                      </div>
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAFC] px-4 py-3">
                        <span className="text-slate-600">
                          Original-work declaration
                        </span>
                        <span className="text-right font-semibold text-[#0F172A]">
                          Submitted via VettedSprint Workspace
                        </span>
                      </div>
                    </div>
                  </section>
                </aside>
              </div>
            </div>
          ) : report ? (
            <>
              <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:px-6">
                <div className="flex flex-col gap-4 xl:flex-row xl:flex-nowrap xl:items-center xl:justify-between">
                  <div className="flex min-w-0 flex-1 items-center gap-4">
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

                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DFF2EE] px-2.5 py-0.5 text-[10px] font-bold text-[#0B7B71]">
                        <CheckCircle2 className="h-3 w-3" />
                        {report.badgeText}
                      </span>
                      <h1 className="mt-1.5 truncate text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
                        {report.title}
                      </h1>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {report.metaSummary}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 xl:flex-nowrap">
                    <button
                      type="button"
                      onClick={() => void openShareModal()}
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-initial"
                    >
                      <Share2 className="h-3.5 w-3.5 text-[#0B7B71]" />
                      <span>Share report</span>
                    </button>

                    <button
                      type="button"
                      disabled={isDownloadingPdf}
                      onClick={() => void handleDownloadReport()}
                      className="inline-flex min-h-10 flex-1 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] disabled:opacity-60 sm:flex-initial"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {isDownloadingPdf ? 'Preparing PDF...' : 'Download PDF'}
                      </span>
                    </button>

                    {reportList.length > 0 && (
                      <div className="w-full shrink-0 sm:w-60">
                        <label htmlFor="report-switcher" className="sr-only">
                          Previous reports
                        </label>
                        <select
                          id="report-switcher"
                          value={report.id}
                          onChange={(e) => handleSelectReport(e.target.value)}
                          className="min-h-10 w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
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
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="min-w-0 space-y-5 lg:col-span-7">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#0F172A]">
                        Standardised assessment results
                      </h2>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {report.criteriaCountLabel}
                      </span>
                    </div>

                    <div className="mt-5 space-y-4">
                      {report.criteria.map((c) => {
                        const maxScore = Math.max(1, c.maxScore || 100);
                        return (
                          <div key={c.label}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#0F172A]">
                                {c.label}
                              </span>
                              <span
                                className={`shrink-0 font-bold ${
                                  c.barColor === 'blue'
                                    ? 'text-[#1F53C4]'
                                    : 'text-[#0B7B71]'
                                }`}
                              >
                                {c.score} / {maxScore}
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  c.barColor === 'blue'
                                    ? 'bg-[#1F53C4]'
                                    : 'bg-[#0B7B71]'
                                }`}
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round((c.score / maxScore) * 100),
                                  )}%`,
                                }}
                              />
                            </div>
                            <p className="mt-1.5 text-xs text-slate-500">
                              {c.note}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Supporting evidence &amp; approach
                    </h2>

                    <div className="mt-4 rounded-xl bg-[#F8FAFC] p-4">
                      <p className="text-xs font-bold text-[#0F172A]">
                        Candidate explanation of approach
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {report.submittedExplanation}
                      </p>
                    </div>

                    {report.files.length > 0 && (
                      <div className="mt-5">
                        <h3 className="text-xs font-bold text-[#0F172A]">
                          Submitted files ({report.files.length})
                        </h3>
                        <div className="mt-2.5 space-y-3">
                          {report.files.map((file, idx) => (
                            <div
                              key={`${file.name}-${idx}`}
                              className="overflow-hidden rounded-xl border border-slate-200/80 bg-white"
                            >
                              <div className="flex items-center justify-between border-b border-slate-100 bg-[#FAFBFB] px-4 py-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0F172A]">
                                  <FileCode2 className="h-3.5 w-3.5 text-[#0B7B71]" />
                                  {file.name}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {file.language || 'text'}
                                </span>
                              </div>
                              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-slate-700">
                                {file.content}
                              </pre>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {report.uxScreens.length > 0 && (
                      <div className="mt-5">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                          <Layers className="h-3.5 w-3.5 text-[#1F53C4]" />
                          <span>UX artboard states</span>
                        </div>
                        <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                              {screen.ctaLabel && (
                                <p className="mt-2 text-[10px] font-semibold text-[#0B7B71]">
                                  Primary CTA: {screen.ctaLabel}
                                </p>
                              )}
                              {screen.secondaryLabel && (
                                <p className="mt-0.5 text-[10px] text-slate-500">
                                  Secondary: {screen.secondaryLabel}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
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
                </div>

                <div className="min-w-0 space-y-5 lg:col-span-5">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                      <ShieldCheck className="h-4 w-4 text-[#0B7B71]" />
                      <span>Anti-malpractice audit</span>
                    </h2>
                    <p className="mt-3 text-xs font-bold text-[#0F172A]">
                      Method: {report.submissionMethod}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {report.submissionDetail}
                    </p>
                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs font-semibold text-[#0B7B71]">
                      {report.sessionChecks.map((check) => (
                        <li key={check} className="flex items-center gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7B71]" />
                          <span>{check}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-center">
              <Play className="mx-auto h-6 w-6 text-[#0B7B71]" />
              <h1 className="mt-3 text-base font-bold text-[#0F172A]">
                No published feedback report yet
              </h1>
              <button
                type="button"
                onClick={() => goToSection('job-openings', '/candidate/openings')}
                className="mt-4 min-h-10 rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
              >
                Browse job openings
              </button>
            </div>
          )}
        </div>
      </main>

      {shareModalOpen && report && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Share Report Credentials
                </h2>
                <p className="truncate text-[11px] text-slate-500">
                  Report {report.id} · Candidate-owned access
                </p>
              </div>
              <button
                type="button"
                aria-label="Close share modal"
                onClick={() => setShareModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={shareExpiresHours}
                onChange={(e) => setShareExpiresHours(Number(e.target.value))}
                className="min-h-10 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
              >
                <option value={24}>Expires in 24h</option>
                <option value={72}>Expires in 72h</option>
                <option value={168}>Expires in 7 days</option>
              </select>
              <button
                type="button"
                disabled={isCreatingShare}
                onClick={() => void handleCreateShare()}
                className="min-h-10 rounded-lg bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C] disabled:opacity-60"
              >
                {isCreatingShare ? 'Creating...' : 'Create share link'}
              </button>
            </div>

            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
              {shares.length === 0 ? (
                <p className="rounded-lg bg-[#F8FAFC] p-4 text-center text-xs text-slate-500">
                  No active or past shares for this report yet.
                </p>
              ) : (
                shares.map((share) => {
                  const isRevoked = Boolean(share.revokedAt);
                  return (
                    <div
                      key={share.shareId}
                      className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-200/80 bg-[#F8FAFC] px-3 py-2.5 text-xs sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono font-semibold text-[#0F172A]">
                          {share.shareId}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {isRevoked
                            ? `Revoked ${new Date(share.revokedAt!).toLocaleDateString()}`
                            : share.expiresAt
                              ? `Expires ${new Date(share.expiresAt).toLocaleDateString()}`
                              : 'Active'}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isRevoked}
                          onClick={() => void handleCopyShareLink(share)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <Copy className="h-3 w-3" />
                          <span>
                            {copiedShareId === share.shareId ? 'Copied' : 'Copy'}
                          </span>
                        </button>
                        {!isRevoked && (
                          <button
                            type="button"
                            disabled={revokingShareId === share.shareId}
                            onClick={() => void handleRevokeShare(share.shareId)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                          >
                            <Ban className="h-3 w-3" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default FeedbackReportPage;