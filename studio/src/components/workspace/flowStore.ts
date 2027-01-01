import { create } from 'zustand';
import { temporal } from 'zundo';
import type { Node, Edge } from '@xyflow/react';

export type FlowNodeKind = 'start' | 'agent' | 'evaluate' | 'display' | 'mcp';

export interface FlowNodeData extends Record<string, unknown> {
  kind: FlowNodeKind;
  title: string;
  subtitle?: string;
  endpoint?: string;
  code?: string;
  output?: string;
  status?: 'idle' | 'ok' | 'error';
}

export type LiateFlowNode = Node<FlowNodeData, 'liateCard'>;

export const INITIAL_FLOW_NODES: LiateFlowNode[] = [
  {
    id: 'start-1',
    type: 'liateCard',
    position: { x: 40, y: 120 },
    data: {
      kind: 'start',
      title: 'Start',
      subtitle: 'Manual trigger',
    },
  },
  {
    id: 'agent-1',
    type: 'liateCard',
    position: { x: 270, y: 100 },
    data: {
      kind: 'agent',
      title: 'Run LAPI Agent',
      subtitle: 'POST /run',
      endpoint: 'http://127.0.0.1:7071/run',
      status: 'idle',
    },
  },
  {
    id: 'eval-1',
    type: 'liateCard',
    position: { x: 560, y: 80 },
    data: {
      kind: 'evaluate',
      title: 'Evaluate',
      subtitle: 'Assert response',
      code: 'expect(res.status).toBe(200);\nexpect(res.text).toBeTruthy();',
      status: 'idle',
    },
  },
  {
    id: 'display-1',
    type: 'liateCard',
    position: { x: 850, y: 110 },
    data: {
      kind: 'display',
      title: 'Display',
      subtitle: 'Text (Auto)',
      output: 'Run flow to inspect live output',
      status: 'idle',
    },
  },
];

export const INITIAL_FLOW_EDGES: Edge[] = [
  {
    id: 'e-start-agent',
    source: 'start-1',
    sourceHandle: 'out-flow',
    target: 'agent-1',
    targetHandle: 'in-flow',
    type: 'smoothstep',
    style: { stroke: '#6b7280', strokeWidth: 1.5 },
  },
  {
    id: 'e-agent-eval',
    source: 'agent-1',
    sourceHandle: 'out-success',
    target: 'eval-1',
    targetHandle: 'in-data',
    type: 'smoothstep',
    style: { stroke: '#d4d4d4', strokeWidth: 1.5 },
  },
  {
    id: 'e-eval-display',
    source: 'eval-1',
    sourceHandle: 'out-result',
    target: 'display-1',
    targetHandle: 'in-data',
    type: 'smoothstep',
    style: { stroke: '#10b981', strokeWidth: 1.5 },
  },
];

interface FlowStoreState {
  nodes: LiateFlowNode[];
  edges: Edge[];
  setNodes: (updater: LiateFlowNode[] | ((prev: LiateFlowNode[]) => LiateFlowNode[])) => void;
  setEdges: (updater: Edge[] | ((prev: Edge[]) => Edge[])) => void;
  addBlock: (kind: FlowNodeKind) => void;
  updateNodeData: (id: string, patch: Partial<FlowNodeData>) => void;
}

export const useFlowStore = create<FlowStoreState>()(
  temporal(
    (set) => ({
      nodes: INITIAL_FLOW_NODES,
      edges: INITIAL_FLOW_EDGES,
      setNodes: (updater) =>
        set((state) => ({
          nodes: typeof updater === 'function' ? updater(state.nodes) : updater,
        })),
      setEdges: (updater) =>
        set((state) => ({
          edges: typeof updater === 'function' ? updater(state.edges) : updater,
        })),
      addBlock: (kind) =>
        set((state) => {
          const count = state.nodes.length;
          const defaults: Record<FlowNodeKind, FlowNodeData> = {
            start: { kind: 'start', title: 'Start', subtitle: 'Manual trigger' },
            agent: {
              kind: 'agent',
              title: 'Run LAPI Agent',
              subtitle: 'POST /run',
              endpoint: 'http://127.0.0.1:7071/run',
              status: 'idle',
            },
            mcp: {
              kind: 'mcp',
              title: 'MCP Tool Call',
              subtitle: '.liate/mcp.json',
              status: 'idle',
            },
            evaluate: {
              kind: 'evaluate',
              title: 'Evaluate',
              subtitle: 'TypeScript check',
              code: 'return res.text;',
              status: 'idle',
            },
            display: {
              kind: 'display',
              title: 'Display',
              subtitle: 'Text (Auto)',
              output: 'Waiting for input...',
              status: 'idle',
            },
          };
          const newNode: LiateFlowNode = {
            id: `${kind}-${Date.now()}`,
            type: 'liateCard',
            position: { x: 140 + (count % 4) * 210, y: 260 + Math.floor(count / 4) * 80 },
            data: defaults[kind],
          };
          return { nodes: [...state.nodes, newNode] };
        }),
      updateNodeData: (id, patch) =>
        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id ? { ...n, data: { ...n.data, ...patch } } : n
          ),
        })),
    }),
    {
      limit: 40,
      partialize: (state) => ({ nodes: state.nodes, edges: state.edges }),
    }
  )
);
