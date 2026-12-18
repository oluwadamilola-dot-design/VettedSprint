import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  Lock,
  Search,
  Send,
  UserPlus,
} from 'lucide-react';
import {
  computeWeightedScore100,
  formatDurationFromSeconds,
  SECOND_REVIEW_CRITERION_LABELS,
  type CriterionScoreItem,
  type Score1to4,
  type SubmissionReleaseRecord,
} from '../../../types/secondReviewRelease';

type WorkflowMode =
  | 'queue'
  | 'assign'
  | 'score'
  | 'release'
  | 'candidate_report'
  | 'employer_report'
  | 'verify_report';

type QueueFilterState =
  | 'all'
  | 'blocked'
  | 'ready_to_release'
  | 'released';

const AVAILABLE_REVIEWERS = [
  { name: 'Chidinma Okafor', role: 'Senior Technical Assessor' },
  { name: 'Tunde Adeyemi', role: 'Staff Engineer Reviewer' },
  { name: 'Amina Bello', role: 'Lead Calibration Assessor' },
];

const SCORE_PILL_LABELS: Record<Score1to4, string> = {
  1: '1 · Insufficient',
  2: '2 · Developing',
  3: '3 · Proficient',
  4: '4 · Exemplary',
};

function scoreToPercent(score: Score1to4): number {
  return Math.round(((score - 1) / 3) * 100);
}

function getReviewGateLabel(rec: SubmissionReleaseRecord): string {
  if (rec.releaseStatus === 'released') {
    return 'Released to reports';
  }
  if (rec.releaseStatus === 'ready_to_release') {
    return 'All checks passed';
  }
  const first = rec.firstReview.overallScore;
  const second = rec.secondReview?.overallScore;
  if (second !== undefined && Math.abs(first - second) >= 20) {
    return 'Moderation required';
  }
  return 'Second score required';
}

function releaseStatePill(status: SubmissionReleaseRecord['releaseStatus']) {
  if (status === 'released') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
        Released
      </span>
    );
  }
  if (status === 'ready_to_release') {
    return (
      <span className="inline-flex items-center rounded-full bg-[#E8F8F2] px-2.5 py-0.5 text-[11px] font-medium text-[#0F766E]">
        Ready to release
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#EEF4FF] px-2.5 py-0.5 text-[11px] font-medium text-[#2563EB]">
      Blocked
    </span>
  );
}

interface SecondReviewReleaseWorkflowProps {
  records: SubmissionReleaseRecord[];
  onUpdateRecords: (next: SubmissionReleaseRecord[]) => void;
}

