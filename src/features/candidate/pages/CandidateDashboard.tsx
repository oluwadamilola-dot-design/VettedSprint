import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import {
  LayoutGrid,
  Briefcase,
  ClipboardCheck,
  Code2,
  FileText,
  User,
  Play,
  Search,
  LogOut,
  ArrowLeft,
  Check,
  Plus,
  Download,
  ThumbsUp,
  TrendingUp,
  ChevronDown,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import {
  ALL_TRACKS,
  getCandidateTracks,
  saveCandidateTracks,
  type TrackOption,
} from '../../../utils/candidateTracks';

type NavSection =
  | 'dashboard'
  | 'job-openings'
  | 'assessments'
  | 'workspace'
  | 'feedback-report'
  | 'profile';

interface CandidateNavState {
  section?: NavSection;
  activeTab?: NavSection;
  workspaceBlockedNotice?: string;
}

type TrackFilter =
  | 'All roles'
  | 'Backend'
  | 'Frontend'
  | 'UI/UX'
  | 'Data Analysis'
  | 'Product'
  | 'Cybersecurity'
  | 'DevOps & Cloud'
  | 'Virtual Assistance'
  | 'HR'
  | 'QA & Testing'
  | 'Operations';

type AssessmentFilter = 'All' | 'In Progress' | 'In Review' | 'Verified';

interface CriterionScore {
  label: string;
  weight: string;
  score: number;
  maxScore: number;
  note: string;
  barColor: 'teal' | 'blue';
}

interface FeedbackReportRecord {
  id: string;
  dropdownLabel: string;
  breadcrumbTrail: string;
  overallScore: number;
  badgeText: string;
  title: string;
  metaSummary: string;
  criteriaCountLabel: string;
  criteria: CriterionScore[];
  strengths: string;
  improvements: string;
  submissionMethod: string;
  submissionDetail: string;
  sessionChecks: string[];
  submittedExplanation: string;
}

interface AssessmentHistoryItem {
  id: string;
  reportId: string;
  title: string;
  versionAndDate: string;
  track: string;
  timeSpent: string;
  scoreLabel: string;
  scoreVariant: 'verified-teal' | 'verified-blue' | 'pending';
  status: 'Verified' | 'In Review';
  actionLabel: 'View report' | 'View task';
  summary: string;
}

interface AssessmentRowItem {
  id: string;
  sprintId: string;
  reportId: string;
  status: 'In Progress' | 'In Review' | 'Verified';
  statusPillTone: 'mint' | 'slate' | 'blue';
  categoryAndCompany: string;
  scoreBadge?: string;
  scoreBadgeTone?: 'teal' | 'blue';
  title: string;
  metaLine: string;
  actionLabel: 'Resume sprint' | 'View submission' | 'View feedback';
  actionTone: 'teal' | 'lavender' | 'mint';
  submissionSummary: string;
  submittedAt?: string;
  durationLabel?: string;
  deliverablesNote?: string;
  reviewerNote?: string;
}

interface StarterResource {
  file: string;
  tag: string;
}

interface RubricCriterion {
  title: string;
  weight: string;
  description: string;
}

interface JobOpeningItem {
  id: string;
  sprintId: string;
  title: string;
  companyAndLocation: string;
  compensation: string;
  applicantsCount: number;
  track: Exclude<TrackFilter, 'All roles'>;
  trackLabel: string;
  trackBadge: string;
  durationLabel: string;
  description: string;
  sprintName: string;
  sprintBadge: string;
  sprintBadgeTone: 'teal' | 'slate';
  instructions: string[];
  starterResources: StarterResource[];
  rubric: RubricCriterion[];
}

interface VerifiedSprintItem {
  id: string;
  reportId: string;
  title: string;
  subtitle: string;
  scoreLabel: string;
  badgeTone: 'teal' | 'blue';
}

const LOCATION_TIMEZONE_OPTIONS = [
  'Lagos, Nigeria (UTC+1 / WAT)',
  'Abuja, Nigeria (UTC+1 / WAT)',
  'Nairobi, Kenya (UTC+3 / EAT)',
  'Accra, Ghana (UTC+0 / GMT)',
  'Cape Town, South Africa (UTC+2 / SAST)',
  'London, United Kingdom (UTC+0 / GMT)',
  'Berlin, Germany (UTC+1 / CET)',
  'Toronto, Canada (UTC-5 / EST)',
  'New York, USA (UTC-5 / EST)',
  'San Francisco, USA (UTC-8 / PST)',
] as const;

const VERIFIED_MICRO_SPRINTS: VerifiedSprintItem[] = [];

const FEEDBACK_REPORTS: Record<string, FeedbackReportRecord> = {};

const REPORT_LIST = Object.values(FEEDBACK_REPORTS);

const ASSESSMENT_ITEMS: AssessmentRowItem[] = [];

const ASSESSMENT_HISTORY: AssessmentHistoryItem[] = [];

const JOB_OPENINGS: JobOpeningItem[] = [
  {
    id: 'junior-backend-node',
    sprintId: 'sprint-1',
    title: 'Junior Backend Engineer (Node.js)',
    companyAndLocation: 'KoraPay · Remote (EMEA)',
    compensation: '',
    applicantsCount: 0,
    track: 'Backend',
    trackLabel: 'Backend Engineering',
    trackBadge: 'Backend Engineering',
    durationLabel: 'Duration ~30 mins',
    description:
      'Join our payments infrastructure team building high-throughput API gateways and resilient webhook pipelines.',
    sprintName: 'API Rate-Limiter Middleware',
    sprintBadge: '3–5 days',
    sprintBadgeTone: 'teal',
    instructions: [
      'Enforce a configurable burst capacity (default 20) and steady refill rate per API key.',
      'Return 429 Too Many Requests with an integer Retry-After header when exhausted.',
      'Keep the store adapter swappable so in-memory and Redis-backed stores share one interface.',
      'Include a short written Explanation of Approach describing your design tradeoffs.',
    ],
    starterResources: [
      { file: 'src/rateLimiter.ts', tag: 'Starter module' },
      { file: 'src/storeAdapter.ts', tag: 'Store interface' },
      { file: 'src/rateLimiter.test.ts', tag: '4 unit checks' },
    ],
    rubric: [
      {
        title: 'Correctness & Edge Cases',
        weight: '40%',
        description:
          'Accurate burst refill math, per-key isolation, and Retry-After header precision.',
      },
      {
        title: 'Code Clarity & Modularity',
        weight: '35%',
        description:
          'Clean TypeScript interfaces, readable naming, and swappable store separation.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Clear reasoning on concurrency, distributed store tradeoffs, and edge-case handling.',
      },
    ],
  },
  {
    id: 'product-data-analyst',
    sprintId: 'sprint-2',
    title: 'Product Data Analyst',
    companyAndLocation: 'Moniepoint Global · Remote',
    compensation: '',
    applicantsCount: 0,
    track: 'Data Analysis',
    trackLabel: 'Data Analysis',
    trackBadge: 'Data Analysis',
    durationLabel: 'Duration ~35 mins',
    description:
      'Partner with product squads to diagnose merchant checkout conversion and design self-serve analytics dashboards.',
    sprintName: 'Checkout Funnel Diagnostics',
    sprintBadge: '4 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Compute stage-by-stage conversion and drop-off rates across checkout steps.',
      'Segment conversion by payment method and device cohort to surface anomalies.',
      'Define primary success metrics, guardrails, and rollout criteria for an A/B test.',
      'Include a short written Explanation of Approach describing your analytical tradeoffs.',
    ],
    starterResources: [
      { file: 'src/checkout_funnel.sql', tag: 'Starter query' },
      { file: 'src/conversion_rate.sql', tag: 'Conversion SQL' },
      { file: 'src/experiment_hypothesis.md', tag: 'Experiment plan' },
    ],
    rubric: [
      {
        title: 'Analytical Rigor & Edge Cases',
        weight: '40%',
        description:
          'Accurate event deduplication, funnel math, and null/zero guards.',
      },
      {
        title: 'SQL Structure & Clarity',
        weight: '35%',
        description:
          'Readable CTEs, clear breakdowns, and reproducible cohort definitions.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Clear reasoning on experiment framing, guardrails, and product recommendations.',
      },
    ],
  },
  {
    id: 'associate-product-manager',
    sprintId: 'sprint-3',
    title: 'Associate Product Manager',
    companyAndLocation: 'Helium Health · Remote',
    compensation: '$40k–$52k',
    applicantsCount: 0,
    track: 'Product',
    trackLabel: 'Product Management',
    trackBadge: 'Product Management',
    durationLabel: 'Duration ~30 mins',
    description:
      'Own clinic onboarding workflows across West and East Africa, turning field research into clear sprint specs.',
    sprintName: 'Onboarding Activation PRD',
    sprintBadge: '5 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Identify the top onboarding blockers preventing new clinics from completing first setup.',
      'Separate V1 scope from explicit non-goals and define a clear activation metric.',
      'Specify user-facing fallback states while document verification is pending or rejected.',
      'Include a short written Explanation of Approach describing your scope tradeoffs.',
    ],
    starterResources: [
      { file: 'src/activation_prd.md', tag: 'PRD draft' },
      { file: 'src/fallback_states.md', tag: 'Fallback states' },
      { file: 'src/metrics_plan.md', tag: 'Activation KPIs' },
    ],
    rubric: [
      {
        title: 'Problem Framing & Edge States',
        weight: '40%',
        description:
          'Sharp root-cause diagnosis, realistic user states, and clear acceptance criteria.',
      },
      {
        title: 'Prioritization & Spec Structure',
        weight: '35%',
        description:
          'Disciplined V1 scope, measurable KPIs, and clean requirement hierarchy.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Clear reasoning on sequencing, risk mitigation, and stakeholder tradeoffs.',
      },
    ],
  },
  {
    id: 'junior-security-engineer',
    sprintId: 'sprint-4',
    title: 'Junior Security Engineer',
    companyAndLocation: 'Flutterwave Cloud · Remote',
    compensation: '$45k–$58k',
    applicantsCount: 0,
    track: 'Cybersecurity',
    trackLabel: 'Cybersecurity',
    trackBadge: 'Cybersecurity',
    durationLabel: 'Duration ~30 mins',
    description:
      'Audit authentication services, harden token rotation policies, and automate security regression checks.',
    sprintName: 'OAuth2 Token Rotation Audit',
    sprintBadge: '3 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Rotate refresh tokens on exchange and mark consumed tokens as used.',
      'Revoke the full token family immediately when reuse of an already-used token is detected.',
      'Reject missing, expired, or explicitly revoked tokens with clear error reasons.',
      'Include a short written Explanation of Approach describing your security tradeoffs.',
    ],
    starterResources: [
      { file: 'src/tokenRotation.ts', tag: 'Starter module' },
      { file: 'src/familyRevocation.ts', tag: 'Store interface' },
      { file: 'src/tokenRotation.test.ts', tag: '4 security checks' },
    ],
    rubric: [
      {
        title: 'Security Logic & Edge Cases',
        weight: '40%',
        description:
          'Replay detection, expiry boundary checks, and safe family revocation.',
      },
      {
        title: 'Code Clarity & Modularity',
        weight: '35%',
        description:
          'Clean TypeScript types, explicit status reasons, and modular store interface.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Clear reasoning on threat model coverage, incident response, and session tradeoffs.',
      },
    ],
  },
  {
    id: 'frontend-engineer-react',
    sprintId: 'sprint-5',
    title: 'Frontend Engineer (React & TypeScript)',
    companyAndLocation: 'Paystack · Lagos / Hybrid',
    compensation: '$38k–$46k',
    applicantsCount: 0,
    track: 'Frontend',
    trackLabel: 'Frontend Engineering',
    trackBadge: 'Frontend Engineering',
    durationLabel: 'Duration ~30 mins',
    description:
      'Build reliable filtering, search, and retry state helpers for a financial transaction ledger with predictable UI transitions.',
    sprintName: 'Ledger Filter & Retry State',
    sprintBadge: '4 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Filter ledger rows accurately by status and case-insensitive reference or currency search.',
      'Guard retry actions so only eligible failed transactions can be retried.',
      'Keep helper functions pure, typed, and easy to test across empty/filtered states.',
      'Include a short written Explanation of Approach describing your state and UX tradeoffs.',
    ],
    starterResources: [
      { file: 'src/ledgerFilter.ts', tag: 'Filter logic' },
      { file: 'src/retryState.ts', tag: 'Retry guard' },
      { file: 'src/ledgerFilter.test.ts', tag: '4 UI checks' },
    ],
    rubric: [
      {
        title: 'UI Behavior & Edge Cases',
        weight: '40%',
        description:
          'Accurate combined status + search filtering, whitespace handling, and retry guards.',
      },
      {
        title: 'Component & State Clarity',
        weight: '35%',
        description:
          'Clean TypeScript types, predictable state transitions, and readable helpers.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Clear reasoning on derived state, user feedback, and UX tradeoffs.',
      },
    ],
  },
  {
    id: 'devops-cloud-engineer',
    sprintId: 'sprint-6',
    title: 'Junior DevOps & Cloud Engineer',
    companyAndLocation: 'Infraloom · Remote (EMEA/Africa)',
    compensation: '$42k–$52k',
    applicantsCount: 0,
    track: 'DevOps & Cloud',
    trackLabel: 'DevOps & Cloud',
    trackBadge: 'DevOps & Cloud',
    durationLabel: 'Duration ~35 mins',
    description:
      'Implement a canary deployment gate that holds promotion until replicas are ready and rolls back when error rate or latency breaches SLOs.',
    sprintName: 'Zero-Downtime Rollout Guard',
    sprintBadge: '4 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Hold rollout promotion until all expected replicas are ready.',
      'Trigger automatic rollback when error rate or p95 latency exceeds safe thresholds.',
      'Keep gate evaluation deterministic and typed for CI/CD pipeline verification.',
      'Include a short written Explanation of Approach describing your reliability tradeoffs.',
    ],
    starterResources: [
      { file: 'src/rolloutGuard.ts', tag: 'Rollout gate' },
      { file: 'src/sloThresholds.ts', tag: 'SLO defaults' },
      { file: 'src/rolloutGuard.test.ts', tag: '4 rollout checks' },
    ],
    rubric: [
      {
        title: 'Reliability Logic & Edge Cases',
        weight: '40%',
        description:
          'Accurate hold vs. rollback vs. promote decisions and zero-replica guards.',
      },
      {
        title: 'Policy Structure & Clarity',
        weight: '35%',
        description:
          'Clean TypeScript types, configurable thresholds, and readable gate logic.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Clear reasoning on progressive delivery, alert fatigue, and rollback tradeoffs.',
      },
    ],
  },
  {
    id: 'ui-ux-designer',
    sprintId: 'sprint-7',
    title: 'Product / UI/UX Designer',
    companyAndLocation: 'NestPay · Remote (NG / EMEA)',
    compensation: '$35k–$44k',
    applicantsCount: 0,
    track: 'UI/UX',
    trackLabel: 'UI/UX Design',
    trackBadge: 'UI/UX Design',
    durationLabel: 'Duration ~35 mins',
    description:
      'Design clear UI states, recovery guidance, and step progression for a multi-step KYC verification flow across desktop and mobile.',
    sprintName: 'KYC Flow & State Audit',
    sprintBadge: '4 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Define clear state messaging and recovery instructions for failed or blurry document uploads.',
      'Maintain clear step progress and primary vs. secondary action hierarchy across viewports.',
      'Document accessibility considerations and UX tradeoffs in the design canvas spec.',
      'Include a short written Explanation of Approach describing your UX tradeoffs.',
    ],
    starterResources: [
      { file: 'src/kyc_states.md', tag: 'Flow states' },
      { file: 'src/recovery_copy.md', tag: 'Recovery copy' },
      { file: 'src/a11y_checklist.md', tag: 'Accessibility' },
    ],
    rubric: [
      {
        title: 'User Flow & Edge States',
        weight: '40%',
        description:
          'Complete state coverage, actionable error recovery, and clear progression.',
      },
      {
        title: 'Visual Hierarchy & Consistency',
        weight: '35%',
        description:
          'Cohesive state copy, structured notes, and responsive desktop/mobile framing.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Clear UX reasoning on friction reduction, clarity, and design tradeoffs.',
      },
    ],
  },
  {
    id: 'executive-virtual-assistant',
    sprintId: 'sprint-8',
    title: 'Executive Virtual Assistant',
    companyAndLocation: 'Northbridge Ops · Remote',
    compensation: '$18k–$24k',
    applicantsCount: 0,
    track: 'Virtual Assistance',
    trackLabel: 'Virtual Assistance',
    trackBadge: 'Virtual Assistance',
    durationLabel: 'Duration ~30 mins',
    description:
      'Triage incoming executive priorities, resolve calendar conflicts without eroding deep-work blocks, and prepare a crisp daily brief.',
    sprintName: 'Inbox Triage & Calendar Brief',
    sprintBadge: '3 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Rank urgent/deadline-sensitive items (P1) ahead of scheduling conflicts (P2) and routine updates (P3).',
      'Resolve overlapping calendar slots while protecting deep-work blocks and stating timezones explicitly.',
      'Draft concise executive notes and follow-up actions with minimal back-and-forth.',
      'Include a short written Explanation of Approach describing your prioritization rules.',
    ],
    starterResources: [
      { file: 'src/inbox_triage.md', tag: 'Priority queue' },
      { file: 'src/calendar_rules.md', tag: 'Calendar rules' },
      { file: 'src/daily_brief.md', tag: 'Daily brief' },
    ],
    rubric: [
      {
        title: 'Prioritization & Schedule Accuracy',
        weight: '40%',
        description:
          'Sound urgency ranking, zero conflicting meeting slots, and explicit timezones.',
      },
      {
        title: 'Communication & Organization',
        weight: '35%',
        description:
          'Crisp summaries, clear action ownership, and structured daily brief notes.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Thoughtful reasoning on focus protection, escalation, and tradeoffs.',
      },
    ],
  },
  {
    id: 'people-hr-coordinator',
    sprintId: 'sprint-9',
    title: 'People & HR Operations Coordinator',
    companyAndLocation: 'Ledgerly · Hybrid (Lagos / Remote)',
    compensation: '$26k–$34k',
    applicantsCount: 0,
    track: 'HR',
    trackLabel: 'HR & People Ops',
    trackBadge: 'HR & People Ops',
    durationLabel: 'Duration ~30 mins',
    description:
      'Build a structured 30-60-90 onboarding plan and objective 1–4 interview rubric that set new hires up for success.',
    sprintName: 'Onboarding & Interview Rubric',
    sprintBadge: '4 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Define clear pre-boarding, Week 1, and 30-60-90 milestones with assigned owners.',
      'Establish objective 1–4 rubric criteria tied to observable job behaviors.',
      'Specify escalation steps when onboarding blockers threaten Day 1 readiness.',
      'Include a short written Explanation of Approach describing your people-ops tradeoffs.',
    ],
    starterResources: [
      { file: 'src/onboarding_plan.md', tag: '30-60-90 plan' },
      { file: 'src/interview_rubric.md', tag: '1-4 rubric' },
      { file: 'src/escalation_path.md', tag: 'Escalation SOP' },
    ],
    rubric: [
      {
        title: 'Process Rigor & Fairness',
        weight: '40%',
        description:
          'Structured milestones, unbiased rubric anchors, and clear ownership.',
      },
      {
        title: 'Documentation & Clarity',
        weight: '35%',
        description:
          'Well-organized checklists, clear expectations, and practical escalation rules.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Sound reasoning on new-hire ramp speed, fairness, and tradeoffs.',
      },
    ],
  },
  {
    id: 'qa-automation-engineer',
    sprintId: 'sprint-10',
    title: 'QA & Test Automation Engineer',
    companyAndLocation: 'PayGrid · Remote',
    compensation: '$34k–$42k',
    applicantsCount: 0,
    track: 'QA & Testing',
    trackLabel: 'QA & Testing',
    trackBadge: 'QA & Testing',
    durationLabel: 'Duration ~30 mins',
    description:
      'Write deterministic validation and idempotency checks for payment transfer requests so duplicate retries and malformed inputs are caught reliably.',
    sprintName: 'Idempotency & Regression Suite',
    sprintBadge: '3 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Validate non-empty idempotency keys and positive integer transfer amounts.',
      'Detect payload mismatches when the same idempotency key is reused with different data.',
      'Cover boundary cases and document risk prioritization in test notes.',
      'Include a short written Explanation of Approach describing your test coverage tradeoffs.',
    ],
    starterResources: [
      { file: 'src/idempotencyCheck.ts', tag: 'Validation logic' },
      { file: 'src/conflictDetector.ts', tag: 'Conflict check' },
      { file: 'src/idempotencyCheck.test.ts', tag: 'Starter suite' },
    ],
    rubric: [
      {
        title: 'Test Coverage & Edge Cases',
        weight: '40%',
        description:
          'Strong boundary, negative, and idempotency conflict coverage.',
      },
      {
        title: 'Test Maintainability & Clarity',
        weight: '35%',
        description:
          'Deterministic assertions, clean helpers, and clear failure reasons.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Clear reasoning on risk-based testing, flakiness prevention, and tradeoffs.',
      },
    ],
  },
  {
    id: 'operations-analyst',
    sprintId: 'sprint-11',
    title: 'Business Operations Analyst',
    companyAndLocation: 'FulfillFlow · Lagos / Hybrid',
    compensation: '$30k–$38k',
    applicantsCount: 0,
    track: 'Operations',
    trackLabel: 'Operations',
    trackBadge: 'Operations',
    durationLabel: 'Duration ~35 mins',
    description:
      'Audit regional hub fulfillment performance against SLA targets and define a practical escalation SOP with clear ownership and KPIs.',
    sprintName: 'Fulfillment SLA & SOP Audit',
    sprintBadge: '4 days',
    sprintBadgeTone: 'slate',
    instructions: [
      'Flag hubs where on-time dispatch falls below target or exceptions exceed cap.',
      'Define clear escalation triggers, owners, and response expectations for breaches.',
      'Explain operational tradeoffs between fulfillment speed, exception handling, and cost.',
      'Include a short written Explanation of Approach describing your operational tradeoffs.',
    ],
    starterResources: [
      { file: 'src/hub_sla_audit.md', tag: 'SLA audit' },
      { file: 'src/dispatch_sop.md', tag: 'Escalation SOP' },
      { file: 'src/kpi_targets.md', tag: 'Weekly KPIs' },
    ],
    rubric: [
      {
        title: 'SLA & Root-Cause Logic',
        weight: '40%',
        description:
          'Accurate breach identification, clear thresholds, and actionable escalation rules.',
      },
      {
        title: 'SOP Structure & Clarity',
        weight: '35%',
        description:
          'Clear ownership, practical steps, and measurable weekly KPIs.',
      },
      {
        title: 'Explanation of Approach',
        weight: '25%',
        description:
          'Sound reasoning on speed vs. cost tradeoffs and floor execution.',
      },
    ],
  },
];

