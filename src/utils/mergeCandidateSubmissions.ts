import type { SubmissionRecord } from '../api/submissionsApi';
import type { SprintSubmissionRecord as CandidateSubmissionRecord } from './candidateTracks';
import type { SprintSubmissionRecord as StorageSubmissionRecord } from './sprintSubmissions';

export type SubmissionDisplayStatus = 'draft' | 'submitted';

export type MergeableSubmissionRecord =
  | CandidateSubmissionRecord
  | StorageSubmissionRecord;

export function getSubmissionStatusLabel(
  remoteStatus?: string,
  submittedAt?: string,
): SubmissionDisplayStatus {
  if (remoteStatus === 'draft') return 'draft';
  if (
    remoteStatus === 'locked' ||
    remoteStatus === 'verified' ||
    remoteStatus === 'submitted' ||
    Boolean(submittedAt)
  ) {
    return 'submitted';
  }
  return 'draft';
}

export function mergeCandidateSubmissions(
  localItems: ReadonlyArray<MergeableSubmissionRecord>,
  remoteItems: SubmissionRecord[],
): CandidateSubmissionRecord[] {
  const byId = new Map<string, CandidateSubmissionRecord>();

  for (const item of localItems) {
    if (item.submissionId) {
      byId.set(item.submissionId, {
        ...(item as CandidateSubmissionRecord),
        files: Array.isArray(item.files) ? (item.files as unknown[]) : [],
      });
    }
  }

  for (const remote of remoteItems) {
    if (!remote.submissionId) continue;
    const prev = byId.get(remote.submissionId);

    const merged: CandidateSubmissionRecord = {
      ...(prev ?? ({} as CandidateSubmissionRecord)),
      submissionId: remote.submissionId,
      sprintId: remote.sprintId ?? prev?.sprintId ?? 'sprint-default',
      reportId: prev?.reportId ?? `report-${remote.submissionId}`,
      roleTitle: remote.roleTitle ?? prev?.roleTitle ?? 'Sprint Role',
      trackLabel: prev?.trackLabel ?? 'Backend Sprint',
      submittedAt:
        remote.submittedAt ??
        remote.updatedAt ??
        prev?.submittedAt ??
        new Date().toISOString(),
      elapsedSeconds: remote.elapsedSeconds ?? prev?.elapsedSeconds ?? 0,
      completedDeliverables: prev?.completedDeliverables ?? 0,
      totalDeliverables: prev?.totalDeliverables ?? 0,
      files: Array.isArray(remote.files)
        ? remote.files
        : (prev?.files ?? []),
      approachExplanation:
        remote.approachExplanation ??
        remote.responseText ??
        prev?.approachExplanation ??
        '',
      notes:
        remote.approachExplanation ??
        remote.responseText ??
        prev?.notes ??
        '',
    };

    byId.set(remote.submissionId, merged);
  }

  return Array.from(byId.values()).sort((a, b) =>
    (b.submittedAt || '').localeCompare(a.submittedAt || ''),
  );
}