export function SecondReviewReleaseWorkflow({
  records,
  onUpdateRecords,
}: SecondReviewReleaseWorkflowProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QueueFilterState>('all');
  const [openingFilter, setOpeningFilter] = useState<string>('all');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [mode, setMode] = useState<WorkflowMode>('queue');

  // Assignment form state
  const [reviewerName, setReviewerName] = useState(
    AVAILABLE_REVIEWERS[0].name,
  );
  const [reviewerRole, setReviewerRole] = useState(
    AVAILABLE_REVIEWERS[0].role,
  );
  const [dueDate, setDueDate] = useState('2026-12-20');
  const [assignmentNote, setAssignmentNote] = useState('');

  // Second review scoring state
  const [secondCriteria, setSecondCriteria] = useState<CriterionScoreItem[]>([]);
  const [secondNotes, setSecondNotes] = useState('');

  // Release & report verification state
  const [releaseNote, setReleaseNote] = useState('');
  const [confirmedRelease, setConfirmedRelease] = useState(false);
  const [expandedEmployerCritIds, setExpandedEmployerCritIds] = useState<
    Record<string, boolean>
  >({});
  const [lookupCode, setLookupCode] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<
    'idle' | 'verified' | 'not_found'
  >('idle');
  const [banner, setBanner] = useState('');

  const selectedRecord = useMemo(
    () => records.find((r) => r.submissionCode === selectedCode) ?? null,
    [records, selectedCode],
  );

  const openingOptions = useMemo(
    () => Array.from(new Set(records.map((r) => r.roleTitle))),
    [records],
  );

  const summaryCounts = useMemo(() => {
    const notReady = records.filter(
      (r) => r.releaseStatus === 'second_review_needed',
    ).length;
    const released = records.filter((r) => r.releaseStatus === 'released').length;
    const readyToRelease = records.filter(
      (r) => r.releaseStatus === 'ready_to_release',
    ).length;
    return { notReady, released, readyToRelease };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      const matchesSearch =
        !q ||
        rec.submissionCode.toLowerCase().includes(q) ||
        rec.candidateName.toLowerCase().includes(q) ||
        rec.roleTitle.toLowerCase().includes(q) ||
        rec.trackLabel.toLowerCase().includes(q);

      const matchesOpening =
        openingFilter === 'all' || rec.roleTitle === openingFilter;

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'blocked' &&
          rec.releaseStatus === 'second_review_needed') ||
        (statusFilter === 'ready_to_release' &&
          rec.releaseStatus === 'ready_to_release') ||
        (statusFilter === 'released' && rec.releaseStatus === 'released');

      return matchesSearch && matchesOpening && matchesStatus;
    });
  }, [records, search, statusFilter, openingFilter]);

  function openRecord(rec: SubmissionReleaseRecord, nextMode: WorkflowMode) {
    setSelectedCode(rec.submissionCode);
    setMode(nextMode);
    setBanner('');

    setReviewerName(rec.secondReview?.reviewerName ?? AVAILABLE_REVIEWERS[0].name);
    setReviewerRole(rec.secondReview?.reviewerRole ?? AVAILABLE_REVIEWERS[0].role);
    setDueDate(rec.secondReview?.dueDate ?? '2026-12-20');
    setAssignmentNote(rec.secondReview?.assignmentNote ?? '');

    const baseCriteria: CriterionScoreItem[] =
      rec.secondReview?.criteria ??
      rec.firstReview.criteria.map((c, idx) => ({
        id: c.id,
        label:
          c.label ??
          SECOND_REVIEW_CRITERION_LABELS[idx] ??
          `Criterion ${idx + 1}`,
        weight: c.weight,
        score: c.score,
      }));
    setSecondCriteria(baseCriteria);
    setSecondNotes(rec.secondReview?.notes ?? '');
    setReleaseNote(rec.releaseNote ?? '');
    setConfirmedRelease(rec.releaseStatus === 'released');

    const initialExpanded: Record<string, boolean> = {};
    rec.firstReview.criteria.forEach((c, idx) => {
      initialExpanded[c.id] = idx === 0;
    });
    setExpandedEmployerCritIds(initialExpanded);

    setLookupCode(rec.submissionCode);
    setVerificationStatus(
      rec.releaseStatus === 'released' ? 'verified' : 'idle',
    );
  }

  function openStandaloneVerification() {
    setSelectedCode(null);
    setMode('verify_report');
    setLookupCode(records[0]?.submissionCode ?? '');
    setVerificationStatus('idle');
    setBanner('');
  }

  function returnToQueue() {
    setSelectedCode(null);
    setMode('queue');
    setBanner('');
  }

  function handleAssignReviewer() {
    if (!selectedRecord) return;
    const updated: SubmissionReleaseRecord[] = records.map((rec) => {
      if (rec.submissionCode !== selectedRecord.submissionCode) return rec;
      return {
        ...rec,
        secondReviewStatus: 'assigned',
        releaseStatus:
          rec.releaseStatus === 'released' ? 'released' : 'second_review_needed',
        secondReview: {
          reviewerName,
          reviewerRole,
          dueDate,
          assignmentNote: assignmentNote.trim() || undefined,
          criteria: rec.secondReview?.criteria,
          notes: rec.secondReview?.notes,
        },
      };
    });
    onUpdateRecords(updated);
    setBanner(
      `Assigned ${reviewerName} (${reviewerRole}) for second review on ${selectedRecord.submissionCode}.`,
    );
  }

  function handleSaveSecondReview() {
    if (!selectedRecord) return;
    const secondWeightedScore = computeWeightedScore100(secondCriteria);
    const updated: SubmissionReleaseRecord[] = records.map((rec) => {
      if (rec.submissionCode !== selectedRecord.submissionCode) return rec;
      return {
        ...rec,
        secondReviewStatus: 'completed',
        releaseStatus:
          rec.releaseStatus === 'released' ? 'released' : 'ready_to_release',
        secondReview: {
          reviewerName,
          reviewerRole,
          dueDate,
          assignmentNote: assignmentNote.trim() || undefined,
          submittedAt: new Date().toISOString(),
          overallScore: secondWeightedScore,
          criteria: secondCriteria,
          notes: secondNotes.trim() || undefined,
        },
      };
    });
    onUpdateRecords(updated);
    setBanner(
      `Second review submitted (${secondWeightedScore}/100). ${selectedRecord.submissionCode} is now ready to release.`,
    );
  }

  function handleConfirmRelease() {
    if (!selectedRecord || !confirmedRelease) return;
    const firstScore = selectedRecord.firstReview.overallScore;
    const secondScore =
      selectedRecord.secondReview?.overallScore ??
      computeWeightedScore100(secondCriteria);
    const finalScore = Math.round((firstScore + secondScore) / 2);

    const updated: SubmissionReleaseRecord[] = records.map((rec) => {
      if (rec.submissionCode !== selectedRecord.submissionCode) return rec;
      return {
        ...rec,
        releaseStatus: 'released',
        finalScore,
        releasedAt: new Date().toISOString(),
        releaseNote: releaseNote.trim() || undefined,
      };
    });
    onUpdateRecords(updated);
    setVerificationStatus('verified');
    setBanner(
      `Released final score (${finalScore}/100) for ${selectedRecord.submissionCode}. Candidate and employer reports are now available.`,
    );
  }

  // 1. ASSIGN SECOND REVIEWER VIEW
  if (selectedRecord && mode === 'assign') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-[#1F53C4] uppercase">
              RESULTS
            </p>
            <button
              type="button"
              onClick={returnToQueue}
              className="mt-0.5 mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Results and release / {selectedRecord.submissionCode}
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Assign second reviewer
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {selectedRecord.submissionCode} · {selectedRecord.candidateName} ·{' '}
              {selectedRecord.roleTitle}
            </p>
          </div>
          {releaseStatePill(selectedRecord.releaseStatus)}
        </div>

        {banner && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-medium text-emerald-800">
            {banner}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-6 lg:col-span-8">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Reviewer assignment
            </h2>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">
                Second reviewer
              </label>
              <select
                value={reviewerName}
                onChange={(e) => {
                  const chosen = AVAILABLE_REVIEWERS.find(
                    (r) => r.name === e.target.value,
                  );
                  setReviewerName(e.target.value);
                  if (chosen) setReviewerRole(chosen.role);
                }}
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#0F172A] focus:border-[#1F53C4] focus:bg-white focus:outline-none"
              >
                {AVAILABLE_REVIEWERS.map((rev) => (
                  <option key={rev.name} value={rev.name}>
                    {rev.name} · {rev.role}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Reviewer role
                </label>
                <input
                  type="text"
                  value={reviewerRole}
                  onChange={(e) => setReviewerRole(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#0F172A] focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Target completion date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#0F172A] focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">
                Calibration / focus note
              </label>
              <textarea
                rows={3}
                value={assignmentNote}
                onChange={(e) => setAssignmentNote(e.target.value)}
                placeholder="Optional note on edge cases, telemetry flags, or rubric focus..."
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#0F172A] focus:border-[#1F53C4] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                First review summary
              </h2>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Primary reviewer</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {selectedRecord.firstReview.reviewerName}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Weighted score</dt>
                  <dd className="font-semibold text-[#1F53C4]">
                    {selectedRecord.firstReview.overallScore}/100
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Elapsed time</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {formatDurationFromSeconds(
                      selectedRecord.telemetry.elapsedSeconds,
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => openRecord(selectedRecord, 'score')}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Go to second review scoring
          </button>
          <button
            type="button"
            onClick={handleAssignReviewer}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Save assignment</span>
          </button>
        </div>
      </div>
    );
  }

  // 2. SECOND REVIEW SCORING VIEW
  if (selectedRecord && mode === 'score') {
    const liveSecondScore = computeWeightedScore100(secondCriteria);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-[#1F53C4] uppercase">
              RESULTS
            </p>
            <button
              type="button"
              onClick={returnToQueue}
              className="mt-0.5 mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Results and release / {selectedRecord.submissionCode}
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Second review scoring
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {selectedRecord.submissionCode} · {selectedRecord.candidateName} ·{' '}
              Reviewer: {reviewerName}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-2.5 text-right">
            <p className="text-[10px] font-medium text-slate-400">
              Second review weighted score
            </p>
            <p className="text-base font-bold text-[#1F53C4]">
              {liveSecondScore}/100
            </p>
          </div>
        </div>

        {banner && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-medium text-emerald-800">
            {banner}
          </div>
        )}

        <div className="space-y-4">
          {secondCriteria.map((crit, idx) => {
            const firstCrit = selectedRecord.firstReview.criteria[idx];
            return (
              <div
                key={crit.id}
                className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      {crit.label}{' '}
                      <span className="text-xs font-medium text-slate-500">
                        ({crit.weight}%)
                      </span>
                    </h2>
                    {firstCrit && (
                      <p className="text-[11px] text-slate-500">
                        First review score: {SCORE_PILL_LABELS[firstCrit.score]}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {([1, 2, 3, 4] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() =>
                          setSecondCriteria((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, score: lvl } : item,
                            ),
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          crit.score === lvl
                            ? 'border-[#1F53C4] bg-[#1F53C4] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {SCORE_PILL_LABELS[lvl]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
            <label className="mb-1.5 block text-xs font-bold text-[#0F172A]">
              Second reviewer notes
            </label>
            <textarea
              rows={3}
              value={secondNotes}
              onChange={(e) => setSecondNotes(e.target.value)}
              placeholder="Document calibration observations or disagreements with first review..."
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#0F172A] focus:border-[#1F53C4] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => openRecord(selectedRecord, 'release')}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Proceed to release view
          </button>
          <button
            type="button"
            onClick={handleSaveSecondReview}
            className="rounded-xl bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
          >
            Complete second review
          </button>
        </div>
      </div>
    );
  }

  // 3. CONFIRM RELEASE VIEW
  if (selectedRecord && mode === 'release') {
    const firstScore = selectedRecord.firstReview.overallScore;
    const secondScore =
      selectedRecord.secondReview?.overallScore ??
      computeWeightedScore100(secondCriteria);
    const combinedScore = Math.round((firstScore + secondScore) / 2);
    const isReleased = selectedRecord.releaseStatus === 'released';

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-[#1F53C4] uppercase">
              RESULTS
            </p>
            <button
              type="button"
              onClick={returnToQueue}
              className="mt-0.5 mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Results and release / {selectedRecord.submissionCode}
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Confirm release
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {selectedRecord.submissionCode} · {selectedRecord.candidateName} ·{' '}
              {selectedRecord.roleTitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {releaseStatePill(selectedRecord.releaseStatus)}
            <button
              type="button"
              onClick={returnToQueue}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Back
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-[#EEF4FF]/70 px-5 py-3.5">
          <p className="text-xs font-semibold text-[#0F172A]">
            Dual-review release verification
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Releasing results publishes the combined score and enables access to
            the candidate report, employer report, and report verification.
          </p>
        </div>

        {banner && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-medium text-emerald-800">
            {banner}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6">
              <h2 className="mb-4 text-sm font-bold text-[#0F172A]">
                Release readiness checks
              </h2>
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={confirmedRelease}
                  disabled={isReleased}
                  onChange={(e) => setConfirmedRelease(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1F53C4] focus:ring-[#1F53C4]"
                />
                <span>
                  I confirm that both independent reviews are complete, telemetry
                  checks have been reviewed, and this result is approved for
                  release.
                </span>
              </label>

              <div className="mt-4">
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  Release note (optional)
                </label>
                <input
                  type="text"
                  disabled={isReleased}
                  value={releaseNote}
                  onChange={(e) => setReleaseNote(e.target.value)}
                  placeholder="Add a note for the release audit log..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#0F172A] focus:border-[#1F53C4] focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-6">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Published reports
              </h2>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => openRecord(selectedRecord, 'candidate_report')}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-100"
                >
                  Candidate assessment report
                </button>
                <button
                  type="button"
                  onClick={() => openRecord(selectedRecord, 'employer_report')}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-100"
                >
                  Employer assessment report
                </button>
                <button
                  type="button"
                  onClick={() => openRecord(selectedRecord, 'verify_report')}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-100"
                >
                  Report verification
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Dual-review score breakdown
              </h2>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">First review</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {firstScore}/100
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Second review</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {secondScore}/100
                  </dd>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-2">
                  <dt className="font-semibold text-[#1F53C4]">Final score</dt>
                  <dd className="font-bold text-[#1F53C4]">
                    {selectedRecord.finalScore ?? combinedScore}/100
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Session telemetry
              </h2>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Elapsed time</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {formatDurationFromSeconds(
                      selectedRecord.telemetry.elapsedSeconds,
                    )}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Focus exits</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {selectedRecord.telemetry.exitCount}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Paste events</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {selectedRecord.telemetry.pasteCount}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={returnToQueue}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            Back to queue
          </button>
          <button
            type="button"
            disabled={!confirmedRelease || isReleased}
            onClick={handleConfirmRelease}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isReleased ? (
              <>
                <Lock className="h-3.5 w-3.5" />
                <span>Released</span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                <span>Confirm release</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // 4. CANDIDATE ASSESSMENT REPORT VIEW
  if (selectedRecord && mode === 'candidate_report') {
    const firstScore = selectedRecord.firstReview.overallScore;
    const secondScore =
      selectedRecord.secondReview?.overallScore ??
      computeWeightedScore100(secondCriteria);
    const finalScore =
      selectedRecord.finalScore ?? Math.round((firstScore + secondScore) / 2);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-[#1F53C4] uppercase">
              RESULTS
            </p>
            <button
              type="button"
              onClick={returnToQueue}
              className="mt-0.5 mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Results and release / {selectedRecord.submissionCode}
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Candidate assessment report
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {selectedRecord.submissionCode} · {selectedRecord.candidateName} ·{' '}
              {selectedRecord.roleTitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {releaseStatePill(selectedRecord.releaseStatus)}
            <button
              type="button"
              onClick={() => openRecord(selectedRecord, 'release')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Release view
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-[#EEF4FF]/70 px-5 py-3.5">
          <p className="text-xs font-semibold text-[#0F172A]">
            Candidate-facing rubric breakdown
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Displays criterion-level proficiency ratings and constructive
            feedback for {selectedRecord.candidateName}.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6">
              <h2 className="mb-4 text-sm font-bold text-[#0F172A]">
                Criterion proficiency breakdown
              </h2>
              <div className="space-y-4">
                {selectedRecord.firstReview.criteria.map((crit, idx) => {
                  const secCrit = secondCriteria[idx];
                  const avgLevel = secCrit
                    ? ((crit.score + secCrit.score) / 2) as Score1to4
                    : crit.score;
                  const pct = Math.round(((avgLevel - 1) / 3) * 100);
                  return (
                    <div key={crit.id}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0F172A]">
                          {crit.label}{' '}
                          <span className="font-normal text-slate-500">
                            ({crit.weight}%)
                          </span>
                        </span>
                        <span className="font-semibold text-[#1F53C4]">
                          {pct}% · {SCORE_PILL_LABELS[crit.score]}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#1F53C4]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
                <h3 className="text-xs font-bold text-[#0F172A]">
                  Strengths observed
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {selectedRecord.firstReview.notes ||
                    'Demonstrated clear structure, sensible edge-case awareness, and readable implementation across core requirements.'}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
                <h3 className="text-xs font-bold text-[#0F172A]">
                  Growth areas
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {secondNotes ||
                    selectedRecord.secondReview?.notes ||
                    'Continue expanding test coverage around boundary conditions and documenting trade-offs under load.'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Final score summary
              </h2>
              <p className="text-2xl font-bold text-[#1F53C4]">
                {finalScore}/100
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Track: {selectedRecord.trackLabel}
              </p>
              <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">1st review</dt>
                  <dd className="font-semibold text-[#0F172A]">{firstScore}%</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">2nd review</dt>
                  <dd className="font-semibold text-[#0F172A]">{secondScore}%</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-2 text-sm font-bold text-[#0F172A]">
                Submission notes
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                {selectedRecord.releaseNote ||
                  'Verified across two independent assessor passes prior to release.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => openRecord(selectedRecord, 'employer_report')}
            className="rounded-xl bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
          >
            View employer report
          </button>
        </div>
      </div>
    );
  }

  // 5. EMPLOYER ASSESSMENT REPORT VIEW
  if (selectedRecord && mode === 'employer_report') {
    const firstScore = selectedRecord.firstReview.overallScore;
    const secondScore =
      selectedRecord.secondReview?.overallScore ??
      computeWeightedScore100(secondCriteria);
    const finalScore =
      selectedRecord.finalScore ?? Math.round((firstScore + secondScore) / 2);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-[#1F53C4] uppercase">
              RESULTS
            </p>
            <button
              type="button"
              onClick={returnToQueue}
              className="mt-0.5 mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Results and release / {selectedRecord.submissionCode}
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Employer assessment report
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {selectedRecord.submissionCode} · {selectedRecord.candidateName} ·{' '}
              {selectedRecord.roleTitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {releaseStatePill(selectedRecord.releaseStatus)}
            <button
              type="button"
              onClick={() => openRecord(selectedRecord, 'candidate_report')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Candidate view
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-[#EEF4FF]/70 px-5 py-3.5">
          <p className="text-xs font-semibold text-[#0F172A]">
            Calibrated employer evaluation dossier
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Prepared for hiring teams evaluating {selectedRecord.roleTitle} with
            dual-assessor calibration scores.
          </p>
        </div>

        {banner && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-medium text-emerald-800">
            {banner}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Evaluated competencies & weights
                </h2>
                <span className="text-[11px] text-slate-400">
                  {selectedRecord.firstReview.criteria.length} criteria
                </span>
              </div>

              <div className="space-y-3">
                {selectedRecord.firstReview.criteria.map((crit, idx) => {
                  const secCrit = secondCriteria[idx];
                  const isOpen = expandedEmployerCritIds[crit.id] ?? false;
                  return (
                    <div
                      key={crit.id}
                      className="rounded-xl border border-slate-200/80 bg-[#F8FAFC]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedEmployerCritIds((prev) => ({
                            ...prev,
                            [crit.id]: !isOpen,
                          }))
                        }
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs"
                      >
                        <span className="font-semibold text-[#0F172A]">
                          {crit.label} ({crit.weight}%)
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#1F53C4]">
                            {scoreToPercent(crit.score)}%
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-400 transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>
                      {isOpen && (
                        <div className="border-t border-slate-200/70 bg-white px-4 py-3 text-xs text-slate-600">
                          <p>
                            <span className="font-semibold text-[#0F172A]">
                              1st review:
                            </span>{' '}
                            {SCORE_PILL_LABELS[crit.score]}
                          </p>
                          {secCrit && (
                            <p className="mt-1">
                              <span className="font-semibold text-[#0F172A]">
                                2nd review:
                              </span>{' '}
                              {SCORE_PILL_LABELS[secCrit.score]}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-6">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Supporting assessor evidence
              </h2>
              <div className="space-y-2.5 text-xs text-slate-600">
                <div className="rounded-xl bg-[#F8FAFC] p-3.5">
                  <p className="font-semibold text-[#0F172A]">
                    Primary review ({selectedRecord.firstReview.reviewerName})
                  </p>
                  <p className="mt-1">
                    {selectedRecord.firstReview.notes ||
                      'Verified core solution correctness, code clarity, and task completion.'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3.5">
                  <p className="font-semibold text-[#0F172A]">
                    Second review ({reviewerName})
                  </p>
                  <p className="mt-1">
                    {secondNotes ||
                      selectedRecord.secondReview?.notes ||
                      'Independent calibration review completed without unresolved discrepancies.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Calibration score
              </h2>
              <p className="text-2xl font-bold text-[#1F53C4]">
                {finalScore}/100
              </p>
              <dl className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">1st pass</dt>
                  <dd className="font-semibold text-[#0F172A]">{firstScore}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">2nd pass</dt>
                  <dd className="font-semibold text-[#0F172A]">{secondScore}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Role & session details
              </h2>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Submission</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {selectedRecord.submissionCode}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Role</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {selectedRecord.roleTitle}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Duration</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {formatDurationFromSeconds(
                      selectedRecord.telemetry.elapsedSeconds,
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => openRecord(selectedRecord, 'verify_report')}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Verify report
          </button>
          <button
            type="button"
            onClick={() =>
              setBanner(
                `Employer report link prepared for ${selectedRecord.submissionCode} (${finalScore}/100).`,
              )
            }
            className="rounded-xl bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
          >
            Share report
          </button>
        </div>
      </div>
    );
  }

  // 6. REPORT VERIFICATION VIEW
  if (mode === 'verify_report') {
    const matchedRecord =
      records.find(
        (r) =>
          r.submissionCode.trim().toLowerCase() ===
          lookupCode.trim().toLowerCase(),
      ) ?? selectedRecord;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-wider text-[#1F53C4] uppercase">
              RESULTS
            </p>
            <button
              type="button"
              onClick={returnToQueue}
              className="mt-0.5 mb-1 inline-flex items-center gap-1 text-xs font-medium text-[#1F53C4] hover:underline"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Results and release
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Report verification
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Verify authenticity, dual-review status, and release timestamp of an
              assessment report.
            </p>
          </div>
          {matchedRecord && releaseStatePill(matchedRecord.releaseStatus)}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Verify submission code
              </h2>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={lookupCode}
                  onChange={(e) => {
                    setLookupCode(e.target.value);
                    setVerificationStatus('idle');
                  }}
                  placeholder="Enter submission code (e.g. SUB-3014)"
                  className="flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#0F172A] focus:border-[#1F53C4] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const found = records.find(
                      (r) =>
                        r.submissionCode.trim().toLowerCase() ===
                        lookupCode.trim().toLowerCase(),
                    );
                    setVerificationStatus(found ? 'verified' : 'not_found');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1944A3]"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  <span>Verify</span>
                </button>
              </div>

              {verificationStatus === 'not_found' && (
                <p className="mt-3 text-xs text-amber-700">
                  No matching submission code found in current records.
                </p>
              )}
            </div>

            {matchedRecord && (
              <div className="rounded-2xl border border-slate-200/90 bg-white p-6">
                <h2 className="mb-4 text-sm font-bold text-[#0F172A]">
                  Verified report record
                </h2>
                <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-400">Submission code</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F172A]">
                      {matchedRecord.submissionCode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Candidate</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F172A]">
                      {matchedRecord.candidateName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Role</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F172A]">
                      {matchedRecord.roleTitle}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Release status</dt>
                    <dd className="mt-0.5 font-semibold text-[#0F172A]">
                      {matchedRecord.releaseStatus}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          <div className="space-y-5 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-2 text-sm font-bold text-[#0F172A]">
                Integrity status
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                {verificationStatus === 'verified' && matchedRecord
                  ? `Record ${matchedRecord.submissionCode} is present in the assessment ledger with first review score ${matchedRecord.firstReview.overallScore}/100.`
                  : 'Enter a submission code and select Verify to inspect its current ledger record.'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold text-[#0F172A]">
                Audit summary
              </h2>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">1st reviewer</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {matchedRecord?.firstReview.reviewerName ?? '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">2nd reviewer</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {matchedRecord?.secondReview?.reviewerName ?? reviewerName}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Released at</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {matchedRecord?.releasedAt
                      ? new Date(matchedRecord.releasedAt).toLocaleDateString()
                      : 'Pending release'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 7. RESULTS AND RELEASE QUEUE (FIGMA TARGET LAYOUT)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold tracking-wider text-[#1F53C4] uppercase">
            RESULTS
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#0F172A]">
            Results and release
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Assign second reviewers, complete calibration scoring, confirm
            release, and inspect candidate or employer reports.
          </p>
        </div>

        <button
          type="button"
          onClick={openStandaloneVerification}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Verify report
        </button>
      </div>

      {/* Top 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <p className="text-xs font-medium text-slate-600">Not ready</p>
          <p className="mt-2 text-2xl font-bold text-[#1F53C4]">
            {summaryCounts.notReady}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <p className="text-xs font-medium text-slate-600">Released</p>
          <p className="mt-2 text-2xl font-bold text-[#1F53C4]">
            {summaryCounts.released}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <p className="text-xs font-medium text-slate-600">Ready to release</p>
          <p className="mt-2 text-2xl font-bold text-[#1F53C4]">
            {summaryCounts.readyToRelease}
          </p>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-medium text-emerald-800">
          {banner}
        </div>
      )}

      {/* Results Queue Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white">
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
          <h2 className="text-sm font-bold text-[#0F172A]">Results queue</h2>
          <span className="text-[11px] text-slate-400">
            {filteredRecords.length} records shown
          </span>
        </div>

        <div className="flex flex-col gap-3 px-5 pb-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by result, report, or anonymous ID"
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#1F53C4] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as QueueFilterState)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#1F53C4] focus:outline-none"
          >
            <option value="all">All release states</option>
            <option value="blocked">Blocked</option>
            <option value="ready_to_release">Ready to release</option>
            <option value="released">Released</option>
          </select>

          <select
            value={openingFilter}
            onChange={(e) => setOpeningFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#1F53C4] focus:outline-none"
          >
            <option value="all">All openings</option>
            {openingOptions.map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-y border-slate-100 bg-[#F8FAFC]/80 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3">Submission</th>
                <th className="px-5 py-3">Job opening/Assessment</th>
                <th className="px-5 py-3">Review gate</th>
                <th className="px-5 py-3">Release status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecords.map((rec) => {
                const isReady = rec.releaseStatus === 'ready_to_release';
                const isReleased = rec.releaseStatus === 'released';
                return (
                  <tr key={rec.submissionCode} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                      {rec.submissionCode} · {rec.candidateName}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      <p className="font-medium text-[#0F172A]">
                        {rec.roleTitle}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {rec.trackLabel}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">
                      {getReviewGateLabel(rec)}
                    </td>
                    <td className="px-5 py-3.5">
                      {releaseStatePill(rec.releaseStatus)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {isReady ? (
                        <button
                          type="button"
                          onClick={() => openRecord(rec, 'release')}
                          className="inline-flex items-center gap-1 font-semibold text-[#1F53C4] hover:underline"
                        >
                          <span>Release report</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      ) : isReleased ? (
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              openRecord(rec, 'candidate_report')
                            }
                            className="font-semibold text-[#1F53C4] hover:underline"
                          >
                            Candidate report
                          </button>
                          <button
                            type="button"
                            onClick={() => openRecord(rec, 'employer_report')}
                            className="font-semibold text-[#1F53C4] hover:underline"
                          >
                            Employer report
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openRecord(rec, 'score')}
                          className="inline-flex items-center gap-1 font-semibold text-[#1F53C4] hover:underline"
                        >
                          <span>View reviews</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3.5 text-[11px] text-slate-500">
          <span>
            Release is blocked while a required review, moderation, or approval
            is outstanding
          </span>
          <div className="inline-flex items-center gap-2">
            <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-semibold text-[#0F172A]">1</span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default SecondReviewReleaseWorkflow;