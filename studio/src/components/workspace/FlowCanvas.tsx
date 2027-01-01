import React, { useCallback, useEffect, useState } from 'react';
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  Handle,
  Position,
  addEdge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  ReactFlowProvider,
  type Connection,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import ELK from 'elkjs/lib/elk.bundled.js';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
} from '@floating-ui/react';
import { toast } from 'sonner';
import { HugeiconsIcon } from '@hugeicons/react';
import PlayIcon from '@hugeicons/core-free-icons/PlayIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import ArrowLeft01Icon from '@hugeicons/core-free-icons/ArrowLeft01Icon';
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon';
import LayoutGridIcon from '@hugeicons/core-free-icons/LayoutGridIcon';
import SourceCodeSquareIcon from '@hugeicons/core-free-icons/SourceCodeSquareIcon';
import McpServerIcon from '@hugeicons/core-free-icons/McpServerIcon';
import ServerStack01Icon from '@hugeicons/core-free-icons/ServerStack01Icon';
import CheckmarkCircle01Icon from '@hugeicons/core-free-icons/CheckmarkCircle01Icon';
import {
  INITIAL_FLOW_EDGES,
  INITIAL_FLOW_NODES,
  useFlowStore,
  type FlowNodeData,
  type FlowNodeKind,
  type LiateFlowNode,
} from './flowStore';

const elk = new ELK();

const HANDLE_BASE =
  '!w-2.5 !h-2.5 !rounded-full !border-2 !border-[#1c1c1c] transition-transform hover:!scale-125';

