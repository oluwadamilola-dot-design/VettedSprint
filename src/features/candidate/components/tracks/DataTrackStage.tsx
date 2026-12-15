import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import CodeMirror from '@uiw/react-codemirror';
import { sql } from '@codemirror/lang-sql';
import { python } from '@codemirror/lang-python';
import { EditorView } from '@codemirror/view';
import { useSprintSession, type SprintTrackId } from '../../../../stores/useSprintSession';

interface CohortMetric {
  channel: string;
  signups: number;
  activated: number;
  conversionPct: number;
}

const SAMPLE_DATASET: CohortMetric[] = [
  { channel: 'Organic Search', signups: 1420, activated: 682, conversionPct: 48.0 },
  { channel: 'Partner Referral', signups: 860, activated: 498, conversionPct: 57.9 },
  { channel: 'Paid Social', signups: 1940, activated: 543, conversionPct: 28.0 },
  { channel: 'Direct / Email', signups: 610, activated: 372, conversionPct: 61.0 },
];

export default function DataTrackStage({
  track,
}: {
  track: Extract<SprintTrackId, 'data-analysis' | 'data-science'>;
}) {
  const isDataScience = track === 'data-science';
  const [query, setQuery] = useState(
    isDataScience
      ? `# Compute weighted activation lift and flag underperforming acquisition channels\nimport pandas as pd\n\ndef evaluate_channels(df):\n    df['lift'] = df['activated'] / df['signups']\n    return df.sort_values('lift', ascending=False)\n`
      : `-- Identify channels with activation rate above 50% and rank by activated users\nSELECT channel, signups, activated, ROUND((activated * 100.0) / signups, 1) AS conversion_pct\nFROM onboarding_funnel\nWHERE (activated * 100.0) / signups > 50\nORDER BY activated DESC;\n`
  );

  const { updateArtifact, recordBlockedPaste, isSubmitted } = useSprintSession();

  const extensions = useMemo(
    () => [
      isDataScience ? python() : sql(),
      EditorView.domEventHandlers({
        paste: (e) => {
          e.preventDefault();
          recordBlockedPaste();
          return true;
        },
      }),
    ],
    [isDataScience, recordBlockedPaste]
  );

  const handleQueryChange = (val: string) => {
    setQuery(val);
    updateArtifact({
      engine: 'data-stage',
      language: isDataScience ? 'python' : 'sql',
      queryCode: val,
      datasetSummary: SAMPLE_DATASET,
    });
  };

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto bg-[#F8FAFC] p-4">
      {/* Top Split: Dataset Grid + Live Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold text-slate-800">
            Reference Dataset: Q4 Onboarding Funnel
          </p>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5 font-medium">Acquisition Channel</th>
                <th className="py-1.5 font-medium">Signups</th>
                <th className="py-1.5 font-medium">Activated</th>
                <th className="py-1.5 font-medium">Activation %</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_DATASET.map((metric) => (
                <tr key={metric.channel} className="border-b border-slate-100 text-slate-700">
                  <td className="py-1.5">{metric.channel}</td>
                  <td className="py-1.5">{metric.signups}</td>
                  <td className="py-1.5">{metric.activated}</td>
                  <td className="py-1.5">{metric.conversionPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="mb-2 text-xs font-semibold text-slate-800">
            Activation Conversion by Channel (%)
          </p>
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={SAMPLE_DATASET}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="channel" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="conversionPct" fill="#4F46E5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom: SQL / Python Analysis Editor */}
      <div className="flex flex-1 flex-col rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <span className="font-semibold text-slate-700">
            {isDataScience ? 'Python Modeling & Diagnostic Script' : 'SQL Analysis Query'}
          </span>
          <span className="text-[11px] text-slate-500">Paste blocked</span>
        </div>
        <div className="flex-1 overflow-auto">
          <CodeMirror
            value={query}
            height="180px"
            extensions={extensions}
            editable={!isSubmitted}
            onChange={handleQueryChange}
          />
        </div>
      </div>
    </div>
  );
}