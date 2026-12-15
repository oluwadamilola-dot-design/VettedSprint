import { useMemo, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { EditorView } from '@codemirror/view';
import { useSprintSession, type SprintTrackId } from '../../../../stores/useSprintSession';

const STARTER_CODE: Record<'frontend' | 'backend' | 'cybersecurity', { filename: string; code: string }> = {
  frontend: {
    filename: 'useDebounceSearch.ts',
    code: `import { useState, useEffect } from 'react';

// TASK: Implement a debounced search hook with abort-safe request handling
export function useDebounceSearch(query: string, delayMs = 300) {
  const [debounced, setDebounced] = useState(query);

  useEffect(() => {
    // TODO: Set timer and clean up on unmount or query change
  }, [query, delayMs]);

  return debounced;
}
`,
  },
  backend: {
    filename: 'rateLimiter.ts',
    code: `// TASK: Implement a sliding-window API rate limiter (max 60 req / 60s per IP)
interface RequestLog {
  timestamps: number[];
}

const store = new Map<string, RequestLog>();

export function isRateLimited(clientIp: string, now = Date.now()): boolean {
  // TODO: Prune timestamps older than 60,000ms and enforce threshold
  return false;
}
`,
  },
  cybersecurity: {
    filename: 'authPolicyAudit.json',
    code: `{
  "service": "payment-gateway-api",
  "auditFindings": [
    {
      "id": "SEC-01",
      "issue": "JWT secret hardcoded in fallback environment config",
      "severity": "HIGH",
      "remediation": ""
    }
  ]
}
`,
  },
};

export default function CodeTrackStage({
  track,
}: {
  track: Extract<SprintTrackId, 'frontend' | 'backend' | 'cybersecurity'>;
}) {
  const starter = STARTER_CODE[track];
  const [code, setCode] = useState(starter.code);
  const { updateArtifact, recordBlockedPaste, isSubmitted } = useSprintSession();

  const extensions = useMemo(() => {
    const langExt =
      track === 'cybersecurity'
        ? json()
        : track === 'backend'
          ? javascript({ typescript: true })
          : javascript({ jsx: true, typescript: true });

    // Intercept paste events inside CodeMirror
    const blockPasteExt = EditorView.domEventHandlers({
      paste: (event) => {
        event.preventDefault();
        recordBlockedPaste();
        return true;
      },
    });

    return [langExt, blockPasteExt];
  }, [track, recordBlockedPaste]);

  const handleChange = (val: string) => {
    setCode(val);
    updateArtifact({
      engine: 'codemirror',
      filename: starter.filename,
      sourceCode: val,
    });
  };

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
        <span className="font-mono font-medium text-slate-700">{starter.filename}</span>
        <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
          External Paste Disabled
        </span>
      </div>
      <div className="flex-1 overflow-auto">
        <CodeMirror
          value={code}
          height="100%"
          extensions={extensions}
          editable={!isSubmitted}
          onChange={handleChange}
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            highlightActiveLine: true,
          }}
        />
      </div>
    </div>
  );
}