import type { TaskRecord, TaskVersionRecord } from '../api/tasksApi';
import type { JobOpeningItem, TrackFilter } from './candidateTracks';

export type VersionedJobOpening = JobOpeningItem & {
  taskId?: string;
  taskVersionId?: string;
  taskVersionNumber?: number;
};

function normalizeKey(value?: string): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function selectPublishedVersion(task: TaskRecord): TaskVersionRecord | null {
  const versions = Array.isArray(task.versions) ? task.versions : [];

  if (task.activeVersionId) {
    const active = versions.find(
      (v) => v.versionId === task.activeVersionId && v.status === 'published',
    );
    if (active) return active;
  }

  const publishedVersions = versions
    .filter((v) => v.status === 'published')
    .sort((a, b) => {
      const aNum = a.versionNumber ?? 0;
      const bNum = b.versionNumber ?? 0;
      if (aNum !== bNum) return bNum - aNum;
      return (b.publishedAt ?? b.updatedAt ?? '').localeCompare(
        a.publishedAt ?? a.updatedAt ?? '',
      );
    });

  return publishedVersions[0] ?? null;
}

function inferTrackFilter(trackLabel: string): TrackFilter {
  const normalized = normalizeKey(trackLabel);
  if (normalized.includes('design') || normalized.includes('ux')) {
    return 'Product Design';
  }
  if (normalized.includes('product') || normalized.includes('pm')) {
    return 'Product Management';
  }
  if (normalized.includes('data') || normalized.includes('analytics')) {
    return 'Data & Analytics';
  }
  if (normalized.includes('front')) {
    return 'Frontend Engineering';
  }
  if (normalized.includes('back') || normalized.includes('full')) {
    return 'Backend Engineering';
  }
  return 'All roles';
}

export function getRemoteTaskId(job: VersionedJobOpening): string | null {
  if (job.taskId?.trim()) return job.taskId.trim();
  if (job.id.startsWith('task-')) {
    return job.id.slice('task-'.length).trim() || null;
  }
  if (
    /^[a-z0-9_-]{6,}$/i.test(job.sprintId) &&
    job.sprintBadge === 'Published'
  ) {
    return job.sprintId;
  }
  return null;
}

export function mapTaskRecordToJobOpening(
  task: TaskRecord,
  existing?: VersionedJobOpening,
): VersionedJobOpening | null {
  const published = selectPublishedVersion(task);
  if (!published) return null;

  const trackLabel =
    published.trackLabel?.trim() ||
    task.trackLabel?.trim() ||
    existing?.trackLabel ||
    'General Sprint';

  const durationMinutes = published.durationMinutes ?? 30;
  const durationLabel =
    existing?.durationLabel || `~${durationMinutes}-minute sprint`;

  const starterResources =
    published.starterResources && published.starterResources.length > 0
      ? published.starterResources.map((res) => ({
          file: res.fileName,
          tag: res.tag || 'Starter',
        }))
      : existing?.starterResources ?? [];

  const rubric =
    published.rubric && published.rubric.length > 0
      ? published.rubric.map((criterion) => ({
          title: criterion.title,
          weight:
            typeof criterion.weight === 'number'
              ? `${criterion.weight}%`
              : String(criterion.weight),
          description: criterion.description || '',
        }))
      : existing?.rubric ?? [];

  const sprintId = existing?.sprintId || task.slug || task.taskId;
  const title =
    published.title?.trim() ||
    task.title?.trim() ||
    existing?.title ||
    'Sprint Role';

  return {
    ...(existing ?? ({} as JobOpeningItem)),
    id: existing?.id || `task-${task.taskId}`,
    sprintId,
    title,
    sprintName: `${title} · v${published.versionNumber ?? 1}`,
    track: existing?.track || inferTrackFilter(trackLabel),
    trackLabel,
    companyAndLocation:
      task.companyOrOrg?.trim() ||
      existing?.companyAndLocation ||
      'VettedSprint Employer',
    compensation: existing?.compensation ?? '',
    description:
      published.description?.trim() ||
      existing?.description ||
      'Practical role-based sprint published by the hiring team.',
    durationLabel,
    sprintBadge: existing?.sprintBadge || 'Published',
    sprintBadgeTone: existing?.sprintBadgeTone || 'teal',
    applicantsCount: existing?.applicantsCount ?? 0,
    instructions:
      published.instructions && published.instructions.length > 0
        ? published.instructions
        : existing?.instructions ?? [],
    starterResources,
    rubric,
    taskId: task.taskId,
    taskVersionId: published.versionId,
    taskVersionNumber: published.versionNumber ?? 1,
  };
}

export function mergeEmployerTasks(
  baseJobs: ReadonlyArray<VersionedJobOpening>,
  remoteTasks: ReadonlyArray<TaskRecord>,
): VersionedJobOpening[] {
  const bySprintOrId = new Map<string, VersionedJobOpening>();

  for (const job of baseJobs) {
    const key = normalizeKey(job.sprintId || job.id);
    if (key) bySprintOrId.set(key, job);
  }

  for (const task of remoteTasks) {
    if (!task.taskId) continue;

    const existing =
      bySprintOrId.get(normalizeKey(task.slug)) ??
      bySprintOrId.get(normalizeKey(task.taskId)) ??
      bySprintOrId.get(normalizeKey(`task-${task.taskId}`));

    const mapped = mapTaskRecordToJobOpening(task, existing);
    if (!mapped) continue;

    const key = normalizeKey(mapped.sprintId || mapped.id);
    bySprintOrId.set(key, mapped);
  }

  return Array.from(bySprintOrId.values());
}