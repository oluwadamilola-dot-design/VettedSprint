export type Score1to4 = 1 | 2 | 3 | 4;

export interface CriterionScoreItem {
  id: string;
  label: string;
  weight: number;
  score: Score1to4;
}

export interface ReviewPassSummary {
  reviewerName: string;
  reviewerRole: string;
  submittedAt?: string;
  overallScore: number; // 0-100 scale
  criteria: CriterionScoreItem[];
  notes?: string;
}

export interface SecondReviewAssignmentData {
  reviewerName: string;
  reviewerRole: string;
  dueDate?: string;
  assignmentNote?: string;
  submittedAt?: string;
  overallScore?: number; // 0-100 scale
  criteria?: CriterionScoreItem[];
  notes?: string;
}

export interface SubmissionTelemetry {
  elapsedSeconds: number;
  exitCount: number;
  pasteCount: number;
}

export type SecondReviewStatus = 'unassigned' | 'assigned' | 'completed';

export type ReleaseWorkflowStatus =
  | 'second_review_needed'
  | 'ready_to_release'
  | 'released';

export interface SubmissionReleaseRecord {
  submissionCode: string;
  candidateName: string;
  roleTitle: string;
  trackLabel: string;
  submittedLabel: string;
  secondReviewStatus: SecondReviewStatus;
  releaseStatus: ReleaseWorkflowStatus;
  firstReview: ReviewPassSummary;
  secondReview?: SecondReviewAssignmentData;
  telemetry: SubmissionTelemetry;
  finalScore?: number;
  releasedAt?: string;
  releaseNote?: string;
}

export const SECOND_REVIEW_CRITERION_LABELS = [
  'Problem Decomposition & Approach',
  'Implementation Quality & Edge Cases',
  'Technical Communication & Tradeoffs',
] as const;

export function computeWeightedScore100(criteria: CriterionScoreItem[]): number {
  if (!criteria.length) return 0;
  const totalWeight = criteria.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) return 0;

  // Each 1-4 score maps linearly to 0-100 via ((score - 1) / 3) * 100
  const weightedSum = criteria.reduce((sum, item) => {
    const normalized100 = ((item.score - 1) / 3) * 100;
    return sum + normalized100 * item.weight;
  }, 0);

  return Math.round(weightedSum / totalWeight);
}

export function formatDurationFromSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}