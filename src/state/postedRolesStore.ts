export interface PublishedRole {
  id: string;
  title: string;
  company: string;
  track: string;
  durationDays: number;
  locationOrMode: string;
  compensation?: string;
  summary: string;
  status: 'published' | 'draft';
  publishedAt: string;
  applicantsCount: number;
}

const STORAGE_KEY = 'vettedsprint_published_roles';

export function getStoredRoles(): PublishedRole[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredRoles(roles: PublishedRole[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(roles));
  window.dispatchEvent(new Event('vettedsprint_roles_updated'));
}

export function publishEmployerRole(
  input: Omit<PublishedRole, 'id' | 'status' | 'publishedAt' | 'applicantsCount'>,
): PublishedRole {
  const newRole: PublishedRole = {
    ...input,
    id: `role_${Date.now()}`,
    status: 'published',
    publishedAt: new Date().toISOString(),
    applicantsCount: 0,
  };
  const current = getStoredRoles();
  saveStoredRoles([newRole, ...current]);
  return newRole;
}

export function getPublishedCandidateRoles(): PublishedRole[] {
  return getStoredRoles().filter((role) => role.status === 'published');
}