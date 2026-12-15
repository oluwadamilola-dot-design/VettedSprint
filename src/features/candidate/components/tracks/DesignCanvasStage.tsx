import { useState } from 'react';
import { Stage, Layer, Rect, Text, Group } from 'react-konva';
import { Square, Type, MousePointerClick, Trash2 } from 'lucide-react';
import { useSprintSession } from '../../../../stores/useSprintSession';

interface CanvasNode {
  id: string;
  kind: 'frame' | 'button' | 'label';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fill: string;
  textColor: string;
}

const INITIAL_NODES: CanvasNode[] = [
  {
    id: 'frame-1',
    kind: 'frame',
    x: 40,
    y: 32,
    width: 340,
    height: 420,
    text: 'Mobile Checkout Screen (375px)',
    fill: '#FFFFFF',
    textColor: '#64748B',
  },
  {
    id: 'lbl-1',
    kind: 'label',
    x: 64,
    y: 78,
    width: 280,
    height: 36,
    text: 'Order Summary & Delivery Window',
    fill: '#F1F5F9',
    textColor: '#0F172A',
  },
  {
    id: 'btn-1',
    kind: 'button',
    x: 64,
    y: 380,
    width: 292,
    height: 44,
    text: 'Confirm & Pay',
    fill: '#4F46E5',
    textColor: '#FFFFFF',
  },
];

export default function DesignCanvasStage() {
  const [nodes, setNodes] = useState<CanvasNode[]>(INITIAL_NODES);
  const [selectedId, setSelectedId] = useState<string>('btn-1');
  const { updateArtifact, isSubmitted } = useSprintSession();

  const syncNodes = (nextNodes: CanvasNode[]) => {
    setNodes(nextNodes);
    updateArtifact({
      engine: 'konva-canvas',
      nodeCount: nextNodes.length,
      nodes: nextNodes,
    });
  };

  const addNode = (kind: CanvasNode['kind']) => {
    if (isSubmitted) return;
    const id = `${kind}-${Date.now()}`;
    const preset: Record<CanvasNode['kind'], Omit<CanvasNode, 'id' | 'kind'>> = {
      frame: {
        x: 410,
        y: 32,
        width: 300,
        height: 260,
        text: 'Card Container',
        fill: '#FFFFFF',
        textColor: '#475569',
      },
      label: {
        x: 90,
        y: 140,
        width: 240,
        height: 36,
        text: 'Section Heading',
        fill: '#F8FAFC',
        textColor: '#0F172A',
      },
      button: {
        x: 90,
        y: 210,
        width: 200,
        height: 40,
        text: 'Primary Action',
        fill: '#0D9488',
        textColor: '#FFFFFF',
      },
    };
    syncNodes([...nodes, { id, kind, ...preset[kind] }]);
    setSelectedId(id);
  };

  const selectedNode = nodes.find((n) => n.id === selectedId);

  const updateSelectedText = (text: string) => {
    if (!selectedNode || isSubmitted) return;
    syncNodes(nodes.map((n) => (n.id === selectedId ? { ...n, text } : n)));
  };

  const deleteSelected = () => {
    if (!selectedNode || isSubmitted) return;
    const filtered = nodes.filter((n) => n.id !== selectedId);
    syncNodes(filtered);
    setSelectedId(filtered[0]?.id ?? '');
  };

  return (
    <div className="flex h-full flex-col bg-[#F8FAFC]">
      {/* Canvas Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => addNode('frame')}
            disabled={isSubmitted}
            className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Square className="h-3.5 w-3.5 text-indigo-600" />
            Add Frame
          </button>
          <button
            type="button"
            onClick={() => addNode('label')}
            disabled={isSubmitted}
            className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Type className="h-3.5 w-3.5 text-slate-600" />
            Add Label
          </button>
          <button
            type="button"
            onClick={() => addNode('button')}
            disabled={isSubmitted}
            className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <MousePointerClick className="h-3.5 w-3.5 text-teal-600" />
            Add CTA Button
          </button>
        </div>

        {/* Selected Node Inspector */}
        {selectedNode && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={selectedNode.text}
              disabled={isSubmitted}
              onChange={(e) => updateSelectedText(e.target.value)}
              className="w-44 rounded border border-slate-200 px-2 py-1 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              placeholder="Element label..."
            />
            <button
              type="button"
              onClick={deleteSelected}
              disabled={isSubmitted}
              className="rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
              title="Remove selected element"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Interactive Konva Stage */}
      <div className="relative flex-1 overflow-auto">
        <Stage width={760} height={520}>
          <Layer>
            {nodes.map((node) => {
              const isSelected = node.id === selectedId;
              return (
                <Group
                  key={node.id}
                  x={node.x}
                  y={node.y}
                  draggable={!isSubmitted}
                  onClick={() => setSelectedId(node.id)}
                  onDragEnd={(e) => {
                    const updated = nodes.map((item) =>
                      item.id === node.id
                        ? { ...item, x: Math.round(e.target.x()), y: Math.round(e.target.y()) }
                        : item
                    );
                    syncNodes(updated);
                  }}
                >
                  <Rect
                    width={node.width}
                    height={node.height}
                    fill={node.fill}
                    stroke={isSelected ? '#4F46E5' : '#CBD5E1'}
                    strokeWidth={isSelected ? 2 : 1}
                    cornerRadius={node.kind === 'button' ? 8 : 6}
                    shadowBlur={node.kind === 'frame' ? 6 : 0}
                    shadowColor="rgba(15, 23, 42, 0.06)"
                  />
                  <Text
                    text={node.text}
                    x={12}
                    y={node.kind === 'frame' ? 12 : node.height / 2 - 6}
                    width={node.width - 24}
                    align={node.kind === 'button' ? 'center' : 'left'}
                    fontSize={12}
                    fontStyle={node.kind === 'button' ? 'bold' : 'normal'}
                    fill={node.textColor}
                  />
                </Group>
              );
            })}
          </Layer>
        </Stage>
      </div>
    </div>
  );
}