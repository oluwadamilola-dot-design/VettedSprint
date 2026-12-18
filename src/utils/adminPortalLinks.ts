export type AdminTab =
  | 'overview'
  | 'submissions'
  | 'candidates'
  | 'employers'
  | 'jobs'
  | 'sprints'
  | 'shortlists';

export interface AdminLinkOptions {
  tab?: AdminTab;
  focusId?: string | number;
  draftId?: string | number;
  sprintId?: string;
  candidateId?: string | number;
  view?: 'score' | 'dossier';
}

export function buildAdminConsoleUrl(options: AdminLinkOptions = {}): string {
  const params = new URLSearchParams();
  if (options.tab) params.set('tab', options.tab);
  if (options.focusId !== undefined) params.set('focus', String(options.focusId));
  if (options.draftId !== undefined) params.set('draft', String(options.draftId));
  if (options.sprintId) params.set('sprint', options.sprintId);
  if (options.candidateId !== undefined) {
    params.set('candidate', String(options.candidateId));
  }
  const query = params.toString();
  return query ? `/admin?${query}` : '/admin';
}

export function buildAdminScoreUrl(
  submissionId: string | number,
  options: Omit<AdminLinkOptions, 'tab' | 'focusId'> = {},
): string {
  const params = new URLSearchParams();
  if (options.sprintId) params.set('sprint', options.sprintId);
  if (options.candidateId !== undefined) {
    params.set('candidate', String(options.candidateId));
  }
  if (options.view) params.set('view', options.view);
  const query = params.toString();
  return query
    ? `/admin/score/${encodeURIComponent(String(submissionId))}?${query}`
    : `/admin/score/${encodeURIComponent(String(submissionId))}`;
}