const TRACK_FILTERS: TrackFilter[] = [
  'All roles',
  'Backend',
  'Frontend',
  'UI/UX',
  'Data Analysis',
  'Product',
  'Cybersecurity',
  'DevOps & Cloud',
  'Virtual Assistance',
  'HR',
  'QA & Testing',
  'Operations',
];

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'job-openings', label: 'Job openings', icon: Briefcase },
  { id: 'assessments', label: 'Assessments', icon: ClipboardCheck },
  { id: 'workspace', label: 'Workspace', icon: Code2 },
  { id: 'feedback-report', label: 'Feedback Report', icon: FileText },
  { id: 'profile', label: 'Profile', icon: User },
];

function formatTimer(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AO';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolveTrackOptionLabel(option: TrackOption | string): string {
  if (typeof option === 'string') return option;
  if ('label' in option && typeof option.label === 'string') return option.label;
  if ('name' in option && typeof option.name === 'string') return option.name;
  return String(option);
}

function resolveTrackOptionKey(option: TrackOption | string): string {
  if (typeof option === 'string') return option;
  if (
    'id' in option &&
    (typeof option.id === 'string' || typeof option.id === 'number')
  ) {
    return String(option.id);
  }
  return resolveTrackOptionLabel(option);
}

function resolveNavFromLocation(
  pathname: string,
  reportId: string | undefined,
  state: CandidateNavState | null,
): NavSection {
  if (reportId || pathname.startsWith('/candidate/reports')) {
    return 'feedback-report';
  }
  if (pathname.startsWith('/candidate/openings')) {
    return 'job-openings';
  }
  if (pathname.startsWith('/candidate/assessments')) {
    return 'assessments';
  }
  if (pathname.startsWith('/candidate/profile')) {
    return 'profile';
  }
  if (pathname.startsWith('/candidate/dashboard')) {
    return 'dashboard';
  }

  const hinted = state?.section ?? state?.activeTab;
  if (
    hinted === 'dashboard' ||
    hinted === 'job-openings' ||
    hinted === 'assessments' ||
    hinted === 'feedback-report' ||
    hinted === 'profile'
  ) {
    return hinted;
  }

  return 'dashboard';
}

function getSubmittedSprintIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const submittedListRaw = sessionStorage.getItem(
      'vettedsprint_submitted_sprints',
    );
    const ids = new Set<string>();

    if (submittedListRaw) {
      const parsed = JSON.parse(submittedListRaw);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (typeof entry === 'string' && entry.trim()) {
            ids.add(entry.trim());
          }
        }
      }
    }

    const singleSubmitted = sessionStorage
      .getItem('vettedsprint_submitted_sprint_id')
      ?.trim();
    if (singleSubmitted) {
      ids.add(singleSubmitted);
    }

    if (sessionStorage.getItem('vettedsprint_sprint_submitted') === 'true') {
      const activeId = sessionStorage
        .getItem('vettedsprint_active_sprint_id')
        ?.trim();
      if (activeId) {
        ids.add(activeId);
      }
    }

    return Array.from(ids);
  } catch {
    return [];
  }
}

function markSprintSubmittedInStorage(sprintId: string, finalElapsed: number) {
  try {
    const existing = new Set(getSubmittedSprintIds());
    existing.add(sprintId);
    sessionStorage.setItem(
      'vettedsprint_submitted_sprints',
      JSON.stringify(Array.from(existing)),
    );
    sessionStorage.setItem('vettedsprint_sprint_submitted', 'true');
    sessionStorage.setItem('vettedsprint_submitted_sprint_id', sprintId);
    sessionStorage.setItem(
      `vettedsprint_elapsed_${sprintId}`,
      String(Math.max(0, Math.floor(finalElapsed))),
    );
    sessionStorage.setItem(
      'vettedsprint_elapsed_seconds',
      String(Math.max(0, Math.floor(finalElapsed))),
    );
    sessionStorage.removeItem(`vettedsprint_timer_started_at_${sprintId}`);
    sessionStorage.removeItem('vettedsprint_timer_started_at');
  } catch {
    // ignore storage errors
  }
}