const LiateCardNode: React.FC<NodeProps<LiateFlowNode>> = ({ data, selected }) => {
  const kind = data.kind;
  const accentBar = kind === 'start' ? 'bg-[#EDEDED]' : 'bg-[#525252]';

  return (
    <div
      className={`min-w-[205px] max-w-[250px] rounded-lg bg-[#242424] text-[#EDEDED] overflow-visible transition ${
 selected ? '' : ' '
 }`}
    >
      {/* Card Header */}
      <div className="px-2.5 py-2 border-b border-[#303030] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-1 h-4 rounded-full shrink-0 ${accentBar}`} />
          {kind === 'agent' && (
            <HugeiconsIcon icon={ServerStack01Icon} size={13} className="text-[#999999] shrink-0" />
          )}
          {kind === 'mcp' && (
            <HugeiconsIcon icon={McpServerIcon} size={13} className="text-[#999999] shrink-0" />
          )}
          {kind === 'evaluate' && (
            <HugeiconsIcon icon={SourceCodeSquareIcon} size={13} className="text-[#999999] shrink-0" />
          )}
          {kind === 'display' && (
            <HugeiconsIcon icon={CheckmarkCircle01Icon} size={13} className="text-[#999999] shrink-0" />
          )}
          <span className="text-[11.5px] font-semibold truncate">{data.title}</span>
        </div>
        {data.status === 'ok' && (
          <span className="px-1.5 py-px rounded bg-[#162d24] text-[#10b981] font-mono text-[8.5px] font-semibold shrink-0">
            200 OK
          </span>
        )}
        {data.status === 'error' && (
          <span className="px-1.5 py-px rounded bg-[#2f1b1e] text-[#ef4444] font-mono text-[8.5px] font-semibold shrink-0">
            ERR
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="px-2.5 py-2 space-y-1.5 text-[10.5px]">
        {data.subtitle && <div className="text-[#999999] font-mono truncate">{data.subtitle}</div>}

        {kind === 'agent' && data.endpoint && (
          <div className="px-2 py-1 rounded bg-[#1c1c1c] font-mono text-[10px] text-[#d4d4d4] truncate">
            {data.endpoint}
          </div>
        )}

        {kind === 'evaluate' && data.code && (
          <pre className="px-2 py-1.5 rounded bg-[#1c1c1c] font-mono text-[9.5px] text-[#c7d2fe] whitespace-pre-wrap leading-relaxed">
            {data.code}
          </pre>
        )}

        {kind === 'display' && (
          <div className="px-2 py-1.5 rounded bg-[#1c1c1c] text-[10.5px] text-[#d4d4d4] max-h-20 overflow-y-auto whitespace-pre-wrap">
            {data.output || 'Waiting for output...'}
          </div>
        )}

        {/* Typed Port Legend */}
        <div className="pt-1 flex items-center justify-between text-[9.5px] font-mono text-[#8a8a8a]">
          <span>
            {kind === 'start'
              ? ''
              : kind === 'agent' || kind === 'mcp'
              ? 'flow'
              : 'data'}
          </span>
          <div className="flex flex-col items-end gap-0.5">
            {kind === 'start' && <span>next</span>}
            {(kind === 'agent' || kind === 'mcp') && (
              <>
                <span className="text-[#d4d4d4]">Success</span>
                <span className="text-[#ef4444]">Fail</span>
              </>
            )}
            {kind === 'evaluate' && (
              <>
                <span className="text-[#10b981]">Result</span>
                <span className="text-[#ef4444]">Fail</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Left Typed Input Handles (Hook-Lock Connectors) */}
      {(kind === 'agent' || kind === 'mcp') && (
        <Handle
          id="in-flow"
          type="target"
          position={Position.Left}
          className={`${HANDLE_BASE} !bg-[#6b7280]`}
        />
      )}
      {(kind === 'evaluate' || kind === 'display') && (
        <Handle
          id="in-data"
          type="target"
          position={Position.Left}
          className={`${HANDLE_BASE} !bg-[#a3a3a3]`}
        />
      )}

      {/* Right Typed Output Handles */}
      {kind === 'start' && (
        <Handle
          id="out-flow"
          type="source"
          position={Position.Right}
          className={`${HANDLE_BASE} !bg-[#EDEDED]`}
        />
      )}
      {(kind === 'agent' || kind === 'mcp') && (
        <>
          <Handle
            id="out-success"
            type="source"
            position={Position.Right}
            style={{ top: '68%' }}
            className={`${HANDLE_BASE} !bg-[#d4d4d4]`}
          />
          <Handle
            id="out-fail"
            type="source"
            position={Position.Right}
            style={{ top: '84%' }}
            className={`${HANDLE_BASE} !bg-[#ef4444]`}
          />
        </>
      )}
      {kind === 'evaluate' && (
        <>
          <Handle
            id="out-result"
            type="source"
            position={Position.Right}
            style={{ top: '72%' }}
            className={`${HANDLE_BASE} !bg-[#10b981]`}
          />
          <Handle
            id="out-fail"
            type="source"
            position={Position.Right}
            style={{ top: '86%' }}
            className={`${HANDLE_BASE} !bg-[#ef4444]`}
          />
        </>
      )}
    </div>
  );
};

const nodeTypes = { liateCard: LiateCardNode };

const BLOCK_MENU: Array<{ kind: FlowNodeKind; label: string; desc: string }> = [
  { kind: 'start', label: 'Start', desc: 'Manual or webhook trigger' },
  { kind: 'agent', label: 'Run LAPI Agent', desc: 'Call liate.cpp /run' },
  { kind: 'mcp', label: 'MCP Tool Call', desc: 'Invoke configured MCP tool' },
  { kind: 'evaluate', label: 'Evaluate', desc: 'Assert status or transform JSON' },
  { kind: 'display', label: 'Display', desc: 'Preview final flow output' },
];

const FlowCanvasInner: React.FC = () => {
  const { fitView } = useReactFlow();
  const storeNodes = useFlowStore((s) => s.nodes);
  const storeEdges = useFlowStore((s) => s.edges);
  const setStoreNodes = useFlowStore((s) => s.setNodes);
  const setStoreEdges = useFlowStore((s) => s.setEdges);

  const [nodes, setNodes, onNodesChange] = useNodesState<LiateFlowNode>(INITIAL_FLOW_NODES);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(INITIAL_FLOW_EDGES);
  const [running, setRunning] = useState(false);
  const [blockMenuOpen, setBlockMenuOpen] = useState(false);

  // Sync undo/redo snapshots from zundo store into React Flow
  useEffect(() => {
    setNodes(storeNodes);
  }, [storeNodes, setNodes]);

  useEffect(() => {
    setEdges(storeEdges);
  }, [storeEdges, setEdges]);

  const { refs, floatingStyles, context } = useFloating({
    open: blockMenuOpen,
    onOpenChange: setBlockMenuOpen,
    placement: 'top-end',
    whileElementsMounted: autoUpdate,
    middleware: [offset(8), flip(), shift({ padding: 8 })],
  });
  const dismiss = useDismiss(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  // Strict hook-lock connector validation: flow→flow, data→data
  const isValidConnection = useCallback((conn: Edge | Connection) => {
    const src = conn.sourceHandle || '';
    const tgt = conn.targetHandle || '';
    if (src === 'out-flow') return tgt === 'in-flow';
    if (src === 'out-success' || src === 'out-result' || src === 'out-fail') {
      return tgt === 'in-data';
    }
    return conn.source !== conn.target;
  }, []);

  const onConnect = useCallback(
    (conn: Connection) => {
      const color =
        conn.sourceHandle === 'out-fail'
          ? '#ef4444'
          : conn.sourceHandle === 'out-result'
          ? '#10b981'
          : conn.sourceHandle === 'out-success'
          ? '#d4d4d4'
          : '#6b7280';
      const nextEdge: Edge = {
        ...conn,
        id: `e-${Date.now()}`,
        type: 'smoothstep',
        style: { stroke: color, strokeWidth: 1.5 },
      };
      setEdges((eds) => {
        const merged = addEdge(nextEdge, eds);
        setStoreEdges(merged);
        return merged;
      });
    },
    [setEdges, setStoreEdges]
  );

  const handleAutoLayout = async () => {
    const graph = {
      id: 'root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'RIGHT',
        'elk.spacing.nodeNode': '48',
        'elk.layered.spacing.nodeNodeBetweenLayers': '88',
      },
      children: nodes.map((n) => ({
        id: n.id,
        width: 225,
        height: n.data.kind === 'evaluate' ? 175 : 135,
      })),
      edges: edges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
    };

    try {
      const laidOut = await elk.layout(graph);
      const posMap = new Map(
        (laidOut.children || []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }])
      );
      const next = nodes.map((n) => ({ ...n, position: posMap.get(n.id) || n.position }));
      setNodes(next);
      setStoreNodes(next);
      setTimeout(() => void fitView({ padding: 0.2 }), 40);
      toast.success('Auto-layout applied');
    } catch {
      toast.error('Auto-layout failed');
    }
  };

  const handleAddBlock = (kind: FlowNodeKind) => {
    useFlowStore.getState().addBlock(kind);
    setBlockMenuOpen(false);
    toast.success(`Added ${kind} block`);
  };

  const handleUndo = () => {
    useFlowStore.temporal.getState().undo();
  };

  const handleRedo = () => {
    useFlowStore.temporal.getState().redo();
  };

  const handleRunFlow = async () => {
    const agentNode = nodes.find((n) => n.data.kind === 'agent');
    if (!agentNode?.data.endpoint) {
      toast.error('Add a Run LAPI Agent block first');
      return;
    }
    setRunning(true);
    try {
      const res = await fetch(agentNode.data.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Quick health check from Liate Flow.' }),
      });
      const text = await res.text();
      let summary = text;
      try {
        const json = JSON.parse(text) as { text?: string; output?: string };
        summary = json.text || json.output || text;
      } catch {
        // plain text response
      }
      const nextNodes = nodes.map((n): LiateFlowNode => {
        const patch: Partial<FlowNodeData> =
          n.data.kind === 'agent'
            ? { status: res.ok ? 'ok' : 'error' }
            : n.data.kind === 'evaluate'
            ? { status: res.ok ? 'ok' : 'error' }
            : n.data.kind === 'display'
            ? { status: res.ok ? 'ok' : 'error', output: summary.slice(0, 260) }
            : {};
        return { ...n, data: { ...n.data, ...patch } };
      });
      setNodes(nextNodes);
      setStoreNodes(nextNodes);
      if (res.ok) toast.success('Flow executed (200 OK)');
      else toast.error(`Flow HTTP ${res.status}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const nextNodes = nodes.map((n): LiateFlowNode =>
        n.data.kind === 'agent' || n.data.kind === 'display'
          ? { ...n, data: { ...n.data, status: 'error', output: msg } }
          : n
      );
      setNodes(nextNodes);
      setStoreNodes(nextNodes);
      toast.error(`Flow failed: ${msg}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex-1 h-full w-full bg-ovl relative overflow-hidden select-none">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={() => setStoreNodes(nodes)}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        defaultEdgeOptions={{ type: 'smoothstep' }}
        fitView
        fitViewOptions={{ padding: 0.25 }}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#2e2e2e" />

        {/* Bottom-left MiniMap matching Postman Flows */}
        <MiniMap
          position="bottom-left"
          bgColor="#222222"
          maskColor="rgba(0,0,0,0.45)"
          nodeColor="#3b3b3b"
          className="!rounded-lg !border !border-[#323232] !overflow-hidden"
        />

        {/* Bottom-center Floating Toolbar */}
        <Panel position="bottom-center" className="!mb-3">
          <div className="h-9 px-1.5 rounded-lg bg-[#262626] flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              title="Undo"
              className="w-7 h-7 rounded flex items-center justify-center text-[#bdbdbd] hover:text-white hover:bg-[#333333] transition cursor-pointer"
            >
              <HugeiconsIcon icon={ArrowLeft01Icon} size={14} />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              title="Redo"
              className="w-7 h-7 rounded flex items-center justify-center text-[#bdbdbd] hover:text-white hover:bg-[#333333] transition cursor-pointer"
            >
              <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
            </button>

            <span className="w-px h-4 bg-[#383838] mx-0.5" />

            <button
              type="button"
              onClick={() => void handleAutoLayout()}
              title="Auto-layout (ELK)"
              className="w-7 h-7 rounded flex items-center justify-center text-[#bdbdbd] hover:text-white hover:bg-[#333333] transition cursor-pointer"
            >
              <HugeiconsIcon icon={LayoutGridIcon} size={14} />
            </button>

            <span className="w-px h-4 bg-[#383838] mx-0.5" />

            <button
              type="button"
              onClick={() => void handleRunFlow()}
              disabled={running}
              className="h-7 px-3.5 rounded bg-[#EDEDED] hover:bg-white text-[#141414] text-[11.5px] font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              <HugeiconsIcon icon={PlayIcon} size={12} />
              <span>{running ? 'Running...' : 'Run'}</span>
            </button>

            <span className="w-px h-4 bg-[#383838] mx-0.5" />

            <button
              ref={refs.setReference}
              type="button"
              {...getReferenceProps({
                onClick: () => setBlockMenuOpen((v) => !v),
              })}
              className="h-7 px-2.5 rounded text-[#e5e5e5] hover:bg-[#333333] text-[11.5px] font-medium flex items-center gap-1 transition cursor-pointer"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={13} />
              <span>Block</span>
            </button>
          </div>
        </Panel>
      </ReactFlow>

      {blockMenuOpen && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
            className="w-56 bg-[#2a2a2a] rounded-lg p-1.5 flex flex-col gap-0.5 z-[80] select-none"
          >
            {BLOCK_MENU.map((item) => (
              <button
                key={item.kind}
                type="button"
                onClick={() => handleAddBlock(item.kind)}
                className="w-full px-2.5 py-1.5 rounded text-left hover:bg-[#353535] transition cursor-pointer"
              >
                <div className="text-[11.5px] font-medium text-[#EDEDED]">{item.label}</div>
                <div className="text-[10px] text-[#999999]">{item.desc}</div>
              </button>
            ))}
          </div>
        </FloatingPortal>
      )}
    </div>
  );
};

export const FlowCanvas: React.FC = () => (
  <ReactFlowProvider>
    <FlowCanvasInner />
  </ReactFlowProvider>
);
