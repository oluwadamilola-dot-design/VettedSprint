import { upsertShortlistRecord } from './shortlistSync';

export function publishShortlistedCandidateToAdmin(payload: {
  id: string;
  submissionId: string;
  candidateId?: string;
  candidateEmail?: string;
  candidateName?: string;
  employerId: string;
  jobId: string;
  stage: 'shortlisted' | 'reviewing' | 'interview';
  updatedAt: string;
}) {
  // ...existing admin sync code...
  upsertShortlistRecord('employer', {
    id: payload.id,
    submissionId: payload.submissionId,
    candidateId: payload.candidateId,
    candidateEmail: payload.candidateEmail,
    candidateName: payload.candidateName,
    employerId: payload.employerId,
    jobId: payload.jobId,
    stage: payload.stage,
    updatedAt: payload.updatedAt,
  });
}