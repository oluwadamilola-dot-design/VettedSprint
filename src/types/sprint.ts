export type UserRole = 'candidate' | 'employer' | 'admin';

export type SprintTrackId =
  | 'frontend'
  | 'backend'
  | 'cybersecurity'
  | 'uiux'
  | 'data-analysis'
  | 'data-science'
  | 'product-management'
  | 'virtual-assistance';

export interface RubricCriterion {
  id: string;
  title: string;
  description: string;
  maxPoints: number;
}

export interface SprintTask {
  id: string;
  title: string;
  track: SprintTrackId;
  difficulty: 'Foundational' | 'Intermediate' | 'Advanced';
  durationMinutes: number;
  briefSummary: string;
  deliverables: string[];
  rubric: RubricCriterion[];
}

export interface IntegrityTelemetry {
  tabSwitchCount: number;
  blockedPasteCount: number;
  lastBlurAt: string | null;
  submittedInBrowser: boolean;
}

export interface SprintSubmission {
  id: string;
  sprintId: string;
  candidateId: string;
  candidateName: string;
  track: SprintTrackId;
  artifactPayload: Record<string, unknown>;
  explanationOfApproach: string;
  telemetry: IntegrityTelemetry;
  status: 'submitted' | 'in_review' | 'calibrated' | 'released';
  submittedAt: string;
}

export interface CriterionScore {
  criterionId: string;
  score: number;
  assessorNote: string;
}

export interface VerifiedFeedbackReport {
  id: string;
  submissionId: string;
  verificationToken: string;
  isRevoked: boolean;
  candidateName: string;
  roleTitle: string;
  track: SprintTrackId;
  overallScore: number;
  maxScore: number;
  criterionScores: CriterionScore[];
  summaryFeedback: string;
  telemetry: IntegrityTelemetry;
  releasedAt: string;
}