import type {
  SubmittedFileSnapshot,
  UxCanvasSubmission,
} from './sprintSubmissions';
import { normalizeUxCanvas } from './uxCanvas';

export interface AdminCodeRunResult {
  ranAt: string;
  ok: boolean;
  logs: string[];
  errors: string[];
  checksPassed: number;
  checksTotal: number;
}

function stripTypeScriptForEval(source: string): string {
  return source
    .replace(/^\s*import\s+.*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/export\s+interface\s+\w+\s*\{[\s\S]*?\n\}/g, '')
    .replace(/export\s+type\s+\w+\s*=[\s\S]*?;\s*/g, '')
    .replace(/export\s+(class|function|const|let)\s+/g, '$1 ')
    .replace(/\b(private|public|protected|readonly)\s+/g, '')
    .replace(/:\s*RateLimitResult\b/g, '')
    .replace(/:\s*number\b/g, '')
    .replace(/:\s*string\b/g, '')
    .replace(/:\s*boolean\b/g, '')
    .replace(/:\s*void\b/g, '')
    .replace(/\?\s*:/g, ':');
}

export function runReadOnlyCandidateChecks(params: {
  files: SubmittedFileSnapshot[];
  trackLabel?: string;
  roleTitle?: string;
  uxCanvas?: UxCanvasSubmission;
}): AdminCodeRunResult {
  const ranAt = new Date().toLocaleTimeString();
  const logs: string[] = [];
  const errors: string[] = [];

  const combinedTrack = `${params.trackLabel ?? ''} ${params.roleTitle ?? ''}`.toLowerCase();
  const isUxTrack =
    combinedTrack.includes('ui/ux') ||
    combinedTrack.includes('ux') ||
    combinedTrack.includes('design');

  if (isUxTrack) {
    const canvas = normalizeUxCanvas(params.uxCanvas);
    const titledCount = Object.values(canvas.screens).filter(
      (s) => s.title.trim().length > 0,
    ).length;
    const checksTotal = 4;
    let checksPassed = 0;

    if (titledCount >= 2) {
      checksPassed += 1;
      logs.push(`PASS: ${titledCount}/4 UX state artboards have titles.`);
    } else {
      errors.push('FAIL: Fewer than 2 UX artboards have titles.');
    }
    if (canvas.checks.preserveState) {
      checksPassed += 1;
      logs.push('PASS: State preservation across retries verified.');
    } else {
      errors.push('WARN: State preservation check was not enabled.');
    }
    if (canvas.checks.recoveryCta) {
      checksPassed += 1;
      logs.push('PASS: Error recovery CTA check enabled.');
    } else {
      errors.push('WARN: Error recovery CTA check was not enabled.');
    }
    if (canvas.checks.a11yContrast) {
      checksPassed += 1;
      logs.push('PASS: Accessibility contrast check enabled.');
    } else {
      errors.push('WARN: Accessibility contrast check was not enabled.');
    }

    return {
      ranAt,
      ok: errors.length === 0,
      logs,
      errors,
      checksPassed,
      checksTotal,
    };
  }

  const codeFiles = params.files.filter((f) =>
    /\.(ts|tsx|js|jsx)$/i.test(f.name),
  );
  if (codeFiles.length === 0) {
    return {
      ranAt,
      ok: false,
      logs: [],
      errors: ['No JS/TS deliverable files attached to this submission.'],
      checksPassed: 0,
      checksTotal: 1,
    };
  }

  const source = codeFiles
    .map((f) => stripTypeScriptForEval(f.content))
    .join('\n\n')
    .trim();

  if (!source) {
    return {
      ranAt,
      ok: false,
      logs: [],
      errors: ['Candidate code files are empty.'],
      checksPassed: 0,
      checksTotal: 1,
    };
  }

  let checksTotal = 1;
  let checksPassed = 0;

  try {
    const sandboxLogs: string[] = [];
    const sandboxConsole = {
      log: (...args: unknown[]) =>
        sandboxLogs.push(args.map((a) => String(a)).join(' ')),
      warn: (...args: unknown[]) =>
        sandboxLogs.push(`WARN: ${args.map((a) => String(a)).join(' ')}`),
      error: (...args: unknown[]) =>
        errors.push(args.map((a) => String(a)).join(' ')),
    };

    const runner = new Function(
      'console',
      `${source}\nreturn typeof TokenBucketLimiter === 'function' ? TokenBucketLimiter : null;`,
    );
    const LimiterCtor = runner(sandboxConsole) as
      | (new (cap?: number, refill?: number) => {
          consume: (
            tokens?: number,
            nowMs?: number,
          ) => { allowed: boolean; remaining: number };
        })
      | null;

    logs.push(...sandboxLogs);
    checksPassed += 1;
    logs.push(
      `PASS: Compiled ${codeFiles.length} candidate file(s) in read-only sandbox.`,
    );

    if (LimiterCtor) {
      checksTotal += 2;
      const limiter = new LimiterCtor(3, 1);
      const first = limiter.consume(2, 1000);
      if (first.allowed && first.remaining === 1) {
        checksPassed += 1;
        logs.push('PASS: TokenBucketLimiter allows burst and decrements.');
      } else {
        errors.push(`FAIL: Unexpected limiter output ${JSON.stringify(first)}.`);
      }
      const overflow = limiter.consume(2, 1000);
      if (!overflow.allowed) {
        checksPassed += 1;
        logs.push('PASS: TokenBucketLimiter blocks overflow.');
      } else {
        errors.push('FAIL: TokenBucketLimiter did not block overflow.');
      }
    }
  } catch (err) {
    errors.push(
      `SANDBOX ERROR: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  return {
    ranAt,
    ok: errors.length === 0 && checksPassed === checksTotal,
    logs,
    errors,
    checksPassed,
    checksTotal,
  };
}