function getStartedSprintId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const submittedIds = new Set(getSubmittedSprintIds());
    const started =
      sessionStorage.getItem('vettedsprint_started_assessment') === 'true';
    const activeId =
      sessionStorage.getItem('vettedsprint_active_sprint_id')?.trim() || '';
    if (!started || !activeId) return null;
    if (submittedIds.has(activeId)) return null;
    return activeId;
  } catch {
    return null;
  }
}

function readPersistedElapsedSeconds(sprintId: string | null): {
  seconds: number;
  isTicking: boolean;
} {
  if (typeof window === 'undefined' || !sprintId) {
    return { seconds: 0, isTicking: false };
  }

  try {
    const submittedIds = new Set(getSubmittedSprintIds());
    const isSubmitted = submittedIds.has(sprintId);

    const perSprintRaw =
      sessionStorage.getItem(`vettedsprint_elapsed_${sprintId}`) ??
      sessionStorage.getItem(`vettedsprint_timer_${sprintId}`) ??
      sessionStorage.getItem('vettedsprint_elapsed_seconds');

    let baseSeconds = 0;
    if (perSprintRaw !== null) {
      const parsed = Number(perSprintRaw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        baseSeconds = Math.floor(parsed);
      }
    }

    if (isSubmitted) {
      return { seconds: baseSeconds, isTicking: false };
    }

    const startedAtRaw =
      sessionStorage.getItem(`vettedsprint_timer_started_at_${sprintId}`) ??
      sessionStorage.getItem('vettedsprint_timer_started_at');

    if (startedAtRaw) {
      const startedAtMs = Number(startedAtRaw);
      if (Number.isFinite(startedAtMs) && startedAtMs > 0) {
        const deltaSeconds = Math.max(
          0,
          Math.floor((Date.now() - startedAtMs) / 1000),
        );
        return { seconds: baseSeconds + deltaSeconds, isTicking: true };
      }
    }

    return { seconds: baseSeconds, isTicking: true };
  } catch {
    return { seconds: 0, isTicking: false };
  }
}

