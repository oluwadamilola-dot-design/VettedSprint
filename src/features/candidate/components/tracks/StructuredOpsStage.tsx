import { useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Plus } from 'lucide-react';
import { useSprintSession, type SprintTrackId } from '../../../../stores/useSprintSession';

interface MatrixRow {
  id: string;
  item: string;
  priority: 'P0 - Urgent' | 'P1 - High' | 'P2 - Normal';
  ownerOrMetric: string;
}

export default function StructuredOpsStage({
  track,
}: {
  track: Extract<SprintTrackId, 'product-management' | 'virtual-assistance'>;
}) {
  const isPM = track === 'product-management';
  const { updateArtifact, recordBlockedPaste, isSubmitted } = useSprintSession();

  const [rows, setRows] = useState<MatrixRow[]>(
    isPM
      ? [
          { id: '1', item: 'One-click employer report verification link', priority: 'P0 - Urgent', ownerOrMetric: 'Impact: High | Effort: 2d' },
          { id: '2', item: 'Automated rubric calibration reminder', priority: 'P1 - High', ownerOrMetric: 'Impact: Med | Effort: 1d' },
        ]
      : [
          { id: '1', item: 'Reschedule overlapping board investor call (GMT+1 vs EST)', priority: 'P0 - Urgent', ownerOrMetric: 'Confirm within 1 hr' },
          { id: '2', item: 'Compile Q3 vendor invoice approvals for CFO sign-off', priority: 'P1 - High', ownerOrMetric: 'Due EOD Thursday' },
        ]
  );

  const editor = useEditor({
    extensions: [StarterKit],
    editable: !isSubmitted,
    content: isPM
      ? `<h3>Problem Statement & Scope</h3><p>Define the core user friction, success metrics, and rollout guardrails below...</p><h3>Acceptance Criteria</h3><ul><li>Given a verified candidate report, when an employer opens the link...</li></ul>`
      : `<h3>Executive Triage & Action Plan</h3><p>Outline the communication sequence, calendar conflict resolution, and stakeholder updates below...</p><ul><li>Confirm timezone alignment with all external attendees before sending invites.</li></ul>`,
    editorProps: {
      handlePaste: (_view, event) => {
        event.preventDefault();
        recordBlockedPaste();
        return true;
      },
      attributes: {
        class: 'prose prose-sm max-w-none p-4 focus:outline-none min-h-[180px] text-slate-800',
      },
    },
    onUpdate: ({ editor: instance }) => {
      updateArtifact({
        engine: 'structured-ops',
        documentHtml: instance.getHTML(),
        matrixRows: rows,
      });
    },
  });

  const addMatrixRow = () => {
    if (isSubmitted) return;
    const next: MatrixRow[] = [
      ...rows,
      {
        id: String(Date.now()),
        item: '',
        priority: 'P1 - High',
        ownerOrMetric: '',
      },
    ];
    setRows(next);
    updateArtifact({
      engine: 'structured-ops',
      documentHtml: editor?.getHTML() ?? '',
      matrixRows: next,
    });
  };

  const updateRow = (id: string, field: keyof MatrixRow, value: string) => {
    if (isSubmitted) return;
    const next = rows.map((r) => (r.id === id ? { ...r, [field]: value } : r));
    setRows(next);
    updateArtifact({
      engine: 'structured-ops',
      documentHtml: editor?.getHTML() ?? '',
      matrixRows: next,
    });
  };

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto bg-[#F8FAFC] p-4">
      {/* Structured Specification / Briefing Document */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
          <span className="font-semibold text-slate-800">
            {isPM ? 'Product Requirements Brief (PRD)' : 'Executive Operations & Comms Brief'}
          </span>
          <span className="text-[11px] text-slate-500">External paste blocked</span>
        </div>
        <EditorContent editor={editor} />
      </div>

      {/* Prioritization / Triage Matrix */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800">
            {isPM ? 'Feature Prioritization Matrix' : 'Inbox & Schedule Triage Matrix'}
          </span>
          <button
            type="button"
            onClick={addMatrixRow}
            disabled={isSubmitted}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Item
          </button>
        </div>

        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.id} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={row.item}
                disabled={isSubmitted}
                onChange={(e) => updateRow(row.id, 'item', e.target.value)}
                placeholder={isPM ? 'Deliverable or user story...' : 'Task or stakeholder request...'}
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-6"
              />
              <select
                value={row.priority}
                disabled={isSubmitted}
                onChange={(e) => updateRow(row.id, 'priority', e.target.value)}
                className="rounded border border-slate-200 px-2 py-1.5 text-xs sm:col-span-3"
              >
                <option>P0 - Urgent</option>
                <option>P1 - High</option>
                <option>P2 - Normal</option>
              </select>
              <input
                type="text"
                value={row.ownerOrMetric}
                disabled={isSubmitted}
                onChange={(e) => updateRow(row.id, 'ownerOrMetric', e.target.value)}
                placeholder={isPM ? 'Impact / Effort...' : 'SLA / Owner...'}
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-3"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}