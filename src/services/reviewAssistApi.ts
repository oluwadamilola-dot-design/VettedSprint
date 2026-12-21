export type ScoreLevel = 1 | 2 | 3 | 4;

export interface RubricCriterionInput {
  id: string;
  title: string;
  weight?: number;
  guidance?: string;
}

export interface ReviewHelperRequestPayload {
  assignment_id: string;
  submission_id: string;
  task_id?: string;
  version_id?: string;
  candidate_explanation?: string;
  content_excerpt?: string;
  criteria: RubricCriterionInput[];
}

export interface NormalizedCriterionSuggestion {
  criterionId: string;
  suggestedLevel: ScoreLevel;
  checklist: string[];
  reason: string;
  confidence?: 'high' | 'medium' | 'low' | string;
  missingEvidenceNote?: string;
}

export interface ReviewHelperResponse {
  suggestions: Record<string, NormalizedCriterionSuggestion>;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const MAX_EXCERPT_CHARS = 12000;

function resolveAuthToken(explicit?: string): string | null {
  if (explicit?.trim()) return explicit.trim();
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem('vettedsprint_admin_token') ||
    localStorage.getItem('vettedsprint_token') ||
    null
  );
}

function clampScoreLevel(value: unknown): ScoreLevel {
  const num = Number(value);
  if (!Number.isFinite(num)) return 3;
  const rounded = Math.round(num);
  if (rounded <= 1) return 1;
  if (rounded === 2) return 2;
  if (rounded === 3) return 3;
  return 4;
}

function normalizeSingleSuggestion(
  criterionId: string,
  raw: Record<string, unknown>,
): NormalizedCriterionSuggestion {
  const rawLevel =
    raw.recommended_level ??
    raw.suggested_score ??
    raw.score ??
    raw.level ??
    3;

  const rawBullets =
    raw.quick_checks ?? raw.evidence_bullets ?? raw.checklist ?? [];
  const checklist = Array.isArray(rawBullets)
    ? rawBullets.map((item) => String(item)).filter(Boolean)
    : [];

  const reason = String(
    raw.reason ??
      raw.rationale ??
      raw.summary ??
      'Advisory rubric check generated for reviewer verification.',
  );

  const confidence =
    typeof raw.confidence === 'string' && raw.confidence.trim()
      ? raw.confidence.trim()
      : undefined;

  const missingEvidenceNote =
    typeof raw.missing_evidence_note === 'string' &&
    raw.missing_evidence_note.trim()
      ? raw.missing_evidence_note.trim()
      : undefined;

  return {
    criterionId,
    suggestedLevel: clampScoreLevel(rawLevel),
    checklist,
    reason,
    confidence,
    missingEvidenceNote,
  };
}

function parseReviewHelperResponse(
  data: unknown,
  fallbackCriteria: RubricCriterionInput[],
): ReviewHelperResponse {
  const suggestions: Record<string, NormalizedCriterionSuggestion> = {};
  const obj = (data && typeof data === 'object'
    ? data
    : {}) as Record<string, unknown>;

  const rawList = Array.isArray(obj.criteria)
    ? obj.criteria
    : Array.isArray(obj.suggestions)
      ? obj.suggestions
      : null;

  if (rawList) {
    for (const entry of rawList) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as Record<string, unknown>;
      const id = String(
        item.criterion_id ?? item.id ?? item.criterionId ?? '',
      ).trim();
      if (id) {
        suggestions[id] = normalizeSingleSuggestion(id, item);
      }
    }
  } else if (obj.suggestions && typeof obj.suggestions === 'object') {
    for (const [id, val] of Object.entries(
      obj.suggestions as Record<string, unknown>,
    )) {
      if (val && typeof val === 'object') {
        suggestions[id] = normalizeSingleSuggestion(
          id,
          val as Record<string, unknown>,
        );
      }
    }
  }

  for (const crit of fallbackCriteria) {
    if (!suggestions[crit.id]) {
      suggestions[crit.id] = {
        criterionId: crit.id,
        suggestedLevel: 3,
        checklist: ['No automated check returned for this criterion'],
        reason: 'Review submitted evidence manually against the 1–4 rubric.',
      };
    }
  }

  return { suggestions };
}

export async function fetchReviewHelperSuggestions(
  payload: ReviewHelperRequestPayload,
  options?: {
    endpoint?: string;
    signal?: AbortSignal;
    authToken?: string;
  },
): Promise<ReviewHelperResponse> {
  const rawEndpoint = options?.endpoint ?? '/api/v1/review-helper';
  const endpoint = /^https?:\/\//i.test(rawEndpoint)
    ? rawEndpoint
    : `${API_BASE}${rawEndpoint}`;

  const clampedExcerpt = payload.content_excerpt
    ? payload.content_excerpt.slice(0, MAX_EXCERPT_CHARS)
    : undefined;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = resolveAuthToken(options?.authToken);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal: options?.signal,
    body: JSON.stringify({
      ...payload,
      content_excerpt: clampedExcerpt,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(
      `Review helper request failed (${response.status}): ${
        errorText || response.statusText
      }`,
    );
  }

  const rawText = await response.text().catch(() => '');
  if (!rawText.trim()) {
    return parseReviewHelperResponse({}, payload.criteria);
  }

  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error('Review helper returned non-JSON response.');
  }

  return parseReviewHelperResponse(data, payload.criteria);
}