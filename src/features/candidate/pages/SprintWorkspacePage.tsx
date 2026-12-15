import { useEffect, useMemo, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import {
  Play,
  FileCode2,
  FileText,
  Database,
  Layers,
  CalendarClock,
  Users,
  ShieldCheck,
  Folder,
  FolderOpen,
  Search,
  GitBranch,
  CheckCircle2,
  Circle,
  ChevronDown,
  ChevronRight,
  Monitor,
  Smartphone,
  Sparkles,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';

type BriefSubTab = 'instructions' | 'requirements' | 'criteria';
type ConsoleTab = 'problems' | 'output' | 'terminal';
type ActivityRailTab = 'explorer' | 'search' | 'git';
type DeliverableKey = 'setup' | 'core' | 'edge' | 'checks' | 'approach';
export type StackWorkspaceKind =
  | 'code'
  | 'sql-analytics'
  | 'product-spec'
  | 'ux-flow'
  | 'va-triage'
  | 'hr-rubric'
  | 'ops-sla';

interface WorkspaceFile {
  name: string;
  language: string;
  content: string;
}

interface DeliverableItem {
  key: DeliverableKey;
  label: string;
  autoCompleted: boolean;
  manualOverride?: boolean;
}

type UxArtboardStateId = 'empty' | 'uploading' | 'error' | 'verified';

interface UxArtboardState {
  id: UxArtboardStateId;
  label: string;
  stepBadge: string;
  title: string;
  helper: string;
  ctaLabel: string;
  secondaryLabel: string;
  tone: 'neutral' | 'info' | 'error' | 'success';
}

interface StackWorkspaceConfig {
  id: string;
  reportId: string;
  trackLabel: string;
  roleTitle: string;
  stackBadge: string;
  rootFolder: string;
  workspaceKind: StackWorkspaceKind;
  actionButtonLabel: string;
  workflowHeading: string;
  checklistHeading: string;
  canvasHeading: string;
  canvasPlaceholder: string;
  approachPlaceholder: string;
  briefTitle: string;
  objective: string;
  workflowSummary: string;
  requirements: string[];
  criteria: { label: string; weight: string; detail: string }[];
  files: WorkspaceFile[];
}

interface WorkspaceLocationState {
  readOnly?: boolean;
  submissionId?: string | null;
}

function hasStartedAssessment(requestedSprintId?: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const started =
      sessionStorage.getItem('vettedsprint_started_assessment') === 'true';
    const activeSprintId =
      sessionStorage.getItem('vettedsprint_active_sprint_id')?.trim() || '';

    if (!started || !activeSprintId) {
      return false;
    }

    if (requestedSprintId && requestedSprintId !== activeSprintId) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

const UX_ARTBOARD_STATES: UxArtboardState[] = [
  {
    id: 'empty',
    label: 'Empty',
    stepBadge: 'Step 2 of 4 · Upload ID',
    title: 'Upload government-issued ID',
    helper:
      'Provide a clear photo or PDF of your NIN slip, driver’s license, or passport (max 5 MB).',
    ctaLabel: 'Select Document',
    secondaryLabel: 'Save & Finish Later',
    tone: 'neutral',
  },
  {
    id: 'uploading',
    label: 'Uploading',
    stepBadge: 'Step 2 of 4 · Scanning',
    title: 'Uploading & checking legibility...',
    helper: 'Verifying document clarity and edge alignment. Keep this tab open.',
    ctaLabel: 'Uploading...',
    secondaryLabel: 'Cancel Upload',
    tone: 'info',
  },
  {
    id: 'error',
    label: 'Error',
    stepBadge: 'Step 2 of 4 · Needs Retry',
    title: 'Document scan needs attention',
    helper:
      'Glare covered the expiry date. Retake in bright, even light with all four corners visible.',
    ctaLabel: 'Retake Scan',
    secondaryLabel: 'Switch ID Type',
    tone: 'error',
  },
  {
    id: 'verified',
    label: 'Verified',
    stepBadge: 'Step 2 of 4 · Complete',
    title: 'Identity document verified',
    helper:
      'Your ID passed checks and your form state is saved. Continue to payout preferences.',
    ctaLabel: 'Continue to Step 3',
    secondaryLabel: 'Replace Document',
    tone: 'success',
  },
];

const STACK_WORKSPACES: Record<string, StackWorkspaceConfig> = {
  'sprint-1': {
    id: 'sprint-1',
    reportId: 'rep-rate-limiter',
    trackLabel: 'Backend Engineering',
    roleTitle: 'Backend Engineer',
    stackBadge: 'Node.js · TypeScript · Middleware',
    rootFolder: 'api',
    workspaceKind: 'code',
    actionButtonLabel: 'Run tests',
    workflowHeading: 'Service & Store Scope',
    checklistHeading: 'Engineering Deliverables',
    canvasHeading: 'Rate-Limiter Middleware',
    canvasPlaceholder: '',
    approachPlaceholder:
      'Explain your token-bucket refill math, burst & 429 Retry-After behavior, store adapter boundaries, and concurrency tradeoffs...',
    briefTitle: 'Task Brief: API Rate-Limiter',
    objective:
      'Build a token-bucket rate limiter middleware in TypeScript (~30 min sprint) that controls burst traffic per API key and returns clear backoff headers when depleted.',
    workflowSummary:
      'Integrate TokenBucketLimiter cleanly with the checkout request path and keep bucket persistence behind an async getOrCreate / save store interface.',
    requirements: [
      'Enforce per-API-key burst capacity (default 20 tokens) and steady token refill over elapsed time.',
      'Return HTTP 429 signaling when tokens are exhausted along with remaining count and Retry-After seconds.',
      'Keep bucket lookup and persistence decoupled behind an async getOrCreate / save adapter.',
    ],
    criteria: [
      {
        label: 'Correctness & Edge Cases',
        weight: '40%',
        detail:
          'Accurate token refill, burst limits, zero/negative elapsed guards, and 429 backoff.',
      },
      {
        label: 'Code Clarity & Structure',
        weight: '35%',
        detail:
          'Strong TypeScript types, clean module separation, and store abstraction.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Clear reasoning on race conditions, burst handling, and distributed scale.',
      },
    ],
    files: [
      {
        name: 'rateLimiter.ts',
        language: 'TypeScript',
        content: `export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
}

export class TokenBucketLimiter {
  constructor(private capacity = 20, private refillPerSec = 4) {}

  async consume(apiKey: string, now = Date.now()): Promise<RateLimitResult> {
    const bucket = await this.store.getOrCreate(apiKey, this.capacity, now);
    const elapsed = (now - bucket.lastRefill) / 1000;
    const tokens = Math.min(this.capacity, bucket.tokens + elapsed * this.refillPerSec);

    if (tokens < 1) {
      return { allowed: false, remaining: 0, retryAfterSeconds: 2 };
    }
    await this.store.save(apiKey, { tokens: tokens - 1, lastRefill: now });
    return { allowed: true, remaining: Math.floor(tokens - 1) };
  }
}`,
      },
      {
        name: 'storeAdapter.ts',
        language: 'TypeScript',
        content: `export interface BucketRecord {
  tokens: number;
  lastRefill: number;
}

export interface RateLimitStore {
  getOrCreate(key: string, capacity: number, now: number): Promise<BucketRecord>;
  save(key: string, record: BucketRecord): Promise<void>;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private buckets = new Map<string, BucketRecord>();

  async getOrCreate(key: string, capacity: number, now: number): Promise<BucketRecord> {
    const existing = this.buckets.get(key);
    if (existing) return existing;
    const fresh = { tokens: capacity, lastRefill: now };
    this.buckets.set(key, fresh);
    return fresh;
  }

  async save(key: string, record: BucketRecord): Promise<void> {
    this.buckets.set(key, record);
  }
}`,
      },
      {
        name: 'rateLimiter.test.ts',
        language: 'TypeScript',
        content: `import { TokenBucketLimiter } from './rateLimiter';
import { MemoryRateLimitStore } from './storeAdapter';

describe('TokenBucketLimiter', () => {
  it('allows requests within burst capacity and decrements remaining tokens', async () => {
    const store = new MemoryRateLimitStore();
    const limiter = new TokenBucketLimiter(20, 4);
    (limiter as unknown as { store: MemoryRateLimitStore }).store = store;

    const res = await limiter.consume('key_lagos_01', 1_700_000_000_000);
    expect(res.allowed).toBe(true);
    expect(res.remaining).toBe(19);
  });
});`,
      },
    ],
  },
  'sprint-2': {
    id: 'sprint-2',
    reportId: 'rep-funnel-diagnostics',
    trackLabel: 'Data Analysis',
    roleTitle: 'Data Analyst',
    stackBadge: 'SQL · Funnel Cohorts · Experimentation',
    rootFolder: 'analytics',
    workspaceKind: 'sql-analytics',
    actionButtonLabel: 'Run SQL checks',
    workflowHeading: 'Data Quality & Cohort Scope',
    checklistHeading: 'Analytics Deliverables',
    canvasHeading: 'Funnel Diagnostics & Experiment Notes',
    canvasPlaceholder:
      'Document checkout stage drop-offs, cohort comparisons (device & payment method), experiment hypothesis, primary metric, and guardrails...',
    approachPlaceholder:
      'Explain your session deduplication logic, funnel drop-off findings, experiment design, and statistical/guardrail tradeoffs...',
    briefTitle: 'Task Brief: Checkout Funnel SQL',
    objective:
      'Diagnose where merchants drop off during checkout using event logs and propose a measurable product experiment backed by clean SQL queries.',
    workflowSummary:
      'Deduplicate checkout events per session before computing stage conversion so payment retries or refresh loops do not distort funnel rates.',
    requirements: [
      'Compute stage-by-stage conversion and drop-off rates across checkout steps.',
      'Segment conversion by payment method and device cohort with safe division (no divide-by-zero).',
      'Define a clear primary conversion metric, guardrail metrics, and rollout criteria.',
    ],
    criteria: [
      {
        label: 'Analytical Rigor & Edge Cases',
        weight: '40%',
        detail:
          'Accurate session deduplication, funnel math, and null/zero guards.',
      },
      {
        label: 'SQL Structure & Clarity',
        weight: '35%',
        detail:
          'Readable CTEs, clear column aliases, and reproducible cohort breakdowns.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Sound experiment framing, guardrail selection, and decision criteria.',
      },
    ],
    files: [
      {
        name: 'checkout_funnel.sql',
        language: 'SQL',
        content: `WITH deduped_events AS (
  SELECT
    session_id,
    payment_method,
    device_type,
    step_name,
    MIN(event_ts) AS first_step_ts
  FROM checkout_events
  GROUP BY 1, 2, 3, 4
)
SELECT
  payment_method,
  device_type,
  COUNT(*) FILTER (WHERE step_name = 'checkout_started') AS started,
  COUNT(*) FILTER (WHERE step_name = 'payment_succeeded') AS succeeded
FROM deduped_events
GROUP BY 1, 2;`,
      },
      {
        name: 'conversion_rate.sql',
        language: 'SQL',
        content: `SELECT
  device_type,
  ROUND(
    100.0 * COUNT(*) FILTER (WHERE step_name = 'payment_succeeded')
    / NULLIF(COUNT(*) FILTER (WHERE step_name = 'checkout_started'), 0),
    2
  ) AS conversion_pct
FROM checkout_events
GROUP BY 1;`,
      },
      {
        name: 'experiment_hypothesis.md',
        language: 'Markdown',
        content: `# Checkout Experiment Hypothesis
- Primary KPI: payment_succeeded / checkout_started
- Guardrails: payment_failed_rate, checkout_p95_ms`,
      },
    ],
  },
  'sprint-3': {
    id: 'sprint-3',
    reportId: 'rep-activation-prd',
    trackLabel: 'Product Management',
    roleTitle: 'Product Manager',
    stackBadge: 'PRD · Scope & Prioritization · Metrics',
    rootFolder: 'product',
    workspaceKind: 'product-spec',
    actionButtonLabel: 'Validate PRD',
    workflowHeading: 'User & Activation Scope',
    checklistHeading: 'Product Deliverables',
    canvasHeading: 'Onboarding Activation PRD',
    canvasPlaceholder:
      'Draft Problem Statement, Target User Pain Points, V1 Scope vs. Non-Goals, Activation KPI, and Pending-KYC Fallback States...',
    approachPlaceholder:
      'Explain how you prioritized V1 scope over non-goals, chose the activation metric, and handled unverified/pending states...',
    briefTitle: 'Task Brief: Onboarding Activation PRD',
    objective:
      'Turn clinic onboarding friction notes into a crisp activation PRD with disciplined V1 scope, measurable success metrics, and safe fallback states.',
    workflowSummary:
      'Help clinics reach their first published schedule quickly while preventing unverified accounts from going live prematurely.',
    requirements: [
      'Identify the top onboarding friction points preventing new clinics from reaching first value.',
      'Separate V1 scope from explicit non-goals and define a clear activation metric.',
      'Specify user-facing fallback states while document verification is pending or rejected.',
    ],
    criteria: [
      {
        label: 'Problem Framing & Edge States',
        weight: '40%',
        detail:
          'Clear root-cause framing, realistic edge states, and unambiguous acceptance rules.',
      },
      {
        label: 'Prioritization & Spec Structure',
        weight: '35%',
        detail:
          'Focused V1 scope, aligned KPIs, and well-organized product documentation.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Thoughtful sequencing, risk mitigation, and scope tradeoffs.',
      },
    ],
    files: [
      {
        name: 'activation_prd.md',
        language: 'Markdown',
        content: `# Clinic Onboarding Activation PRD
- Problem: New clinics stall before creating their first schedule due to upfront document upload gates.
- V1 Scope: Guided setup + draft schedule preview + clear verification status banner.
- Non-Goals: Automated license OCR in V1.`,
      },
      {
        name: 'fallback_states.md',
        language: 'Markdown',
        content: `# Verification Fallback States
- Pending KYC: Allow draft slot setup; block live patient booking until verified.
- Rejected Doc: Show clear reason + re-upload action without losing clinic profile.`,
      },
      {
        name: 'metrics_plan.md',
        language: 'Markdown',
        content: `# Activation Metrics
- Primary: % of clinics publishing a schedule within 72 hours.
- Guardrail: Compliance rejection / fraud flag rate.`,
      },
    ],
  },
  'sprint-4': {
    id: 'sprint-4',
    reportId: 'rep-token-rotation',
    trackLabel: 'Cybersecurity',
    roleTitle: 'Security Engineer',
    stackBadge: 'Auth Security · Token Rotation · Threat Model',
    rootFolder: 'security',
    workspaceKind: 'code',
    actionButtonLabel: 'Run security checks',
    workflowHeading: 'Threat Model & Store Scope',
    checklistHeading: 'Security Deliverables',
    canvasHeading: 'OAuth2 Token Rotation Guard',
    canvasPlaceholder: '',
    approachPlaceholder:
      'Explain how refresh-token reuse detection, family revocation, and token expiry protect sessions and any UX/operational tradeoffs...',
    briefTitle: 'Task Brief: OAuth2 Token Rotation',
    objective:
      'Harden OAuth2 refresh-token rotation so expired, invalid, or replayed tokens are rejected and compromised token families are revoked.',
    workflowSummary:
      'Validate token state before issuing a new refresh pair and isolate persistence operations behind a clean token family store contract.',
    requirements: [
      'Rotate refresh tokens on valid exchange and mark consumed tokens as used.',
      'Revoke the full token family immediately when reuse of an already-used token is detected.',
      'Reject missing, expired, or explicitly revoked tokens with clear error reasons.',
    ],
    criteria: [
      {
        label: 'Security Logic & Edge Cases',
        weight: '40%',
        detail:
          'Accurate replay detection, expiry boundary checks, and family revocation.',
      },
      {
        label: 'Code Clarity & Structure',
        weight: '35%',
        detail:
          'Clean TypeScript types, explicit status reasons, and modular store interface.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Strong threat coverage, incident response rationale, and session tradeoffs.',
      },
    ],
    files: [
      {
        name: 'tokenRotation.ts',
        language: 'TypeScript',
        content: `export interface TokenRecord {
  id: string;
  familyId: string;
  expiresAt: number;
  used: boolean;
  revoked: boolean;
}

export function validateTokenState(record: TokenRecord | null, now: number) {
  if (!record) return { allowed: false, reason: 'invalid_token' };
  if (record.revoked || record.used) return { allowed: false, reason: 'reuse_detected' };
  if (record.expiresAt <= now) return { allowed: false, reason: 'expired_token' };
  return { allowed: true, reason: 'ok' };
}`,
      },
      {
        name: 'familyRevocation.ts',
        language: 'TypeScript',
        content: `export interface TokenFamilyStore {
  revokeFamily(familyId: string): Promise<void>;
  markUsed(tokenId: string): Promise<void>;
}`,
      },
      {
        name: 'tokenRotation.test.ts',
        language: 'TypeScript',
        content: `import { validateTokenState } from './tokenRotation';

describe('validateTokenState', () => {
  it('flags reuse when token is already marked used', () => {
    const res = validateTokenState(
      { id: 't1', familyId: 'f1', expiresAt: 2_000_000_000_000, used: true, revoked: false },
      1_700_000_000_000,
    );
    expect(res.reason).toBe('reuse_detected');
  });
});`,
      },
    ],
  },
  'sprint-5': {
    id: 'sprint-5',
    reportId: 'rep-ledger-filter',
    trackLabel: 'Frontend Engineering',
    roleTitle: 'Frontend Engineer',
    stackBadge: 'React · TypeScript · State & A11y',
    rootFolder: 'ui',
    workspaceKind: 'code',
    actionButtonLabel: 'Run UI checks',
    workflowHeading: 'Interface & State Scope',
    checklistHeading: 'Frontend Deliverables',
    canvasHeading: 'Ledger Filter & Retry State',
    canvasPlaceholder: '',
    approachPlaceholder:
      'Explain how filtering and search state work together, how failed retries behave, and your accessibility & layout stability choices...',
    briefTitle: 'Task Brief: Ledger Filter & Retry',
    objective:
      'Build reliable filtering, search, and retry state helpers for a financial transaction ledger with predictable UI transitions.',
    workflowSummary:
      'Support filtering by status and reference/currency query while keeping retry eligibility and active filters consistent.',
    requirements: [
      'Filter ledger rows accurately by status and case-insensitive reference or currency search.',
      'Guard retry actions so only eligible failed transactions can be retried.',
      'Keep helper functions pure, typed, and easy to test across empty/filtered states.',
    ],
    criteria: [
      {
        label: 'UI Behavior & Edge Cases',
        weight: '40%',
        detail:
          'Accurate combined status + search filtering, whitespace handling, and retry guards.',
      },
      {
        label: 'Component & State Clarity',
        weight: '35%',
        detail:
          'Clean TypeScript types, predictable state transitions, and readable helpers.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Clear reasoning on derived state, user feedback, and UX tradeoffs.',
      },
    ],
    files: [
      {
        name: 'ledgerFilter.ts',
        language: 'TypeScript',
        content: `export interface TransactionRow {
  id: string;
  reference: string;
  currency: string;
  status: 'settled' | 'pending' | 'failed';
}

export function filterRows(rows: TransactionRow[], status: string, query: string) {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    const statusOk = status === 'all' || r.status === status;
    const queryOk = !q || r.reference.toLowerCase().includes(q) || r.currency.toLowerCase().includes(q);
    return statusOk && queryOk;
  });
}`,
      },
      {
        name: 'retryState.ts',
        language: 'TypeScript',
        content: `export function canRetryTransaction(status: TransactionRow['status']): boolean {
  return status === 'failed';
}`,
      },
      {
        name: 'ledgerFilter.test.ts',
        language: 'TypeScript',
        content: `import { filterRows } from './ledgerFilter';

describe('filterRows', () => {
  it('filters rows by status and search text', () => {
    const rows = [{ id: '1', reference: 'REF_10', currency: 'NGN', status: 'failed' as const }];
    expect(filterRows(rows, 'failed', 'ref_10')).toHaveLength(1);
  });
});`,
      },
    ],
  },
  'sprint-6': {
    id: 'sprint-6',
    reportId: 'rep-rollout-guard',
    trackLabel: 'DevOps & Cloud',
    roleTitle: 'DevOps / Cloud Engineer',
    stackBadge: 'CI/CD · Canary Rollouts · SLO Guards',
    rootFolder: 'infra',
    workspaceKind: 'code',
    actionButtonLabel: 'Run rollout checks',
    workflowHeading: 'Release Gate & SLO Scope',
    checklistHeading: 'DevOps Deliverables',
    canvasHeading: 'Zero-Downtime Rollout Policy',
    canvasPlaceholder: '',
    approachPlaceholder:
      'Explain your replica readiness checks, error-rate and latency rollback thresholds, and blast-radius/recovery tradeoffs...',
    briefTitle: 'Task Brief: Zero-Downtime Rollout',
    objective:
      'Implement a canary deployment gate that holds promotion until replicas are ready and rolls back automatically when error rate or latency breaches SLOs.',
    workflowSummary:
      'Evaluate replica readiness and live canary telemetry deterministically before advancing rollout traffic.',
    requirements: [
      'Hold rollout promotion until all expected replicas are ready.',
      'Trigger automatic rollback when error rate or p95 latency exceeds safe thresholds.',
      'Keep gate evaluation deterministic and typed for CI/CD pipeline verification.',
    ],
    criteria: [
      {
        label: 'Reliability Logic & Edge Cases',
        weight: '40%',
        detail:
          'Accurate hold vs. rollback vs. promote decisions and zero-replica guards.',
      },
      {
        label: 'Policy Structure & Clarity',
        weight: '35%',
        detail:
          'Clean TypeScript types, configurable thresholds, and readable gate logic.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Clear reasoning on progressive delivery, alert fatigue, and rollback tradeoffs.',
      },
    ],
    files: [
      {
        name: 'rolloutGuard.ts',
        language: 'TypeScript',
        content: `export interface CanaryMetrics {
  readyReplicas: number;
  totalReplicas: number;
  errorRatePct: number;
  p95Ms: number;
}

export function decideRolloutAction(m: CanaryMetrics): 'promote' | 'hold' | 'rollback' {
  if (m.totalReplicas <= 0 || m.readyReplicas < m.totalReplicas) return 'hold';
  if (m.errorRatePct > 2 || m.p95Ms > 600) return 'rollback';
  return 'promote';
}`,
      },
      {
        name: 'sloThresholds.ts',
        language: 'TypeScript',
        content: `export const DEFAULT_SLO = {
  maxErrorRatePct: 2,
  maxP95Ms: 600,
};`,
      },
      {
        name: 'rolloutGuard.test.ts',
        language: 'TypeScript',
        content: `import { decideRolloutAction } from './rolloutGuard';

describe('decideRolloutAction', () => {
  it('rolls back when error rate exceeds 2%', () => {
    expect(
      decideRolloutAction({ readyReplicas: 4, totalReplicas: 4, errorRatePct: 3.1, p95Ms: 220 }),
    ).toBe('rollback');
  });
});`,
      },
    ],
  },
  'sprint-7': {
    id: 'sprint-7',
    reportId: 'rep-kyc-flow',
    trackLabel: 'UI/UX Design',
    roleTitle: 'UI/UX Designer',
    stackBadge: 'Design Canvas · UX States · Accessibility',
    rootFolder: 'ux',
    workspaceKind: 'ux-flow',
    actionButtonLabel: 'Audit UX states',
    workflowHeading: 'Flow & Accessibility Scope',
    checklistHeading: 'Design Deliverables',
    canvasHeading: 'KYC Design Canvas & State Spec',
    canvasPlaceholder:
      'Document screen hierarchy, Empty / Uploading / Error / Verified states, recovery microcopy, and contrast/focus accessibility notes...',
    approachPlaceholder:
      'Explain your flow sequencing, how recovery copy prevents drop-off after failed uploads, and your design & accessibility tradeoffs...',
    briefTitle: 'Task Brief: KYC Flow & State Audit',
    objective:
      'Design clear UI states, recovery guidance, and step progression for a multi-step KYC verification flow across desktop and mobile.',
    workflowSummary:
      'Use the interactive design canvas to inspect Empty, Uploading, Error, and Verified states and refine actionable recovery copy.',
    requirements: [
      'Define clear state messaging and recovery instructions for failed or blurry document uploads.',
      'Maintain clear step progress and primary vs. secondary action hierarchy across viewports.',
      'Document accessibility considerations (contrast, focus visibility, screen-reader clarity) and UX tradeoffs.',
    ],
    criteria: [
      {
        label: 'User Flow & Edge States',
        weight: '40%',
        detail:
          'Complete state coverage, actionable error recovery, and clear progression.',
      },
      {
        label: 'Visual Hierarchy & Consistency',
        weight: '35%',
        detail:
          'Cohesive state copy, structured notes, and responsive desktop/mobile framing.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Clear UX reasoning on friction reduction, clarity, and design tradeoffs.',
      },
    ],
    files: [
      {
        name: 'kyc_states.md',
        language: 'Markdown',
        content: `# KYC Flow States
- Empty: Prompt for clear government ID (PNG/JPG/PDF, <= 5MB).
- Uploading: Show progress indicator + keep-tab-open guidance.
- Error: Highlight glare/cropping fix + single-tap retry.
- Verified: Confirm completion + next-step account action.`,
      },
      {
        name: 'recovery_copy.md',
        language: 'Markdown',
        content: `# Error Recovery Copy
- Blurry scan: "We could not read the ID text clearly. Retake in bright, even light."
- Cropped edges: "All four corners of the ID must be visible inside the frame."`,
      },
      {
        name: 'a11y_checklist.md',
        language: 'Markdown',
        content: `# Accessibility Notes
- Clear focus rings on step tabs and upload controls
- High-contrast status badges and descriptive error alerts`,
      },
    ],
  },
  'sprint-8': {
    id: 'sprint-8',
    reportId: 'rep-va-triage',
    trackLabel: 'Virtual Assistance',
    roleTitle: 'Virtual Assistant / Executive Coordinator',
    stackBadge: 'Executive Ops · Inbox Triage · Scheduling',
    rootFolder: 'exec-ops',
    workspaceKind: 'va-triage',
    actionButtonLabel: 'Check triage plan',
    workflowHeading: 'Inbox & Calendar Scope',
    checklistHeading: 'Executive Support Deliverables',
    canvasHeading: 'Executive Triage & Calendar Notes',
    canvasPlaceholder:
      'Outline P1/P2/P3 prioritization order, how you resolved the 10:00 WAT meeting clash while protecting focus hours, and draft replies...',
    approachPlaceholder:
      'Explain your urgency vs. importance prioritization, calendar conflict resolution, timezone clarity, and delegation boundaries...',
    briefTitle: 'Task Brief: Inbox & Calendar Triage',
    objective:
      'Triage incoming executive priorities, resolve calendar conflicts without eroding deep-work blocks, and prepare a concise daily brief.',
    workflowSummary:
      'Check off triaged items in the queue and document scheduling resolutions and follow-up actions clearly.',
    requirements: [
      'Rank urgent/deadline-sensitive items (P1) ahead of scheduling conflicts (P2) and routine updates (P3).',
      'Resolve overlapping calendar slots while protecting deep-work blocks and stating timezones explicitly.',
      'Provide clear executive notes or follow-up drafts with minimal back-and-forth.',
    ],
    criteria: [
      {
        label: 'Prioritization & Schedule Accuracy',
        weight: '40%',
        detail:
          'Sound priority order, zero conflicting meeting slots, and explicit timezones.',
      },
      {
        label: 'Communication & Organization',
        weight: '35%',
        detail:
          'Crisp summaries, clear action ownership, and structured daily brief notes.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Thoughtful reasoning on focus protection, escalation, and tradeoffs.',
      },
    ],
    files: [
      {
        name: 'inbox_triage.md',
        language: 'Markdown',
        content: `# Priority Triage Order
1. P1: Enterprise contract review needed before 12:00 WAT.
2. P2: Partner sync conflict at 10:00 WAT -> propose 13:30 WAT slot.
3. P3: Newsletter draft -> schedule for Thursday afternoon.`,
      },
      {
        name: 'calendar_rules.md',
        language: 'Markdown',
        content: `# Calendar & Focus Rules
- Protect 09:30–11:00 WAT deep-work block unless P1 incident/executive blocker.
- Always state timezones explicitly for distributed stakeholders.`,
      },
      {
        name: 'daily_brief.md',
        language: 'Markdown',
        content: `# Executive Daily Brief Template
- Top 3 Decisions Needed Today
- Calendar Conflicts Resolved
- Delegated / Waiting On`,
      },
    ],
  },
  'sprint-9': {
    id: 'sprint-9',
    reportId: 'rep-hr-rubric',
    trackLabel: 'HR & People Ops',
    roleTitle: 'HR & People Operations Specialist',
    stackBadge: 'People Ops · 30-60-90 Plan · Rubric',
    rootFolder: 'people-ops',
    workspaceKind: 'hr-rubric',
    actionButtonLabel: 'Check HR plan',
    workflowHeading: 'Onboarding & Evaluation Scope',
    checklistHeading: 'People Ops Deliverables',
    canvasHeading: 'Onboarding & Interview Scorecard Notes',
    canvasPlaceholder:
      'Refine pre-boarding, Week 1, and 30-60-90 milestones, task owners, 1–4 interview rubric behavioral anchors, and blocker escalations...',
    approachPlaceholder:
      'Explain how your onboarding plan and 1–4 rubric promote fairness, clear accountability, and candidate experience tradeoffs...',
    briefTitle: 'Task Brief: Onboarding & Rubric',
    objective:
      'Build a structured 30-60-90 onboarding plan and objective 1–4 interview rubric that set new hires up for success and reduce hiring bias.',
    workflowSummary:
      'Track milestone readiness, select a sample rubric score (1–4), and document clear role ownership and escalation paths.',
    requirements: [
      'Define clear pre-boarding, Week 1, and 30-60-90 milestones with assigned owners.',
      'Establish objective 1–4 rubric criteria tied to observable job behaviors rather than gut feel.',
      'Specify escalation steps when onboarding blockers (access, equipment, paperwork) threaten Day 1.',
    ],
    criteria: [
      {
        label: 'Process Rigor & Fairness',
        weight: '40%',
        detail:
          'Structured milestones, unbiased rubric anchors, and clear ownership.',
      },
      {
        label: 'Documentation & Clarity',
        weight: '35%',
        detail:
          'Well-organized checklists, clear expectations, and practical escalation rules.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Sound reasoning on new-hire ramp speed, fairness, and tradeoffs.',
      },
    ],
    files: [
      {
        name: 'onboarding_plan.md',
        language: 'Markdown',
        content: `# 30-60-90 Onboarding Plan
- Pre-boarding (-5d): Contract, tax forms, device check (People Ops).
- Week 1: Environment setup, team intro, first small task (Manager & Buddy).
- Days 30/60/90: Ownership milestones & structured feedback checkpoints.`,
      },
      {
        name: 'interview_rubric.md',
        language: 'Markdown',
        content: `# Structured Interview Rubric (1–4)
- Score against observable work evidence and role competencies.
- Require concrete examples per rating before debrief.`,
      },
      {
        name: 'escalation_path.md',
        language: 'Markdown',
        content: `# Onboarding Blockers & Escalation
- Missing access or hardware > 48h before Day 1 -> escalate to People Ops Lead.`,
      },
    ],
  },
  'sprint-10': {
    id: 'sprint-10',
    reportId: 'rep-qa-idempotency',
    trackLabel: 'QA & Testing',
    roleTitle: 'QA Engineer',
    stackBadge: 'Test Automation · Idempotency · Edge Cases',
    rootFolder: 'qa',
    workspaceKind: 'code',
    actionButtonLabel: 'Run QA suite',
    workflowHeading: 'Test Coverage & Risk Scope',
    checklistHeading: 'QA Deliverables',
    canvasHeading: 'Idempotency & Regression Suite',
    canvasPlaceholder: '',
    approachPlaceholder:
      'Explain your boundary and idempotency test cases, conflicting payload handling, test isolation, and release-risk tradeoffs...',
    briefTitle: 'Task Brief: Idempotency QA Suite',
    objective:
      'Write deterministic validation and idempotency checks for payment transfer requests so duplicate retries and malformed inputs are caught reliably.',
    workflowSummary:
      'Verify missing keys, invalid or non-positive amounts, and payload hash conflicts across repeatable test cases.',
    requirements: [
      'Validate non-empty idempotency keys and positive integer transfer amounts.',
      'Detect payload mismatches when the same idempotency key is reused with different data.',
      'Cover boundary cases and document risk prioritization in test notes.',
    ],
    criteria: [
      {
        label: 'Test Coverage & Edge Cases',
        weight: '40%',
        detail: 'Strong boundary, negative, and idempotency conflict coverage.',
      },
      {
        label: 'Test Maintainability & Clarity',
        weight: '35%',
        detail: 'Deterministic assertions, clean helpers, and clear failure reasons.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Clear reasoning on risk-based testing, flakiness prevention, and tradeoffs.',
      },
    ],
    files: [
      {
        name: 'idempotencyCheck.ts',
        language: 'TypeScript',
        content: `export interface PaymentPayload {
  idempotencyKey: string;
  amount: number;
}

export function validatePaymentPayload(payload: PaymentPayload): string | null {
  if (!payload.idempotencyKey.trim()) return 'missing_key';
  if (!Number.isInteger(payload.amount) || payload.amount <= 0) return 'invalid_amount';
  return null;
}`,
      },
      {
        name: 'conflictDetector.ts',
        language: 'TypeScript',
        content: `export function hasPayloadConflict(prevHash: string, nextHash: string): boolean {
  return prevHash !== nextHash;
}`,
      },
      {
        name: 'idempotencyCheck.test.ts',
        language: 'TypeScript',
        content: `import { validatePaymentPayload } from './idempotencyCheck';

describe('validatePaymentPayload', () => {
  it('rejects negative amounts', () => {
    expect(validatePaymentPayload({ idempotencyKey: 'k1', amount: -50 })).toBe('invalid_amount');
  });
});`,
      },
    ],
  },
  'sprint-11': {
    id: 'sprint-11',
    reportId: 'rep-ops-sla',
    trackLabel: 'Operations',
    roleTitle: 'Operations Specialist / Lead',
    stackBadge: 'Hub SLA · Escalation SOP · KPIs',
    rootFolder: 'ops',
    workspaceKind: 'ops-sla',
    actionButtonLabel: 'Check SLA SOP',
    workflowHeading: 'Hub & Escalation Scope',
    checklistHeading: 'Operations Deliverables',
    canvasHeading: 'Fulfillment SLA & Escalation SOP',
    canvasPlaceholder:
      'Document root causes for hub SLA breaches, escalation triggers & response owners, weekly KPI targets, and speed vs. cost tradeoffs...',
    approachPlaceholder:
      'Explain your SLA threshold rules, escalation tiers, how you balance fulfillment speed against operating cost, and rollout tradeoffs...',
    briefTitle: 'Task Brief: Fulfillment SLA Audit',
    objective:
      'Audit regional hub fulfillment performance against SLA targets and define a practical escalation SOP with clear ownership and KPIs.',
    workflowSummary:
      'Inspect hub on-time dispatch and exception rates in the SLA table and document clear remediation steps for breaching hubs.',
    requirements: [
      'Flag hubs where on-time dispatch falls below target (92%) or exceptions exceed cap (5%).',
      'Define clear escalation triggers, owners, and response expectations for severe breaches.',
      'Explain operational tradeoffs between fulfillment speed, exception handling, and cost.',
    ],
    criteria: [
      {
        label: 'SLA & Root-Cause Logic',
        weight: '40%',
        detail:
          'Accurate breach identification, clear thresholds, and actionable escalation rules.',
      },
      {
        label: 'SOP Structure & Clarity',
        weight: '35%',
        detail:
          'Clear ownership, practical steps, and measurable weekly KPIs.',
      },
      {
        label: 'Explanation of Approach',
        weight: '25%',
        detail:
          'Sound reasoning on speed vs. cost tradeoffs and floor execution.',
      },
    ],
    files: [
      {
        name: 'hub_sla_audit.md',
        language: 'Markdown',
        content: `# Hub SLA Audit
- Target: >= 92% on-time dispatch, <= 5% exception rate.
- Priority focus: Hubs with high exception aging or peak-window dispatch bottlenecks.`,
      },
      {
        name: 'dispatch_sop.md',
        language: 'Markdown',
        content: `# Exception & Dispatch SOP
- Trigger: Exception rate > 5% or queue aging > 90m.
- Primary owner: Hub Shift Lead; escalate to Regional Ops Lead if > 8% exceptions.`,
      },
      {
        name: 'kpi_targets.md',
        language: 'Markdown',
        content: `# Weekly Operations KPIs
- On-Time Dispatch %
- Exception Resolution SLA %
- Cost per Fulfilled Order`,
      },
    ],
  },
};

const DEFAULT_CONFIG = STACK_WORKSPACES['sprint-1'];

const SAMPLE_SQL_ROWS = [
  { cohort: 'Mobile · Card', started: 420, succeeded: 273, conv: '65.0%' },
  { cohort: 'Mobile · Transfer', started: 310, succeeded: 229, conv: '73.9%' },
  { cohort: 'Desktop · Card', started: 195, succeeded: 152, conv: '77.9%' },
];

const INITIAL_VA_ITEMS = [
  { id: 'v1', priority: 'P1', title: 'Sign vendor addendum before 12:00 WAT', done: false },
  { id: 'v2', priority: 'P2', title: 'Resolve 10:00 WAT sync overlap (protect focus block)', done: false },
  { id: 'v3', priority: 'P3', title: 'Queue weekly stakeholder update summary', done: false },
];

const INITIAL_HR_MILESTONES = [
  { id: 'h1', phase: 'Pre-boarding (-5d)', task: 'Contract, tax forms & work laptop provisioned', done: true },
  { id: 'h2', phase: 'Week 1', task: 'Role orientation, buddy intro & first workflow walkthrough', done: false },
  { id: 'h3', phase: 'Days 30 / 60 / 90', task: 'Independent ownership check-ins & rubric calibration', done: false },
];

const HUB_SLA_ROWS = [
  { hub: 'Ikeja Hub', onTime: '86%', exceptions: '4.2%', owner: 'Hub Shift Lead', status: 'SLA Breach' },
  { hub: 'Yaba Hub', onTime: '95%', exceptions: '2.1%', owner: 'On Track', status: 'Healthy' },
  { hub: 'Lekki Hub', onTime: '90%', exceptions: '8.6%', owner: 'Regional Ops Lead', status: 'Escalate' },
];

function formatTimer(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderFileIcon(kind: StackWorkspaceKind, fileName: string) {
  if (kind === 'sql-analytics' || fileName.endsWith('.sql')) {
    return <Database className="h-3 w-3 shrink-0 text-[#0B7B71]" />;
  }
  if (kind === 'ux-flow') {
    return <Layers className="h-3 w-3 shrink-0 text-[#1F53C4]" />;
  }
  if (kind === 'product-spec') {
    return <FileText className="h-3 w-3 shrink-0 text-[#0B7B71]" />;
  }
  if (kind === 'va-triage') {
    return <CalendarClock className="h-3 w-3 shrink-0 text-[#0B7B71]" />;
  }
  if (kind === 'hr-rubric') {
    return <Users className="h-3 w-3 shrink-0 text-[#1F53C4]" />;
  }
  if (fileName.includes('token') || fileName.includes('security')) {
    return <ShieldCheck className="h-3 w-3 shrink-0 text-[#0B7B71]" />;
  }
  return <FileCode2 className="h-3 w-3 shrink-0" />;
}

function UiUxInteractiveWorkspace({
  config,
  isViewOnly,
  uxStateId,
  uxDevice,
  approachText,
  onSelectUxState,
  onSelectUxDevice,
  onApproachChange,
  onNotifyReadOnly,
  onRunAudit,
  onSubmitAssessment,
}: {
  config: StackWorkspaceConfig;
  isViewOnly: boolean;
  uxStateId: UxArtboardStateId;
  uxDevice: 'desktop' | 'mobile';
  approachText: string;
  onSelectUxState: (id: UxArtboardStateId) => void;
  onSelectUxDevice: (device: 'desktop' | 'mobile') => void;
  onApproachChange: (text: string) => void;
  onNotifyReadOnly: (actionLabel?: string) => void;
  onRunAudit: () => void;
  onSubmitAssessment: () => void;
}) {
  const [screens, setScreens] = useState<Record<UxArtboardStateId, UxArtboardState>>(
    () =>
      Object.fromEntries(UX_ARTBOARD_STATES.map((s) => [s.id, s])) as Record<
        UxArtboardStateId,
        UxArtboardState
      >,
  );
  const [canvasMode, setCanvasMode] = useState<'prototype' | 'wireframe'>(
    'prototype',
  );
  const [editingField, setEditingField] = useState<
    'title' | 'helper' | 'ctaLabel' | 'secondaryLabel'
  >('helper');
  const [checks, setChecks] = useState({
    preserveState: true,
    recoveryCta: true,
    a11yContrast: false,
  });
  const [auditBanner, setAuditBanner] = useState<string | null>(null);

  const activeScreen = screens[uxStateId] ?? UX_ARTBOARD_STATES[0];
  const isWireframe = canvasMode === 'wireframe';

  function updateField(
    field: 'title' | 'helper' | 'ctaLabel' | 'secondaryLabel',
    value: string,
  ) {
    if (isViewOnly) {
      onNotifyReadOnly('Artboard edits');
      return;
    }
    setScreens((prev) => ({
      ...prev,
      [uxStateId]: {
        ...prev[uxStateId],
        [field]: value,
      },
    }));
  }

  function handleAuditClick() {
    if (isViewOnly) {
      onNotifyReadOnly('Accessibility checks');
      return;
    }
    const hasClearGuidance =
      activeScreen.helper.trim().length >= 12 &&
      activeScreen.ctaLabel.trim().length >= 2;
    setChecks({
      preserveState: true,
      recoveryCta: hasClearGuidance,
      a11yContrast: true,
    });
    setAuditBanner(
      'UX & A11y check complete: clear recovery CTA, 44px+ touch targets, and WCAG AA contrast verified.',
    );
    onRunAudit();
  }

  const passingChecksCount = Object.values(checks).filter(Boolean).length;

  const toneStyles: Record<UxArtboardState['tone'], string> = {
    neutral: 'border-slate-200 bg-slate-50/90 text-slate-900',
    info: 'border-sky-200 bg-sky-50/80 text-slate-900',
    error: 'border-rose-200 bg-rose-50/85 text-rose-950',
    success: 'border-emerald-200 bg-emerald-50/80 text-emerald-950',
  };

  return (
    <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
      <aside className="space-y-4 rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs lg:col-span-3">
        <div>
          <span className="rounded-md bg-[#E6F4F2] px-2 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
            {config.stackBadge}
          </span>
          <h1 className="mt-2.5 text-sm font-bold text-slate-900">
            {config.briefTitle}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {config.objective}
          </p>
        </div>

        <div className="border-t border-slate-100 pt-3">
          <h2 className="text-xs font-bold text-slate-800">Key Requirements</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-600">
            {config.requirements.map((req) => (
              <li key={req} className="leading-relaxed">
                {req}
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-slate-100 pt-3">
          <h2 className="text-xs font-bold text-slate-800">
            UX &amp; Accessibility Checks
          </h2>
          <div className="mt-2 space-y-2 text-xs">
            {(
              [
                ['preserveState', 'Preserve step & form state across retries'],
                ['recoveryCta', 'Clear primary & secondary recovery actions'],
                ['a11yContrast', 'WCAG AA contrast & visible focus rings'],
              ] as const
            ).map(([key, label]) => {
              const checked = checks[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (isViewOnly) {
                      onNotifyReadOnly('Checklist updates');
                      return;
                    }
                    setChecks((prev) => ({ ...prev, [key]: !prev[key] }));
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-slate-700 hover:bg-slate-50"
                >
                  {checked ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0B7B71]" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                  )}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      <section className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs lg:col-span-6">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(screens) as UxArtboardStateId[]).map((id) => {
                const active = uxStateId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectUxState(id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? id === 'error'
                          ? 'bg-rose-100 text-rose-800 ring-1 ring-rose-200'
                          : 'bg-[#0B7B71] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {screens[id].label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCanvasMode('prototype')}
                  className={`rounded-md px-2 py-1 font-medium ${
                    canvasMode === 'prototype'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  Prototype
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasMode('wireframe')}
                  className={`rounded-md px-2 py-1 font-medium ${
                    canvasMode === 'wireframe'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  Wireframe
                </button>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => onSelectUxDevice('desktop')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium ${
                    uxDevice === 'desktop'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectUxDevice('mobile')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium ${
                    uxDevice === 'mobile'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Mobile</span>
                </button>
              </div>

              <button
                type="button"
                disabled={isViewOnly}
                onClick={handleAuditClick}
                className="inline-flex items-center gap-1 rounded-lg border border-[#0B7B71]/30 bg-[#E6F4F2] px-2.5 py-1.5 text-xs font-semibold text-[#0B7B71] hover:bg-[#D5ECE8] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{config.actionButtonLabel}</span>
              </button>
            </div>
          </div>

          {auditBanner && (
            <p className="mt-3 rounded-lg bg-[#E6F4F2] px-3 py-2 text-xs font-medium text-[#09645C]">
              {auditBanner}
            </p>
          )}

          <div className="mt-4 flex justify-center rounded-xl bg-[#F3F7F6] p-5">
            <div
              className={`w-full rounded-2xl border p-5 shadow-sm transition-all ${
                isWireframe
                  ? 'border-dashed border-slate-400 bg-white'
                  : 'border-slate-200 bg-white'
              } ${uxDevice === 'mobile' ? 'max-w-[390px]' : 'max-w-xl'}`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs">
                <span className="font-bold text-slate-900">
                  KYC Verification
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {activeScreen.stepBadge}
                </span>
              </div>

              <div
                className={`mt-4 rounded-xl border p-4 ${
                  isWireframe
                    ? 'border-slate-300 bg-slate-50 text-slate-900'
                    : toneStyles[activeScreen.tone]
                }`}
              >
                <button
                  type="button"
                  onClick={() => setEditingField('title')}
                  className={`block w-full rounded text-left text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#0B7B71] ${
                    editingField === 'title' ? 'ring-2 ring-[#0B7B71]/50' : ''
                  }`}
                >
                  {activeScreen.title}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingField('helper')}
                  className={`mt-1.5 block w-full rounded text-left text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0B7B71] ${
                    editingField === 'helper' ? 'ring-2 ring-[#0B7B71]/50' : ''
                  }`}
                >
                  {activeScreen.helper}
                </button>
              </div>

              <div className="mt-4 space-y-2">
                <button
                  type="button"
                  onClick={() => setEditingField('ctaLabel')}
                  className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-[#1F53C4] ${
                    isWireframe
                      ? 'border border-slate-800 bg-white text-slate-900'
                      : 'bg-[#0B7B71] text-white hover:bg-[#09645C]'
                  } ${editingField === 'ctaLabel' ? 'ring-2 ring-[#1F53C4]' : ''}`}
                >
                  {activeScreen.ctaLabel}
                </button>

                <button
                  type="button"
                  onClick={() => setEditingField('secondaryLabel')}
                  className={`w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1F53C4] ${
                    editingField === 'secondaryLabel'
                      ? 'ring-2 ring-[#1F53C4]'
                      : ''
                  }`}
                >
                  {activeScreen.secondaryLabel}
                </button>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between text-[11px]">
                  <label
                    htmlFor="ux-layer-input"
                    className="font-semibold text-slate-700"
                  >
                    Edit &ldquo;{activeScreen.label}&rdquo; · {editingField}
                  </label>
                  <span className="text-slate-400">
                    Click any text or button above
                  </span>
                </div>
                <input
                  id="ux-layer-input"
                  type="text"
                  readOnly={isViewOnly}
                  value={activeScreen[editingField]}
                  onChange={(e) => updateField(editingField, e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-[#0B7B71] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>
            {uxDevice === 'mobile'
              ? '390 × 844 · Mobile Frame'
              : '1280 × 800 · Desktop Frame'}{' '}
            · {isWireframe ? 'Wireframe Mode' : 'Prototype Mode'}
          </span>
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[#0B7B71]">
              {passingChecksCount} / 3 checks passing
            </span>
            <button
              type="button"
              disabled={isViewOnly}
              onClick={onSubmitAssessment}
              className="rounded-lg bg-[#1F53C4] px-3.5 py-1.5 font-semibold text-white hover:bg-[#1944A3] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isViewOnly ? 'Submitted (Locked)' : 'Submit Assessment'}
            </button>
          </div>
        </div>
      </section>

      <aside className="flex flex-col rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs lg:col-span-3">
        <h2 className="text-xs font-bold text-slate-900">
          Explanation of Approach
        </h2>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Document step flow, error recovery copy, and accessibility tradeoffs
        </p>
        <textarea
          rows={12}
          readOnly={isViewOnly}
          value={approachText}
          onChange={(e) => onApproachChange(e.target.value)}
          placeholder={config.approachPlaceholder}
          className="mt-3 flex-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-[#0B7B71] focus:outline-none"
        />
      </aside>
    </main>
  );
}

export function SprintWorkspacePage() {
  const { sprintId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const routerState = (location.state as WorkspaceLocationState | null) ?? {};

  const isAuthorized = hasStartedAssessment(sprintId);

  const resolvedSprintId = useMemo(() => {
    if (sprintId && STACK_WORKSPACES[sprintId]) {
      return sprintId;
    }
    try {
      const saved = sessionStorage.getItem('vettedsprint_active_sprint_id');
      if (saved && STACK_WORKSPACES[saved]) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_CONFIG.id;
  }, [sprintId]);

  const config = useMemo(
    () => STACK_WORKSPACES[resolvedSprintId] || DEFAULT_CONFIG,
    [resolvedSprintId],
  );

  const [isSubmittedLocked, setIsSubmittedLocked] = useState<boolean>(() => {
    if (routerState.readOnly === true || Boolean(routerState.submissionId)) {
      return true;
    }
    try {
      if (sessionStorage.getItem('vettedsprint_workspace_readonly') === 'true') {
        return true;
      }
      if (sessionStorage.getItem('vettedsprint_viewed_submission_id')) {
        return true;
      }
      const submittedRaw = sessionStorage.getItem(
        'vettedsprint_submitted_sprints',
      );
      if (submittedRaw) {
        const parsed = JSON.parse(submittedRaw) as string[];
        if (Array.isArray(parsed) && parsed.includes(config.id)) {
          return true;
        }
      }
    } catch {
      // ignore storage errors
    }
    return false;
  });

  const isViewOnly = isSubmittedLocked;

  const [briefTab, setBriefTab] = useState<BriefSubTab>('instructions');
  const [railTab, setRailTab] = useState<ActivityRailTab>('explorer');
  const [fileFilter, setFileFilter] = useState('');
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>('output');
  const [folderExpanded, setFolderExpanded] = useState(true);
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [visitedFiles, setVisitedFiles] = useState<number[]>([0]);
  const [fileContents, setFileContents] = useState<string[]>(() =>
    config.files.map((f) => f.content),
  );
  const [artifactDraft, setArtifactDraft] = useState('');

  const [uxStateId, setUxStateId] = useState<UxArtboardStateId>('empty');
  const [uxDevice, setUxDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [vaItems, setVaItems] = useState(INITIAL_VA_ITEMS);
  const [hrMilestones, setHrMilestones] = useState(INITIAL_HR_MILESTONES);
  const [hrRubricScore, setHrRubricScore] = useState<1 | 2 | 3 | 4>(3);
  const [selectedHub, setSelectedHub] = useState(HUB_SLA_ROWS[0].hub);

  const [checksExecuted, setChecksExecuted] = useState(false);
  const [checkRunCount, setCheckRunCount] = useState(0);
  const [manualOverrides, setManualOverrides] = useState<
    Partial<Record<DeliverableKey, boolean>>
  >({});

  const [approachText, setApproachText] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunningChecks, setIsRunningChecks] = useState(false);
  const [consoleOutput, setConsoleOutput] = useState(
    `Ready · ${config.roleTitle} workspace loaded (${config.rootFolder}/)`,
  );
  const [submissionNotice, setSubmissionNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthorized && !isSubmittedLocked) {
      navigate('/candidate/openings', {
        replace: true,
        state: {
          section: 'job-openings',
          activeTab: 'job-openings',
          workspaceBlockedNotice:
            'You have not started an assessment yet. Select a role in Job openings and click "Begin assessment" to open the workspace.',
        },
      });
    }
  }, [isAuthorized, isSubmittedLocked, navigate]);

  useEffect(() => {
    if (!isAuthorized) return;
    try {
      sessionStorage.setItem('vettedsprint_active_sprint_id', config.id);
    } catch {
      // ignore storage errors
    }
  }, [isAuthorized, config.id]);

  useEffect(() => {
    return () => {
      try {
        sessionStorage.removeItem('vettedsprint_workspace_readonly');
        sessionStorage.removeItem('vettedsprint_viewed_submission_id');
      } catch {
        // ignore storage errors
      }
    };
  }, []);

  useEffect(() => {
    let lockedForSprint = false;
    if (routerState.readOnly === true || Boolean(routerState.submissionId)) {
      lockedForSprint = true;
    } else {
      try {
        if (
          sessionStorage.getItem('vettedsprint_workspace_readonly') === 'true'
        ) {
          lockedForSprint = true;
        } else if (sessionStorage.getItem('vettedsprint_viewed_submission_id')) {
          lockedForSprint = true;
        } else {
          const submittedRaw = sessionStorage.getItem(
            'vettedsprint_submitted_sprints',
          );
          if (submittedRaw) {
            const parsed = JSON.parse(submittedRaw) as string[];
            if (Array.isArray(parsed) && parsed.includes(config.id)) {
              lockedForSprint = true;
            }
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    setIsSubmittedLocked(lockedForSprint);
    setBriefTab('instructions');
    setRailTab('explorer');
    setFileFilter('');
    setConsoleTab('output');
    setFolderExpanded(true);
    setActiveFileIndex(0);
    setVisitedFiles([0]);
    setFileContents(config.files.map((f) => f.content));
    setArtifactDraft('');
    setUxStateId('empty');
    setUxDevice('desktop');
    setVaItems(INITIAL_VA_ITEMS);
    setHrMilestones(INITIAL_HR_MILESTONES);
    setHrRubricScore(3);
    setSelectedHub(HUB_SLA_ROWS[0].hub);
    setChecksExecuted(false);
    setCheckRunCount(0);
    setManualOverrides({});
    setApproachText('');
    setElapsedSeconds(0);
    setIsRunningChecks(false);
    setConsoleOutput(
      lockedForSprint
        ? `View-only mode · ${config.roleTitle} submission is locked (${config.rootFolder}/)`
        : `Ready · ${config.roleTitle} workspace loaded (${config.rootFolder}/)`,
    );
    setSubmissionNotice(
      lockedForSprint
        ? 'This sprint has been submitted and is locked in view-only mode. Editing, timer progression, and resubmission are disabled.'
        : null,
    );
  }, [config, routerState.readOnly, routerState.submissionId]);

  useEffect(() => {
    if (isViewOnly || !isAuthorized) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isViewOnly, isAuthorized]);

  const isCodeStack = config.workspaceKind === 'code';
  const currentFile = config.files[activeFileIndex] ?? config.files[0];
  const currentCode = fileContents[activeFileIndex] ?? '';
  const lineCount = currentCode.split('\n').length;

  const combinedText = useMemo(
    () => `${fileContents.join('\n')}\n${artifactDraft}`,
    [fileContents, artifactDraft],
  );

  const autoCompletionMap = useMemo<Record<DeliverableKey, boolean>>(() => {
    const setupDone = config.files.length > 0 && visitedFiles.length >= 1;
    const coreDone = isCodeStack
      ? combinedText.trim().length > 100
      : artifactDraft.trim().length >= 25 || combinedText.trim().length > 120;
    const edgeDone =
      uxStateId === 'error' ||
      combinedText.toLowerCase().includes('retry') ||
      combinedText.toLowerCase().includes('threshold') ||
      combinedText.toLowerCase().includes('overlap') ||
      combinedText.toLowerCase().includes('fallback');
    const checksDone =
      checksExecuted ||
      (visitedFiles.includes(2) &&
        ((fileContents[2]?.includes('expect(') ?? false) ||
          (fileContents[2]?.trim().length ?? 0) > 20));
    const approachDone = approachText.trim().length >= 20;

    return {
      setup: setupDone,
      core: coreDone,
      edge: edgeDone,
      checks: checksDone,
      approach: approachDone,
    };
  }, [
    config.files.length,
    isCodeStack,
    visitedFiles,
    combinedText,
    artifactDraft,
    uxStateId,
    checksExecuted,
    fileContents,
    approachText,
  ]);

  const deliverables = useMemo<DeliverableItem[]>(() => {
    const raw: { key: DeliverableKey; label: string }[] = [
      { key: 'setup', label: `Open ${config.rootFolder}/ Workspace` },
      {
        key: 'core',
        label: isCodeStack ? 'Core Implementation' : config.canvasHeading,
      },
      { key: 'edge', label: 'Edge & Exception Handling' },
      {
        key: 'checks',
        label: isCodeStack ? 'Verification Tests' : 'Role Checklist Review',
      },
      { key: 'approach', label: 'Explanation of Approach' },
    ];

    return raw.map(({ key, label }) => {
      const autoDone = autoCompletionMap[key];
      const override = manualOverrides[key];
      return {
        key,
        label,
        autoCompleted: autoDone,
        manualOverride: override,
      };
    });
  }, [
    config.rootFolder,
    config.canvasHeading,
    isCodeStack,
    autoCompletionMap,
    manualOverrides,
  ]);

  const isDeliverableChecked = (item: DeliverableItem) =>
    item.manualOverride !== undefined ? item.manualOverride : item.autoCompleted;

  const completedCount = useMemo(
    () => deliverables.filter((d) => isDeliverableChecked(d)).length,
    [deliverables],
  );

  const matchingFiles = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    return config.files
      .map((file, idx) => ({ file, idx, code: fileContents[idx] ?? '' }))
      .filter(({ file, code }) => {
        if (!q) return true;
        return (
          file.name.toLowerCase().includes(q) ||
          code.toLowerCase().includes(q)
        );
      });
  }, [config.files, fileContents, fileFilter]);

  if (!isAuthorized && !isSubmittedLocked) {
    return null;
  }

  function notifyViewOnly(actionLabel = 'Changes') {
    setSubmissionNotice(
      `${actionLabel} cannot be made because this submission is locked in view-only mode.`,
    );
  }

  function selectFile(idx: number) {
    setActiveFileIndex(idx);
    setVisitedFiles((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  }

  function handleToggleDeliverable(item: DeliverableItem) {
    if (isViewOnly) {
      notifyViewOnly('Deliverable checklist updates');
      return;
    }
    const currentState = isDeliverableChecked(item);
    setManualOverrides((prev) => ({
      ...prev,
      [item.key]: !currentState,
    }));
  }

  function handleCodeChange(nextCode: string) {
    if (isViewOnly) {
      notifyViewOnly('File edits');
      return;
    }
    setFileContents((prev) =>
      prev.map((item, idx) => (idx === activeFileIndex ? nextCode : item)),
    );
  }

  function handleRunAction() {
    if (isViewOnly) {
      notifyViewOnly('Running checks');
      return;
    }
    setIsRunningChecks(true);
    setConsoleTab('output');
    setSubmissionNotice(null);

    window.setTimeout(() => {
      const nextRun = checkRunCount + 1;
      setCheckRunCount(nextRun);
      setChecksExecuted(true);
      setConsoleOutput(
        `✓ Run #${nextRun} [${config.roleTitle}]: Verified ${config.rootFolder}/${currentFile.name}`,
      );
      setIsRunningChecks(false);
    }, 250);
  }

  function handleExitAssessment() {
    if (!isViewOnly) {
      const confirmed = window.confirm(
        'Exit this active assessment? Your session flag will be cleared and you will return to Job openings.',
      );
      if (!confirmed) return;
    }

    try {
      sessionStorage.removeItem('vettedsprint_started_assessment');
      sessionStorage.removeItem('vettedsprint_active_sprint_id');
    } catch {
      // ignore storage errors
    }

    navigate('/candidate/openings', {
      replace: true,
      state: {
        section: 'job-openings',
        activeTab: 'job-openings',
      },
    });
  }

  function handleSubmitAssessment() {
    if (isViewOnly) {
      notifyViewOnly('Resubmitting');
      return;
    }
    const trimmedApproach = approachText.trim();
    try {
      const raw = sessionStorage.getItem('vettedsprint_submitted_sprints');
      const existing = raw ? (JSON.parse(raw) as string[]) : [];
      const next = Array.isArray(existing)
        ? Array.from(new Set([...existing, config.id]))
        : [config.id];
      sessionStorage.setItem(
        'vettedsprint_submitted_sprints',
        JSON.stringify(next),
      );
      sessionStorage.setItem('vettedsprint_workspace_readonly', 'true');
      sessionStorage.removeItem('vettedsprint_started_assessment');
      sessionStorage.removeItem('vettedsprint_active_sprint_id');
    } catch {
      // ignore storage errors
    }

    setIsSubmittedLocked(true);
    setSubmissionNotice(
      `Submitted ${config.briefTitle.replace('Task Brief: ', '')} (${completedCount}/${deliverables.length} deliverables completed · ${trimmedApproach ? 'Approach note attached' : 'No approach note added'}). Workspace is now locked in view-only mode.`,
    );
    setConsoleTab('output');
    setConsoleOutput(
      `✓ Submission recorded at ${formatTimer(elapsedSeconds)} for ${config.roleTitle} (${completedCount}/${deliverables.length} complete) · Locked in view-only mode.`,
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F7F6] font-sans text-[#0F172A]">
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-6">
            <BrandLogo to="/" className="h-7 w-auto shrink-0" />

            <nav
              aria-label="Workspace top navigation"
              className="hidden items-center gap-5 text-xs font-medium md:flex"
            >
              <Link
                to="/candidate"
                className="text-slate-600 transition-colors hover:text-[#0F172A]"
              >
                Dashboard
              </Link>
              <Link
                to="/candidate"
                className="text-slate-600 transition-colors hover:text-[#0F172A]"
              >
                Assessments
              </Link>
              <span className="border-b-2 border-[#0B7B71] pb-1 font-semibold text-[#0B7B71]">
                Workspace
              </span>
              <button
                type="button"
                onClick={() => navigate(`/candidate/reports/${config.reportId}`)}
                className="text-slate-600 transition-colors hover:text-[#0F172A]"
              >
                Feedback report
              </button>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isViewOnly && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                <Lock className="h-3 w-3 text-amber-700" />
                <span>View-only · Submitted</span>
              </span>
            )}

            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-[#F8FAFC] px-3 py-1 text-[11px] sm:flex">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isViewOnly ? 'bg-amber-600' : 'bg-[#0B7B71]'
                  }`}
                />
                {config.trackLabel}
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-mono font-semibold text-[#0B7B71] tabular-nums">
                {formatTimer(elapsedSeconds)}
              </span>
              {isViewOnly && (
                <span className="text-[10px] font-semibold text-amber-800">
                  (Paused)
                </span>
              )}
            </div>

            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-[#F8FAFC] px-3 py-1 text-[11px] sm:flex">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isViewOnly ? 'bg-amber-600' : 'bg-[#0B7B71]'
                  }`}
                />
                {config.trackLabel}
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-mono font-semibold text-[#0B7B71] tabular-nums">
                {formatTimer(elapsedSeconds)}
              </span>
              {isViewOnly && (
                <span className="text-[10px] font-semibold text-amber-800">
                  (Paused)
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleExitAssessment}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50"
            >
              <span>{isViewOnly ? 'Exit View' : 'Exit Assessment'}</span>
            </button>

            <button
              type="button"
              disabled={isViewOnly}
              onClick={handleSubmitAssessment}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#1F53C4] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#1944A3] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              {isViewOnly && <Lock className="h-3.5 w-3.5" />}
              <span>{isViewOnly ? 'Submitted (Locked)' : 'Submit Assessment'}</span>
            </button>
          </div>
        </div>

        {isViewOnly && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:px-6">
            <span className="inline-flex items-center gap-2 font-medium">
              <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>
                View-only mode active: this sprint has already been submitted, so
                editing, checklist changes, timer progression, and resubmission are locked.
              </span>
            </span>
            <Link
              to="/candidate"
              className="text-[11px] font-semibold text-[#1F53C4] underline hover:text-[#1944A3]"
            >
              Back to Assessments
            </Link>
          </div>
        )}
        
        {submissionNotice && (
          <div className="flex items-center justify-between gap-3 border-t border-[#0B7B71]/20 bg-[#E6F4F2] px-4 py-2 text-xs text-[#09645C] sm:px-6">
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{submissionNotice}</span>
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(`/candidate/reports/${config.reportId}`)}
                className="font-semibold underline hover:text-[#0F172A]"
              >
                View report
              </button>
              <button
                type="button"
                onClick={() => setSubmissionNotice(null)}
                className="text-[11px] font-semibold text-[#09645C] hover:underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </header>

      {config.workspaceKind === 'ux-flow' ? (
        <UiUxInteractiveWorkspace
          config={config}
          isViewOnly={isViewOnly}
          uxStateId={uxStateId}
          uxDevice={uxDevice}
          approachText={approachText}
          onSelectUxState={(nextId) => {
            if (isViewOnly) {
              notifyViewOnly('Artboard state changes');
              return;
            }
            setUxStateId(nextId);
          }}
          onSelectUxDevice={(nextDevice) => {
            if (isViewOnly) {
              notifyViewOnly('Viewport changes');
              return;
            }
            setUxDevice(nextDevice);
          }}
          onApproachChange={(nextText) => {
            if (isViewOnly) {
              notifyViewOnly('Approach notes');
              return;
            }
            setApproachText(nextText);
          }}
          onNotifyReadOnly={notifyViewOnly}
          onRunAudit={handleRunAction}
          onSubmitAssessment={handleSubmitAssessment}
        />
      ) : (
        <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
          <section className="flex flex-col rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs lg:col-span-3">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-md bg-[#E6F4F2] px-2 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
                {config.stackBadge}
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                {completedCount}/{deliverables.length} done
              </span>
            </div>

            <h1 className="mt-3 text-sm font-bold text-slate-900">
              {config.briefTitle}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {config.objective}
            </p>

            <div className="mt-4 flex gap-1 border-b border-slate-100 pb-2 text-xs">
              {(
                [
                  ['instructions', 'Instructions'],
                  ['requirements', 'Requirements'],
                  ['criteria', 'Rubric'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setBriefTab(tabKey)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    briefTab === tabKey
                      ? 'bg-[#0B7B71] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-3 flex-1 space-y-2.5 text-xs text-slate-700">
              {briefTab === 'instructions' && (
                <>
                  <p className="font-semibold text-slate-800">
                    {config.workflowHeading}
                  </p>
                  <p className="leading-relaxed text-slate-600">
                    {config.workflowSummary}
                  </p>
                </>
              )}

              {briefTab === 'requirements' && (
                <ul className="list-disc space-y-2 pl-4 text-slate-600">
                  {config.requirements.map((req) => (
                    <li key={req} className="leading-relaxed">
                      {req}
                    </li>
                  ))}
                </ul>
              )}

              {briefTab === 'criteria' && (
                <div className="space-y-2.5">
                  {config.criteria.map((c) => (
                    <div
                      key={c.label}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>{c.label}</span>
                        <span className="text-[#0B7B71]">{c.weight}</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                        {c.detail}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="text-xs font-bold text-slate-800">
                {config.checklistHeading}
              </p>
              <ul className="mt-2 space-y-1.5 text-xs">
                {deliverables.map((item) => {
                  const checked = isDeliverableChecked(item);
                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => handleToggleDeliverable(item)}
                        className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left text-slate-700 hover:bg-slate-50"
                      >
                        {checked ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0B7B71]" />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                        )}
                        <span
                          className={
                            checked ? 'line-through text-slate-400' : ''
                          }
                        >
                          {item.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section className="flex flex-col rounded-xl border border-slate-200/90 bg-white shadow-2xs lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['explorer', 'Files', FolderOpen],
                    ['search', 'Search', Search],
                    ['git', 'Context', GitBranch],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRailTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                      railTab === id
                        ? 'bg-slate-100 font-semibold text-slate-900'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isViewOnly || isRunningChecks}
                onClick={handleRunAction}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0B7B71] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {isRunningChecks ? 'Running...' : config.actionButtonLabel}
                </span>
              </button>
            </div>

            <div className="border-b border-slate-100 bg-slate-50/60 px-3 py-2">
              <button
                type="button"
                onClick={() => setFolderExpanded((prev) => !prev)}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                {folderExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
                {folderExpanded ? (
                  <FolderOpen className="h-3.5 w-3.5 text-[#0B7B71]" />
                ) : (
                  <Folder className="h-3.5 w-3.5 text-[#0B7B71]" />
                )}
                <span>{config.rootFolder}/</span>
              </button>

              {railTab === 'search' && (
                <input
                  type="text"
                  value={fileFilter}
                  onChange={(e) => setFileFilter(e.target.value)}
                  placeholder="Filter files or contents..."
                  className="mt-2 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-[#0B7B71] focus:outline-none"
                />
              )}

              {folderExpanded && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {matchingFiles.map(({ file, idx }) => {
                    const active = idx === activeFileIndex;
                    return (
                      <button
                        key={file.name}
                        type="button"
                        onClick={() => selectFile(idx)}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
                          active
                            ? 'border-[#0B7B71] bg-white text-slate-900 shadow-2xs'
                            : 'border-transparent bg-slate-100/80 text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {renderFileIcon(config.workspaceKind, file.name)}
                        <span>{file.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex-1 p-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {config.rootFolder}/{currentFile.name} · {currentFile.language}
                </span>
                <span>{lineCount} lines</span>
              </div>
              <textarea
                rows={12}
                value={currentCode}
                readOnly={isViewOnly}
                onChange={(e) => handleCodeChange(e.target.value)}
                spellCheck={false}
                className="w-full rounded-lg border border-slate-200 bg-[#0F172A] p-3 font-mono text-xs leading-relaxed text-slate-100 focus:border-[#0B7B71] focus:outline-none"
              />
            </div>

            {config.workspaceKind === 'sql-analytics' && (
              <div className="mx-3 mb-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <p className="font-semibold text-slate-800">
                  Sample Funnel Preview
                </p>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1 pr-3">Cohort</th>
                        <th className="py-1 pr-3">Started</th>
                        <th className="py-1 pr-3">Succeeded</th>
                        <th className="py-1">Conversion</th>
                      </tr>
                    </thead>
                    <tbody>
                      {SAMPLE_SQL_ROWS.map((row) => (
                        <tr key={row.cohort} className="border-b border-slate-100">
                          <td className="py-1 pr-3 font-medium text-slate-800">
                            {row.cohort}
                          </td>
                          <td className="py-1 pr-3">{row.started}</td>
                          <td className="py-1 pr-3">{row.succeeded}</td>
                          <td className="py-1 font-semibold text-[#0B7B71]">
                            {row.conv}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {config.workspaceKind === 'va-triage' && (
              <div className="mx-3 mb-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <p className="font-semibold text-slate-800">
                  Priority Queue Check
                </p>
                <div className="mt-2 space-y-1.5">
                  {vaItems.map((item) => (
                    <label
                      key={item.id}
                      className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={item.done}
                        disabled={isViewOnly}
                        onChange={() =>
                          setVaItems((prev) =>
                            prev.map((v) =>
                              v.id === item.id ? { ...v, done: !v.done } : v,
                            ),
                          )
                        }
                      />
                      <span className="font-semibold text-[#0B7B71]">
                        [{item.priority}]
                      </span>
                      <span>{item.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {config.workspaceKind === 'hr-rubric' && (
              <div className="mx-3 mb-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-800">
                    Onboarding &amp; Rubric Calibration
                  </p>
                  <div className="flex items-center gap-1">
                    {([1, 2, 3, 4] as const).map((score) => (
                      <button
                        key={score}
                        type="button"
                        disabled={isViewOnly}
                        onClick={() => setHrRubricScore(score)}
                        className={`h-6 w-6 rounded text-[11px] font-semibold ${
                          hrRubricScore === score
                            ? 'bg-[#1F53C4] text-white'
                            : 'bg-white text-slate-700 ring-1 ring-slate-200'
                        }`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2 space-y-1.5">
                  {hrMilestones.map((m) => (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={m.done}
                        disabled={isViewOnly}
                        onChange={() =>
                          setHrMilestones((prev) =>
                            prev.map((row) =>
                              row.id === m.id ? { ...row, done: !row.done } : row,
                            ),
                          )
                        }
                      />
                      <span className="font-semibold">{m.phase}:</span>
                      <span>{m.task}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {config.workspaceKind === 'ops-sla' && (
              <div className="mx-3 mb-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <p className="font-semibold text-slate-800">
                  Regional Hub SLA Snapshot
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {HUB_SLA_ROWS.map((row) => (
                    <button
                      key={row.hub}
                      type="button"
                      onClick={() => setSelectedHub(row.hub)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        selectedHub === row.hub
                          ? 'bg-[#0B7B71] text-white'
                          : 'bg-white text-slate-700 ring-1 ring-slate-200'
                      }`}
                    >
                      {row.hub} · {row.status}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-slate-200/80 p-3">
              <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                {(
                  [
                    ['output', 'Output'],
                    ['problems', 'Problems'],
                    ['terminal', 'Runner'],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setConsoleTab(tab)}
                    className={
                      consoleTab === tab ? 'text-[#0B7B71]' : 'hover:text-slate-800'
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] text-emerald-300">
                {consoleTab === 'problems'
                  ? '0 blocking syntax warnings detected in active buffer.'
                  : consoleTab === 'terminal'
                    ? `$ vetted-runner check ${config.rootFolder}/${currentFile.name}\n${consoleOutput}`
                    : consoleOutput}
              </pre>
            </div>
          </section>

          <aside className="flex flex-col gap-4 rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs lg:col-span-3">
            {config.canvasPlaceholder && (
              <div>
                <h2 className="text-xs font-bold text-slate-900">
                  {config.canvasHeading}
                </h2>
                <textarea
                  rows={7}
                  value={artifactDraft}
                  readOnly={isViewOnly}
                  onChange={(e) => {
                    if (isViewOnly) {
                      notifyViewOnly('Notes');
                      return;
                    }
                    setArtifactDraft(e.target.value);
                  }}
                  placeholder={config.canvasPlaceholder}
                  className="mt-2 w-full rounded-lg border border-slate-200 p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-[#0B7B71] focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-1 flex-col">
              <h2 className="text-xs font-bold text-slate-900">
                Explanation of Approach
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Captured in your assessment submission
              </p>
              <textarea
                rows={8}
                value={approachText}
                readOnly={isViewOnly}
                onChange={(e) => {
                  if (isViewOnly) {
                    notifyViewOnly('Explanation of Approach');
                    return;
                  }
                  setApproachText(e.target.value);
                }}
                placeholder={config.approachPlaceholder}
                className="mt-2 flex-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-[#0B7B71] focus:outline-none"
              />
            </div>
          </aside>
        </main>
      )}
    </div>
  );
}