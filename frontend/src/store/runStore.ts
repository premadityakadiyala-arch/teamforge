// Run store using Zustand
import { create } from 'zustand';
import type { Run, AgentMessage, ToolLog, AuditLog, SSEEvent, WorkspaceTree, WorkspaceFile, ReviewIssue } from '@shared/types';
import { api } from '../services/api';

interface RunState {
  currentRun: Run | null;
  runs: Run[];
  loading: boolean;
  error: string | null;
  sseConnected: boolean;
  traceEvents: SSEEvent[];
  selectedFile: WorkspaceFile | null;
  fileTree: WorkspaceTree | null;
  reviewIssues: ReviewIssue[];

  // Actions
  fetchRuns: () => Promise<void>;
  createRun: (idea: string) => Promise<Run>;
  getRun: (id: string) => Promise<Run>;
  approvePlan: (runId: string, plan: any) => Promise<Run>;
  stopRun: (runId: string) => Promise<Run>;
  connectSSE: (runId: string) => EventSource;
  setSSEConnected: (connected: boolean) => void;
  addTraceEvent: (event: SSEEvent) => void;
  clearTrace: () => void;
  setSelectedFile: (file: WorkspaceFile | null) => void;
  setFileTree: (tree: WorkspaceTree) => void;
  setReviewIssues: (issues: ReviewIssue[]) => void;
  clearError: () => void;
  reset: () => void;
}

export const useRunStore = create<RunState>((set, get) => ({
  currentRun: null,
  runs: [],
  loading: false,
  error: null,
  sseConnected: false,
  traceEvents: [],
  selectedFile: null,
  fileTree: null,
  reviewIssues: [],

  fetchRuns: async () => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.get('/runs');
      set({ runs: data.runs, loading: false });
    } catch (err: any) {
      set({ error: err.response?.data?.error || 'Failed to fetch runs', loading: false });
    }
  },

  createRun: async (idea: string) => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.post('/runs', { idea });
      const run = data.run;
      set((state) => ({ currentRun: run, runs: [run, ...state.runs], loading: false }));
      return run;
    } catch (err: any) {
      set({ error: err.response?.data?.error || 'Failed to create run', loading: false });
      throw err;
    }
  },

  getRun: async (id: string) => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.get(`/runs/${id}`);
      set({ currentRun: data.run, loading: false });
      return data.run;
    } catch (err: any) {
      set({ error: err.response?.data?.error || 'Failed to fetch run', loading: false });
      throw err;
    }
  },

  approvePlan: async (runId: string, plan: any) => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.put(`/runs/${runId}/approve`, { plan });
      set((state) => ({
        currentRun: data.run,
        runs: state.runs.map((r) => (r.id === runId ? data.run : r)),
        loading: false,
      }));
      return data.run;
    } catch (err: any) {
      set({ error: err.response?.data?.error || 'Failed to approve plan', loading: false });
      throw err;
    }
  },

  stopRun: async (runId: string) => {
    set({ loading: true, error: null });
    try {
      const { data } = await api.post(`/runs/${runId}/stop`);
      set((state) => ({
        currentRun: data.run,
        runs: state.runs.map((r) => (r.id === runId ? data.run : r)),
        loading: false,
      }));
      return data.run;
    } catch (err: any) {
      set({ error: err.response?.data?.error || 'Failed to stop run', loading: false });
      throw err;
    }
  },

  connectSSE: (runId: string) => {
    const eventSource = new EventSource(`/api/runs/${runId}/stream`);

    eventSource.onopen = () => {
      set({ sseConnected: true });
    };

    eventSource.onmessage = (event) => {
      try {
        const sseEvent = JSON.parse(event.data) as SSEEvent;
        get().addTraceEvent(sseEvent);
      } catch {
        // Ignore parse errors (heartbeats, etc.)
      }
    };

    eventSource.onerror = () => {
      set({ sseConnected: false });
      eventSource.close();
    };

    return eventSource;
  },

  setSSEConnected: (connected: boolean) => set({ sseConnected: connected }),

  addTraceEvent: (event: SSEEvent) => set((state) => ({
    traceEvents: [...state.traceEvents, event],
  })),

  clearTrace: () => set({ traceEvents: [] }),

  setSelectedFile: (file: WorkspaceFile | null) => set({ selectedFile: file }),

  setFileTree: (tree: WorkspaceTree) => set({ fileTree: tree }),

  setReviewIssues: (issues: ReviewIssue[]) => set({ reviewIssues: issues }),

  clearError: () => set({ error: null }),

  reset: () => set({
    currentRun: null,
    loading: false,
    error: null,
    sseConnected: false,
    traceEvents: [],
    selectedFile: null,
    fileTree: null,
    reviewIssues: [],
  }),
}));