function setStartedSprint(sprintId: string) {
  try {
    const remainingSubmitted = getSubmittedSprintIds().filter(
      (id) => id !== sprintId,
    );
    sessionStorage.setItem(
      'vettedsprint_submitted_sprints',
      JSON.stringify(remainingSubmitted),
    );
    if (
      sessionStorage.getItem('vettedsprint_submitted_sprint_id') === sprintId
    ) {
      sessionStorage.removeItem('vettedsprint_submitted_sprint_id');
    }
    sessionStorage.removeItem('vettedsprint_sprint_submitted');
    sessionStorage.setItem('vettedsprint_started_assessment', 'true');
    sessionStorage.setItem('vettedsprint_active_sprint_id', sprintId);
    sessionStorage.removeItem('vettedsprint_workspace_readonly');
    sessionStorage.removeItem('vettedsprint_viewed_submission_id');
    sessionStorage.setItem(`vettedsprint_elapsed_${sprintId}`, '0');
    sessionStorage.setItem('vettedsprint_elapsed_seconds', '0');
    sessionStorage.setItem(
      `vettedsprint_timer_started_at_${sprintId}`,
      String(Date.now()),
    );
    sessionStorage.setItem('vettedsprint_timer_started_at', String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export function CandidateDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const { reportId } = useParams();
  const locationState = (location.state as CandidateNavState | null) ?? null;

  const [submittedSprintIds, setSubmittedSprintIds] = useState<string[]>(() =>
    getSubmittedSprintIds(),
  );
  const [activeSprintId, setActiveSprintId] = useState<string | null>(() =>
    getStartedSprintId(),
  );

  const isActiveSprintSubmitted = useMemo(() => {
    if (!activeSprintId) return false;
    return submittedSprintIds.includes(activeSprintId);
  }, [activeSprintId, submittedSprintIds]);

  const hasStartedAssessment = Boolean(
    activeSprintId && !isActiveSprintSubmitted,
  );

  const activeSprintOpening = useMemo(() => {
    if (!hasStartedAssessment || !activeSprintId) return null;
    return JOB_OPENINGS.find((job) => job.sprintId === activeSprintId) ?? null;
  }, [hasStartedAssessment, activeSprintId]);

  const storedAuth = useMemo(() => {
    try {
      const raw = localStorage.getItem('vettedsprint_auth');
      return raw
        ? (JSON.parse(raw) as {
            name?: string;
            email?: string;
            track?: string;
            tracks?: string[];
            demonstratedSkills?: string[];
            location?: string;
          })
        : null;
    } catch {
      return null;
    }
  }, []);

  const defaultFullName =
    storedAuth?.name && storedAuth.name.includes(' ')
      ? storedAuth.name
      : 'Amara Okafor';

  const [selectedTracks, setSelectedTracks] = useState<string[]>(() =>
    getCandidateTracks(storedAuth?.track || 'Backend Engineering'),
  );

  const [profileName, setProfileName] = useState(defaultFullName);
  const [profileEmail, setProfileEmail] = useState(
    storedAuth?.email || 'Amaraokafor@gmail.com',
  );
  const [profileTrack, setProfileTrack] = useState(
    () => selectedTracks[0] || 'Backend Engineering',
  );
  const [profileLocation, setProfileLocation] = useState<string>(() => {
    if (
      storedAuth?.location &&
      (LOCATION_TIMEZONE_OPTIONS as readonly string[]).includes(
        storedAuth.location,
      )
    ) {
      return storedAuth.location;
    }
    return LOCATION_TIMEZONE_OPTIONS[0];
  });

  const demonstratedSkills = useMemo<string[]>(() => {
    return Array.isArray(storedAuth?.demonstratedSkills)
      ? storedAuth.demonstratedSkills
      : [];
  }, [storedAuth]);

  const firstName = useMemo(() => {
    const cleaned = profileName.trim().split(/[\s.@]/)[0];
    return cleaned
      ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      : 'Amara';
  }, [profileName]);

  const avatarInitials = useMemo(() => getInitials(profileName), [profileName]);

  const sidebarLocationLabel = useMemo(() => {
    const cityPart = profileLocation.split(',')[0]?.trim() || 'Lagos';
    const shortTrack =
      selectedTracks.length > 1
        ? `${selectedTracks.length} tracks`
        : (selectedTracks[0] || profileTrack).split(' ')[0];
    return `${shortTrack} · ${cityPart}`;
  }, [selectedTracks, profileTrack, profileLocation]);

  const [activeNav, setActiveNav] = useState<NavSection>(() =>
    resolveNavFromLocation(location.pathname, reportId, locationState),
  );

  const [selectedReportId, setSelectedReportId] = useState<string>(
    reportId && FEEDBACK_REPORTS[reportId] ? reportId : '',
  );
  const [assessmentFilter, setAssessmentFilter] =
    useState<AssessmentFilter>('All');
  const [inspectedSubmission, setInspectedSubmission] =
    useState<AssessmentRowItem | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<TrackFilter>('All roles');
  const [searchQuery, setSearchQuery] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  const initialTimerState = useMemo(() => {
    const sid = getStartedSprintId();
    return readPersistedElapsedSeconds(sid);
  }, []);

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(
    initialTimerState.seconds,
  );
  const [timerRunning, setTimerRunning] = useState<boolean>(
    initialTimerState.isTicking,
  );
  const [selectedItem, setSelectedItem] = useState<AssessmentHistoryItem | null>(
    null,
  );
  const [inspectingJob, setInspectingJob] = useState<JobOpeningItem | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(
    () => locationState?.workspaceBlockedNotice || null,
  );

  const persistProfileState = useCallback(
    (
      nextName: string,
      nextEmail: string,
      nextTrack: string,
      nextTracks: string[],
      nextLocation: string,
    ) => {
      const savedTracks = saveCandidateTracks(nextTracks);
      try {
        localStorage.setItem(
          'vettedsprint_auth',
          JSON.stringify({
            ...(storedAuth ?? {}),
            name: nextName.trim() || 'Amara Okafor',
            email: nextEmail.trim() || 'Amaraokafor@gmail.com',
            track: savedTracks[0] || nextTrack.trim() || 'Backend Engineering',
            tracks: savedTracks,
            demonstratedSkills,
            location: nextLocation,
          }),
        );
      } catch {
        // ignore storage errors
      }
    },
    [storedAuth, demonstratedSkills],
  );

  const syncSprintSession = useCallback(() => {
    const latestSubmitted = getSubmittedSprintIds();
    setSubmittedSprintIds(latestSubmitted);

    const nextSprintId = getStartedSprintId();
    setActiveSprintId(nextSprintId);

    const timerSnapshot = readPersistedElapsedSeconds(nextSprintId);
    setElapsedSeconds(timerSnapshot.seconds);
    setTimerRunning(Boolean(nextSprintId) && timerSnapshot.isTicking);
  }, []);

  const beginSprintSession = useCallback(
    (sprintId: string) => {
      setStartedSprint(sprintId);
      setSubmittedSprintIds((prev) => prev.filter((id) => id !== sprintId));
      setActiveSprintId(sprintId);
      setElapsedSeconds(0);
      setTimerRunning(true);
      navigate(`/candidate/workspace/${sprintId}`, {
        state: { readOnly: false },
      });
    },
    [navigate],
  );

  useEffect(() => {
    const resolved = resolveNavFromLocation(
      location.pathname,
      reportId,
      locationState,
    );
    setActiveNav(resolved);
    if (reportId && FEEDBACK_REPORTS[reportId]) {
      setSelectedReportId(reportId);
    } else {
      setSelectedReportId('');
    }
    if (locationState?.workspaceBlockedNotice) {
      setBannerMessage(locationState.workspaceBlockedNotice);
    }
    syncSprintSession();
  }, [
    location.key,
    location.pathname,
    reportId,
    locationState,
    syncSprintSession,
  ]);

  useEffect(() => {
    window.addEventListener('focus', syncSprintSession);
    window.addEventListener('storage', syncSprintSession);
    return () => {
      window.removeEventListener('focus', syncSprintSession);
      window.removeEventListener('storage', syncSprintSession);
    };
  }, [syncSprintSession]);

  useEffect(() => {
    if (!timerRunning || !hasStartedAssessment || isActiveSprintSubmitted) {
      return;
    }

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (activeSprintId) {
          try {
            sessionStorage.setItem(
              `vettedsprint_elapsed_${activeSprintId}`,
              String(next),
            );
            sessionStorage.setItem(
              'vettedsprint_elapsed_seconds',
              String(next),
            );
          } catch {
            // ignore storage errors
          }
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    timerRunning,
    hasStartedAssessment,
    isActiveSprintSubmitted,
    activeSprintId,
  ]);

  useEffect(() => {
    if (!inspectedSubmission && !selectedItem) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setInspectedSubmission(null);
        setSelectedItem(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedSubmission, selectedItem]);

  const candidateTrackJobs = useMemo(
    () =>
      JOB_OPENINGS.filter(
        (job) =>
          selectedTracks.includes(job.trackLabel) ||
          selectedTracks.includes(job.track),
      ),
    [selectedTracks],
  );

  const availableTrackFilters = useMemo<TrackFilter[]>(() => {
    return TRACK_FILTERS.filter((filter) => {
      if (filter === 'All roles') return true;
      return candidateTrackJobs.some((job) => job.track === filter);
    });
  }, [candidateTrackJobs]);

  function toggleProfileTrack(trackOption: TrackOption | string) {
    const trackLabel = resolveTrackOptionLabel(trackOption);
    setSelectedTracks((prev) => {
      const exists = prev.includes(trackLabel);
      if (exists && prev.length === 1) {
        setBannerMessage('Select at least one track on your profile.');
        return prev;
      }
      const next = exists
        ? prev.filter((t) => t !== trackLabel)
        : [...prev, trackLabel];
      const nextPrimary = next[0] || 'Backend Engineering';
      setProfileTrack(nextPrimary);
      setSelectedTrack('All roles');
      setInspectingJob(null);
      persistProfileState(
        profileName,
        profileEmail,
        nextPrimary,
        next,
        profileLocation,
      );
      return next;
    });
  }

  const activeReport = selectedReportId
    ? FEEDBACK_REPORTS[selectedReportId] ?? null
    : null;

  const filterCounts = useMemo(
    () => ({
      All: ASSESSMENT_ITEMS.length,
      'In Progress': ASSESSMENT_ITEMS.filter((a) => a.status === 'In Progress')
        .length,
      'In Review': ASSESSMENT_ITEMS.filter((a) => a.status === 'In Review')
        .length,
      Verified: ASSESSMENT_ITEMS.filter((a) => a.status === 'Verified').length,
    }),
    [],
  );

  const visibleAssessments = useMemo(() => {
    if (assessmentFilter === 'All') return ASSESSMENT_ITEMS;
    return ASSESSMENT_ITEMS.filter((a) => a.status === assessmentFilter);
  }, [assessmentFilter]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return ASSESSMENT_HISTORY;
    return ASSESSMENT_HISTORY.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.track.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q) ||
        item.versionAndDate.toLowerCase().includes(q),
    );
  }, [historySearch]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidateTrackJobs.filter((job) => {
      const matchesTrack =
        selectedTrack === 'All roles' || job.track === selectedTrack;
      if (!matchesTrack) return false;
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.companyAndLocation.toLowerCase().includes(q) ||
        job.track.toLowerCase().includes(q) ||
        job.trackLabel.toLowerCase().includes(q) ||
        job.sprintName.toLowerCase().includes(q) ||
        job.description.toLowerCase().includes(q)
      );
    });
  }, [candidateTrackJobs, selectedTrack, searchQuery]);

  function openWorkspaceForItem(
    sprintId: string,
    options?: {
      readOnly?: boolean;
      submissionId?: string;
    },
  ) {
    const isReadOnly = Boolean(options?.readOnly);

    try {
      sessionStorage.setItem('vettedsprint_active_sprint_id', sprintId);
      sessionStorage.setItem(
        'vettedsprint_workspace_readonly',
        isReadOnly ? 'true' : 'false',
      );
      if (options?.submissionId) {
        sessionStorage.setItem(
          'vettedsprint_viewed_submission_id',
          options.submissionId,
        );
      } else {
        sessionStorage.removeItem('vettedsprint_viewed_submission_id');
      }
    } catch {
      return;
    }

    navigate(`/candidate/workspace/${sprintId}`, {
      state: {
        readOnly: isReadOnly,
        submissionId: options?.submissionId ?? null,
      },
    });
  }

  function handleCompleteSprintSubmission() {
    if (!activeSprintId) return;
    setTimerRunning(false);
    markSprintSubmittedInStorage(activeSprintId, elapsedSeconds);
    setSubmittedSprintIds(getSubmittedSprintIds());
    setActiveSprintId(null);
    setBannerMessage(
      `Sprint submitted at ${formatTimer(elapsedSeconds)}. Timer stopped.`,
    );
  }

  function openReport(nextReportId: string) {
    setSelectedReportId(nextReportId);
    setActiveNav('feedback-report');
    if (nextReportId && FEEDBACK_REPORTS[nextReportId]) {
      navigate(`/candidate/reports/${nextReportId}`, {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    } else {
      navigate('/candidate/reports', {
        state: { section: 'feedback-report', activeTab: 'feedback-report' },
      });
    }
  }

  function handleDownloadSummary() {
    if (!activeReport) return;

    const lines = [
      activeReport.title,
      `Candidate: ${profileName}`,
      `Overall Score: ${activeReport.overallScore}/100 (${activeReport.badgeText})`,
      `Summary: ${activeReport.metaSummary}`,
      '',
      'Skills Assessed & Criterion Scores:',
      ...activeReport.criteria.map(
        (c) => `- ${c.label}: ${c.score}/${c.maxScore} — ${c.note}`,
      ),
      '',
      `Strengths: ${activeReport.strengths}`,
      `Next improvements: ${activeReport.improvements}`,
      `Your submitted explanation: ${activeReport.submittedExplanation}`,
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeReport.id}-feedback-summary.txt`;
    link.click();
    URL.revokeObjectURL(url);

    setBannerMessage(`Downloaded feedback summary for ${activeReport.title}.`);
  }

  function handleNavClick(id: NavSection) {
    setInspectingJob(null);
    setInspectedSubmission(null);
    setBannerMessage(null);

    if (id === 'workspace') {
      const startedSprint = getStartedSprintId();

      if (!startedSprint) {
        setActiveSprintId(null);
        setTimerRunning(false);
        setActiveNav('job-openings');
        navigate('/candidate/openings', {
          state: { section: 'job-openings', activeTab: 'job-openings' },
        });
        setBannerMessage(
          'No unfinished sprint in progress. Choose a role in Job openings and click "Begin assessment" to open the workspace.',
        );
        return;
      }

      setActiveSprintId(startedSprint);
      openWorkspaceForItem(startedSprint, { readOnly: false });
      return;
    }

    if (id === 'feedback-report') {
      setActiveNav('feedback-report');
      if (selectedReportId && FEEDBACK_REPORTS[selectedReportId]) {
        navigate(`/candidate/reports/${selectedReportId}`, {
          state: { section: 'feedback-report', activeTab: 'feedback-report' },
        });
      } else {
        navigate('/candidate/reports', {
          state: { section: 'feedback-report', activeTab: 'feedback-report' },
        });
      }
      return;
    }

    const routeMap: Record<
      Exclude<NavSection, 'workspace' | 'feedback-report'>,
      string
    > = {
      dashboard: '/candidate/dashboard',
      'job-openings': '/candidate/openings',
      assessments: '/candidate/assessments',
      profile: '/candidate/profile',
    };

    setActiveNav(id);
    navigate(routeMap[id], { state: { section: id, activeTab: id } });
  }

  function handleAssessmentAction(item: AssessmentRowItem) {
    if (item.actionLabel === 'Resume sprint') {
      setTimerRunning(true);
      openWorkspaceForItem(item.sprintId, { readOnly: false });
      return;
    }
    if (item.actionLabel === 'View feedback') {
      openReport(item.reportId);
      return;
    }
    setInspectedSubmission(item);
  }

  function handleBeginAssessment(sprintId: string) {
    beginSprintSession(sprintId);
  }

  function handleLogout() {
    try {
      localStorage.removeItem('vettedsprint_auth');
      sessionStorage.removeItem('vettedsprint_started_assessment');
      sessionStorage.removeItem('vettedsprint_active_sprint_id');
      sessionStorage.removeItem('vettedsprint_workspace_readonly');
      sessionStorage.removeItem('vettedsprint_viewed_submission_id');
      sessionStorage.removeItem('vettedsprint_sprint_submitted');
      sessionStorage.removeItem('vettedsprint_submitted_sprint_id');
      sessionStorage.removeItem('vettedsprint_submitted_sprints');
      sessionStorage.removeItem('vettedsprint_elapsed_seconds');
      sessionStorage.removeItem('vettedsprint_timer_started_at');
    } catch {
      // ignore storage errors
    }
    setActiveSprintId(null);
    setSubmittedSprintIds([]);
    setElapsedSeconds(0);
    setTimerRunning(false);
    navigate('/login');
  }

  const pageTitle = useMemo(() => {
    if (activeNav === 'assessments') return 'Assessments';
    if (activeNav === 'workspace') return 'Sprint workspace';
    if (activeNav === 'feedback-report') return 'Feedback Report';
    if (activeNav === 'profile') return 'Candidate profile';
    return `Welcome, ${firstName}`;
  }, [activeNav, firstName]);

  const pageSubtitle = useMemo(() => {
    if (activeNav === 'assessments')
      return 'Track your active in-platform sprints, pending assessor reviews, and verified feedback reports.';
    if (activeNav === 'workspace')
      return 'Track-specific workspace environment.';
    if (activeNav === 'feedback-report')
      return 'Detailed skill evaluation, rubric breakdown, and submitted work.';
    if (activeNav === 'profile')
      return 'Manage your candidate profile, select one or more tracks, and choose your location and timezone.';
    return 'Pick a role from Job openings to begin your first ~30-minute practical assessment.';
  }, [activeNav]);

  const trackBadgeText =
    selectedTracks.length > 1
      ? `${selectedTracks.length} tracks`
      : `${(selectedTracks[0] || 'Backend').split(' ')[0]} track`;

  const scoreRingAngle = activeReport
    ? Math.round((activeReport.overallScore / 100) * 360)
    : 0;

  const isSubmittedInspectedItem = inspectedSubmission
    ? inspectedSubmission.status !== 'In Progress'
    : false;

  const completedAssessmentsTotal =
    ASSESSMENT_HISTORY.filter((item) => item.status === 'Verified').length +
    submittedSprintIds.length;

  return (
    <div className="flex min-h-screen bg-[#F4F8F7] text-[#0F172A]">
      {/* Left Sidebar */}
      <aside className="flex w-56 shrink-0 flex-col justify-between border-r border-slate-200/80 bg-white">
        <div>
          <div className="flex h-16 items-center border-b border-slate-100 px-5">
            <BrandLogo to="/" />
          </div>

          <nav aria-label="Candidate navigation" className="space-y-1 px-3 pt-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              const isWorkspaceLocked =
                item.id === 'workspace' && !hasStartedAssessment;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  aria-disabled={isWorkspaceLocked || undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#DCECE9] font-semibold text-[#0B7B71]'
                      : isWorkspaceLocked
                        ? 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-[#0F172A]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-[#0B7B71]'
                          : isWorkspaceLocked
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {isWorkspaceLocked && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                      Locked
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 border-t border-slate-100 p-3">
          <div className="flex items-center gap-2 px-2 py-1">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#0B7B71]" />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#0F172A]">
                {profileName}
              </p>
              <p className="truncate text-[10px] font-medium text-slate-600">
                {sidebarLocationLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#DCECE9] py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#CBE3DF]"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-700" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {activeNav !== 'assessments' &&
          activeNav !== 'feedback-report' &&
          activeNav !== 'job-openings' && (
            <header className="flex min-h-16 items-center bg-[#F4F8F7] px-6 pt-4 pb-3">
              <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    {pageTitle}
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {pageSubtitle}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleNavClick('job-openings')}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                  >
                    <Briefcase className="h-3.5 w-3.5" />
                    <span>Browse job openings</span>
                  </button>
                </div>
              </div>
            </header>
          )}

        {/* Body */}
        <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-6 pt-4 pb-8">
          {bannerMessage && (
            <div className="flex items-center justify-between rounded-xl border border-[#0B7B71]/25 bg-[#E6F4F2] px-4 py-2.5 text-xs font-medium text-[#09645C]">
              <span>{bannerMessage}</span>
              <button
                type="button"
                onClick={() => setBannerMessage(null)}
                className="text-[11px] font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* VIEW 1: DASHBOARD */}
          {activeNav === 'dashboard' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-700">
                    Completed assessments
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0F172A]">
                    {completedAssessmentsTotal}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {completedAssessmentsTotal === 0
                      ? 'No sprints submitted yet'
                      : `${completedAssessmentsTotal} sprint${
                          completedAssessmentsTotal === 1 ? '' : 's'
                        } submitted`}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-700">
                    Latest verified score
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-400">
                    --/100
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    Awaiting first verified sprint
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-700">
                    Active task timer
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#0B7B71]">
                    {hasStartedAssessment
                      ? formatTimer(elapsedSeconds)
                      : '00:00'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {activeSprintOpening
                      ? timerRunning
                        ? `Running · ${activeSprintOpening.sprintName}`
                        : `Paused · ${activeSprintOpening.sprintName}`
                      : 'No active sprint in progress'}
                  </p>
                </div>
              </div>

              {activeSprintOpening && !isActiveSprintSubmitted ? (
                <section className="rounded-xl border border-[#0B7B71]/30 bg-[#F3FAF9] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B7B71]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#0B7B71]" />
                        In progress · {activeSprintOpening.track}
                      </span>
                      <h2 className="mt-2 text-base font-bold text-[#0F172A]">
                        {activeSprintOpening.sprintName}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {activeSprintOpening.title} ·{' '}
                        {activeSprintOpening.companyAndLocation}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openWorkspaceForItem(activeSprintOpening.sprintId, {
                          readOnly: false,
                        })
                      }
                      className="rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                    >
                      Resume sprint
                    </button>
                  </div>
                </section>
              ) : (
                <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        Not started
                      </span>
                      <h2 className="mt-2 text-base font-bold text-[#0F172A]">
                        No active sprint in progress
                      </h2>
                      <p className="mt-1 text-xs text-slate-600">
                        Browse open roles in your track and start a practical
                        ~30-minute sprint to verify your skills.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="rounded-[6px] bg-[#1F53C4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3]"
                    >
                      Explore open roles
                    </button>
                  </div>
                </section>
              )}

              <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Assessment history
                    </h2>
                    <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                      {trackBadgeText}
                    </span>
                  </div>

                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="search"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Search assessment..."
                      className="w-full rounded-[6px] border border-slate-200/90 bg-[#F8FAFC] py-1.5 pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-500 focus:border-[#0B7B71] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {selectedItem ? (
                  <div className="mt-4 rounded-lg bg-[#F8FAFC] p-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedItem(null)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#0F172A]"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>Back to history</span>
                    </button>
                    <h3 className="mt-2 font-bold text-[#0F172A]">
                      {selectedItem.title}
                    </h3>
                    <p className="mt-1 text-[11px] text-slate-600">
                      {selectedItem.summary}
                    </p>
                  </div>
                ) : filteredHistory.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-10 text-center">
                    <ClipboardCheck className="mx-auto h-6 w-6 text-slate-400" />
                    <h3 className="mt-2.5 text-xs font-bold text-[#0F172A]">
                      No assessments completed yet
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-[11px] text-slate-600">
                      Your submitted sprints, assessor review statuses, and
                      verified scores will appear here once you complete your
                      first task.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Start first assessment</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[620px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200/80 text-[11px] font-semibold text-slate-600">
                          <th className="py-2.5 pr-4 font-semibold">
                            Assessment task
                          </th>
                          <th className="px-3 py-2.5 font-semibold">Track</th>
                          <th className="px-3 py-2.5 font-semibold">
                            Time spent
                          </th>
                          <th className="px-3 py-2.5 font-semibold">Score</th>
                          <th className="px-3 py-2.5 font-semibold">Status</th>
                          <th className="py-2.5 pl-3 text-right font-semibold">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredHistory.map((item) => (
                          <tr key={item.id} className="align-middle">
                            <td className="py-3.5 pr-4">
                              <p className="font-bold text-[#0F172A]">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-600">
                                {item.versionAndDate}
                              </p>
                            </td>
                            <td className="px-3 py-3.5 text-slate-700">
                              {item.track}
                            </td>
                            <td className="px-3 py-3.5 text-slate-700">
                              {item.timeSpent}
                            </td>
                            <td className="px-3 py-3.5">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  item.scoreVariant === 'verified-teal'
                                    ? 'bg-[#0B7B71] text-white'
                                    : item.scoreVariant === 'verified-blue'
                                      ? 'bg-[#1F53C4] text-white'
                                      : 'bg-[#DCECE9] text-[#0B7B71]'
                                }`}
                              >
                                {item.scoreLabel}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-slate-700">
                              {item.status}
                            </td>
                            <td className="py-3.5 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.actionLabel === 'View report') {
                                    openReport(item.reportId);
                                  } else {
                                    setSelectedItem(item);
                                  }
                                }}
                                className="rounded-[6px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50"
                              >
                                {item.actionLabel}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* VIEW 2: JOB OPENINGS */}
          {activeNav === 'job-openings' && (
            <div className="space-y-4">
              {!inspectingJob ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                        Open roles · Apply via micro-sprint
                      </h1>
                      <p className="mt-1 max-w-2xl text-xs text-slate-600">
                        Skip the CV queue. Every employer role below includes the
                        exact 3–7 day practical sprint you solve to apply directly
                        to the hiring team.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {availableTrackFilters.map((track) => {
                        const active = selectedTrack === track;
                        return (
                          <button
                            key={track}
                            type="button"
                            onClick={() => {
                              setSelectedTrack(track);
                              setInspectingJob(null);
                            }}
                            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#0B7B71] font-semibold text-white'
                                : 'bg-white text-slate-700 ring-1 ring-slate-200/80 hover:bg-slate-50'
                            }`}
                          >
                            {track}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full sm:w-52">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search assessment..."
                        className="w-full rounded-[6px] border border-slate-200/90 bg-white py-1.5 pr-3 pl-8 text-xs text-[#0F172A] placeholder:text-slate-500 focus:border-[#0B7B71] focus:outline-none"
                      />
                    </div>
                  </div>

                  {filteredJobs.length === 0 ? (
                    <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-center">
                      <p className="text-xs font-bold text-[#0F172A]">
                        No roles match your current filter in{' '}
                        {selectedTracks.join(', ')}.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleNavClick('profile')}
                        className="mt-3 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white hover:bg-[#09645C]"
                      >
                        Manage tracks in Profile
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {filteredJobs.map((job) => (
                        <article
                          key={job.id}
                          className="flex flex-col justify-between rounded-xl border border-slate-200/70 bg-white p-5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                                {job.companyAndLocation}
                              </span>
                              {job.compensation && (
                                <span className="text-[11px] font-semibold text-[#1F53C4]">
                                  {job.compensation}
                                </span>
                              )}
                            </div>

                            <h2 className="mt-3 text-base font-bold text-[#0F172A]">
                              {job.title}
                            </h2>

                            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                              {job.description}
                            </p>

                            <div className="mt-4 rounded-lg bg-[#F5F7F9] px-3.5 py-2.5">
                              <div className="flex items-center justify-between gap-2 text-[10px]">
                                <span className="font-medium text-slate-600">
                                  Required sprint to apply
                                </span>
                                <span
                                  className={
                                    job.sprintBadgeTone === 'teal'
                                      ? 'font-semibold text-[#0B7B71]'
                                      : 'font-semibold text-[#1F53C4]'
                                  }
                                >
                                  {job.sprintBadge}
                                </span>
                              </div>
                              <p className="mt-1 text-xs font-bold text-[#0F172A]">
                                {job.sprintName}
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between pt-1">
                            <span className="text-[10px] font-medium text-slate-600">
                              {job.applicantsCount === 0
                                ? 'Be the first to apply'
                                : `${job.applicantsCount} applicants in sprint`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setInspectingJob(job)}
                              className="rounded-[6px] bg-[#1F53C4] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1944A3]"
                            >
                              view job details
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setInspectingJob(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#0F172A]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to job openings</span>
                  </button>

                  <div className="rounded-xl border border-slate-200/70 bg-white p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                            {inspectingJob.trackLabel}
                          </span>
                          <span className="text-[11px] font-medium text-slate-600">
                            {inspectingJob.durationLabel}
                          </span>
                        </div>

                        <h2 className="mt-2.5 text-xl font-bold text-[#0F172A]">
                          {inspectingJob.sprintName}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {inspectingJob.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleBeginAssessment(inspectingJob.sprintId)
                        }
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        <span>Begin assessment</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="rounded-xl border border-slate-200/70 bg-white p-6 lg:col-span-7">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Role instructions
                      </h3>

                      <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
                        {inspectingJob.instructions.map((step) => (
                          <li key={step} className="flex items-start gap-2.5">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-6">
                        <h4 className="text-xs font-bold text-[#0F172A]">
                          Starter resources
                        </h4>
                        <div className="mt-2.5 space-y-2">
                          {inspectingJob.starterResources.map((res) => (
                            <div
                              key={res.file}
                              className="flex items-center justify-between rounded-[6px] border border-slate-200/80 bg-[#F8FAFC] px-3 py-2 text-xs"
                            >
                              <span className="font-mono text-[11px] font-medium text-[#0F172A]">
                                {res.file}
                              </span>
                              <span className="text-[10px] font-medium text-slate-600">
                                {res.tag}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200/70 bg-white p-6 lg:col-span-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Evaluation rubric
                        </h3>
                        <span className="text-[10px] font-medium text-slate-600">
                          100% transparent
                        </span>
                      </div>

                      <div className="mt-3.5 space-y-3">
                        {inspectingJob.rubric.map((criterion) => (
                          <div
                            key={criterion.title}
                            className="rounded-lg border border-slate-200/70 bg-[#F8FAFC] p-3.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F172A]">
                              <span>{criterion.title}</span>
                              <span className="text-[#0B7B71]">
                                {criterion.weight}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                              {criterion.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: ASSESSMENTS */}
          {activeNav === 'assessments' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                    Assessments
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Track your active in-platform sprints, pending assessor
                    reviews, and verified feedback reports.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavClick('job-openings')}
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Browse job openings</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    ['All', 'In Progress', 'In Review', 'Verified'] as const
                  ).map((tab) => {
                    const active = assessmentFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setAssessmentFilter(tab);
                          setInspectedSubmission(null);
                        }}
                        className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-[#0B7B71] font-semibold text-white'
                            : 'bg-[#F5F7F9] text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        {tab} ({filterCounts[tab]})
                      </button>
                    );
                  })}
                </div>

                {inspectedSubmission ? (
                  <div className="mt-4 space-y-2 rounded-lg bg-[#F8FAFC] p-4 text-xs">
                    <button
                      type="button"
                      onClick={() => setInspectedSubmission(null)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#0F172A]"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>
                        Back to assessments
                        {isSubmittedInspectedItem ? ' · Submitted' : ''}
                      </span>
                    </button>
                    <h3 className="font-bold text-[#0F172A]">
                      {inspectedSubmission.title}
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      {inspectedSubmission.submissionSummary}
                    </p>
                  </div>
                ) : visibleAssessments.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-12 text-center">
                    <ClipboardCheck className="mx-auto h-6 w-6 text-slate-400" />
                    <h2 className="mt-2.5 text-xs font-bold text-[#0F172A]">
                      {assessmentFilter === 'All'
                        ? 'No assessments yet'
                        : `No ${assessmentFilter.toLowerCase()} assessments`}
                    </h2>
                    <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-slate-600">
                      You have not started or submitted any micro-sprints yet.
                      Select an open role to begin an assessment in the
                      workspace.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Browse job openings</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {visibleAssessments.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/60 bg-[#FAFBFB] px-4 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <h2 className="text-sm font-bold text-[#0F172A]">
                            {item.title}
                          </h2>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {item.metaLine}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAssessmentAction(item)}
                          className="rounded-[6px] bg-[#0B7B71] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                        >
                          {item.actionLabel}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 4: FEEDBACK REPORT */}
          {activeNav === 'feedback-report' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] font-medium text-slate-600">
                  {activeReport?.breadcrumbTrail ||
                    'Openings > Sprint > Submitted > Feedback Report'}
                </p>

                {REPORT_LIST.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[11px] font-medium text-slate-600">
                      Previous reports:
                    </span>
                    <div className="relative">
                      <select
                        aria-label="Previous reports"
                        value={selectedReportId}
                        onChange={(e) => openReport(e.target.value)}
                        className="appearance-none rounded-[6px] border border-slate-200/90 bg-white py-1.5 pr-7 pl-3 text-[11px] font-medium text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                      >
                        {REPORT_LIST.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.dropdownLabel}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>
                )}
              </div>

              {!activeReport ? (
                <div className="rounded-xl border border-slate-200/70 bg-white p-6 sm:p-8">
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#FAFBFB] px-6 py-12 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-slate-200 bg-white">
                      <span className="text-xs font-extrabold text-[#0B7B71]">
                        0/100
                      </span>
                    </div>

                    <h2 className="mt-4 text-base font-bold text-[#0F172A]">
                      No feedback report yet
                    </h2>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                      No assessment has been completed and verified yet. Once you
                      submit a sprint and receive assessor feedback, your
                      detailed rubric breakdown will appear here.
                    </p>

                    <button
                      type="button"
                      onClick={() => handleNavClick('job-openings')}
                      className="mt-5 inline-flex items-center gap-2 rounded-[6px] bg-[#0B7B71] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Browse job openings</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div
                          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full p-[3px]"
                          style={{
                            background: `conic-gradient(#0B7B71 ${scoreRingAngle}deg, #E2E8F0 ${scoreRingAngle}deg 360deg)`,
                          }}
                        >
                          <div className="flex h-full w-full items-center justify-center rounded-full bg-white text-xs font-bold text-[#0B7B71]">
                            {activeReport.overallScore}/100
                          </div>
                        </div>

                        <div>
                          <span className="inline-block rounded-full bg-[#DCECE9] px-2.5 py-0.5 text-[10px] font-semibold text-[#0B7B71]">
                            {activeReport.badgeText}
                          </span>
                          <h1 className="mt-1.5 text-lg font-bold text-[#0F172A]">
                            {activeReport.title}
                          </h1>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {activeReport.metaSummary}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleDownloadSummary}
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#0B7B71] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#09645C]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download feedback summary</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-7">
                      <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-bold text-[#0F172A]">
                            Skills assessed &amp; criterion scores
                          </h2>
                          <span className="text-[11px] font-medium text-slate-600">
                            {activeReport.criteriaCountLabel}
                          </span>
                        </div>

                        <div className="mt-4 space-y-4">
                          {activeReport.criteria.map((c) => (
                            <div key={c.label}>
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[#0F172A]">
                                  {c.label}
                                </span>
                                <span className="font-bold text-[#0B7B71]">
                                  {c.score} / {c.maxScore}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full ${
                                    c.barColor === 'blue'
                                      ? 'bg-[#1F53C4]'
                                      : 'bg-[#0B7B71]'
                                  }`}
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      Math.round((c.score / c.maxScore) * 100),
                                    )}%`,
                                  }}
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-slate-600">
                                {c.note}
                              </p>
                            </div>
                          ))}
                        </div>
                      </section>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                            <ThumbsUp className="h-3.5 w-3.5 text-[#0F172A]" />
                            <span>Strengths</span>
                          </div>
                          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                            {activeReport.strengths}
                          </p>
                        </section>

                        <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                            <TrendingUp className="h-3.5 w-3.5 text-[#1F53C4]" />
                            <span>Next improvements</span>
                          </div>
                          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                            {activeReport.improvements}
                          </p>
                        </section>
                      </div>
                    </div>

                    <div className="space-y-4 lg:col-span-5">
                      <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                          <ShieldCheck className="h-4 w-4 text-[#0B7B71]" />
                          <span>Platform Submission &amp; Session Record</span>
                        </div>

                        <p className="mt-3 text-[11px] font-bold text-[#0F172A]">
                          Method: {activeReport.submissionMethod}
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                          {activeReport.submissionDetail}
                        </p>

                        <ul className="mt-3.5 space-y-2 text-[11px] font-medium text-[#0B7B71]">
                          {activeReport.sessionChecks.map((check) => (
                            <li
                              key={check}
                              className="flex items-center gap-2"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0B7B71]" />
                              <span>{check}</span>
                            </li>
                          ))}
                        </ul>
                      </section>

                      <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                        <h2 className="text-xs font-bold text-[#0F172A]">
                          Your submitted explanation
                        </h2>
                        <p className="mt-2.5 text-[11px] leading-relaxed text-slate-700">
                          {activeReport.submittedExplanation}
                        </p>
                      </section>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* VIEW 5: PROFILE */}
          {activeNav === 'profile' && (
            <div className="space-y-4">
              <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0B7B71] text-sm font-bold text-white">
                    {avatarInitials}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-bold text-[#0F172A]">
                        {profileName}
                      </h2>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        New candidate
                      </span>
                    </div>

                    <div className="mt-1">
                      <span className="inline-block rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        ID: Candidate #VS-0001
                      </span>
                    </div>

                    <p className="mt-1.5 text-[11px] text-slate-600">
                      {profileLocation} · {selectedTracks.join(', ')} · Open to
                      remote EMEA &amp; global roles
                    </p>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Verified micro-sprints
                      </h3>
                      <span className="text-[11px] font-medium text-slate-600">
                        {VERIFIED_MICRO_SPRINTS.length} completed
                      </span>
                    </div>

                    {VERIFIED_MICRO_SPRINTS.length === 0 ? (
                      <div className="mt-3.5 rounded-lg border border-dashed border-slate-200 bg-[#FAFBFB] px-4 py-6 text-center">
                        <p className="text-xs font-semibold text-[#0F172A]">
                          No verified micro-sprints yet
                        </p>
                        <p className="mt-1 text-[11px] text-slate-600">
                          Complete and verify your first practical sprint to
                          earn a verified badge on your profile.
                        </p>
                      </div>
                    ) : (
                      <div className="mt-3.5 space-y-2.5">
                        {VERIFIED_MICRO_SPRINTS.map((sprint) => (
                          <button
                            key={sprint.id}
                            type="button"
                            onClick={() => openReport(sprint.reportId)}
                            className="flex w-full items-center justify-between gap-3 rounded-lg bg-[#F5F7F9] px-4 py-3 text-left transition-colors hover:bg-[#EDF1F5]"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0F172A]">
                                {sprint.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-600">
                                {sprint.subtitle}
                              </p>
                            </div>

                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white ${
                                sprint.badgeTone === 'teal'
                                  ? 'bg-[#0B7B71]'
                                  : 'bg-[#1F53C4]'
                              }`}
                            >
                              {sprint.scoreLabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Demonstrated skills
                      </h3>
                      <span className="text-[11px] font-medium text-slate-600">
                        {demonstratedSkills.length} verified
                      </span>
                    </div>

                    {demonstratedSkills.length === 0 ? (
                      <p className="mt-2.5 text-xs text-slate-600">
                        Verified skills will appear automatically as you complete
                        micro-sprints.
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {demonstratedSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-full bg-[#DCECE9] px-3 py-1 text-xs font-medium text-[#0F172A]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-slate-200/70 bg-white p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        Preferred sprint tracks
                      </h3>
                      <span className="text-[11px] font-medium text-slate-600">
                        {selectedTracks.length} active
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {ALL_TRACKS.map((trackOption) => {
                        const trackName = resolveTrackOptionLabel(trackOption);
                        const trackKey = resolveTrackOptionKey(trackOption);
                        const active = selectedTracks.includes(trackName);
                        return (
                          <button
                            key={trackKey}
                            type="button"
                            onClick={() => toggleProfileTrack(trackOption)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'bg-[#0B7B71] font-semibold text-white'
                                : 'bg-[#F5F7F9] text-slate-700 hover:bg-slate-200/70'
                            }`}
                          >
                            {active ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Plus className="h-3 w-3" />
                            )}
                            <span>{trackName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>

                <div className="space-y-3.5 rounded-xl border border-slate-200/70 bg-white p-5 lg:col-span-5">
                  <h3 className="text-sm font-bold text-[#0F172A]">Profile</h3>

                  <div>
                    <label
                      htmlFor="candidate-display-name"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Display name
                    </label>
                    <input
                      id="candidate-display-name"
                      type="text"
                      value={profileName}
                      onChange={(e) => {
                        const nextName = e.target.value;
                        setProfileName(nextName);
                        persistProfileState(
                          nextName,
                          profileEmail,
                          profileTrack,
                          selectedTracks,
                          profileLocation,
                        );
                      }}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="candidate-email"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Email
                    </label>
                    <input
                      id="candidate-email"
                      type="email"
                      value={profileEmail}
                      onChange={(e) => {
                        const nextEmail = e.target.value;
                        setProfileEmail(nextEmail);
                        persistProfileState(
                          profileName,
                          nextEmail,
                          profileTrack,
                          selectedTracks,
                          profileLocation,
                        );
                      }}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="candidate-track"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Primary track
                    </label>
                    <input
                      id="candidate-track"
                      type="text"
                      value={profileTrack}
                      onChange={(e) => {
                        const nextTrack = e.target.value;
                        setProfileTrack(nextTrack);
                        persistProfileState(
                          profileName,
                          profileEmail,
                          nextTrack,
                          selectedTracks,
                          profileLocation,
                        );
                      }}
                      className="mt-1 w-full rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="candidate-location"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Location &amp; timezone
                    </label>
                    <div className="relative mt-1">
                      <select
                        id="candidate-location"
                        value={profileLocation}
                        onChange={(e) => {
                          const nextLocation = e.target.value;
                          setProfileLocation(nextLocation);
                          persistProfileState(
                            profileName,
                            profileEmail,
                            profileTrack,
                            selectedTracks,
                            nextLocation,
                          );
                        }}
                        className="w-full appearance-none rounded-[6px] border border-slate-200 bg-white py-2 pr-8 pl-3 text-xs text-[#0F172A] focus:border-[#0B7B71] focus:outline-none"
                      >
                        {LOCATION_TIMEZONE_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>

                  {hasStartedAssessment && !isActiveSprintSubmitted && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleCompleteSprintSubmission}
                        className="w-full rounded-[6px] border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Mark current sprint as submitted
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}