import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useRunStore } from '../store/runStore';
import type { SSEEvent, SSEEventType, AgentRole, AgentStatus } from '@shared/types';

const AGENT_COLORS: Record<AgentRole, string> = {
  ORCHESTRATOR: 'bg-red-500',
  PRODUCT_MANAGER: 'bg-purple-500',
  ARCHITECT: 'bg-cyan-500',
  DEVELOPER: 'bg-emerald-500',
  REVIEWER: 'bg-amber-500',
};

const AGENT_LABELS: Record<AgentRole, string> = {
  ORCHESTRATOR: 'Orchestrator',
  PRODUCT_MANAGER: 'Product Manager',
  ARCHITECT: 'Architect',
  DEVELOPER: 'Developer',
  REVIEWER: 'Reviewer',
};

const STATUS_COLORS: Record<AgentStatus, string> = {
  PENDING: 'bg-gray-400',
  RUNNING: 'bg-blue-500',
  DONE: 'bg-green-500',
  FAILED: 'bg-red-500',
};

export default function LiveTrace() {
  const { runId } = useParams<{ runId: string }>();
  const navigate = useNavigate();
  const {
    currentRun,
    getRun,
    connectSSE,
    traceEvents,
    sseConnected,
    clearTrace,
    loading,
    error,
    clearError,
  } = useRunStore();

  const [agentStatuses, setAgentStatuses] = useState<Record<AgentRole, AgentStatus>>({
    ORCHESTRATOR: 'PENDING',
    PRODUCT_MANAGER: 'PENDING',
    ARCHITECT: 'PENDING',
    DEVELOPER: 'PENDING',
    REVIEWER: 'PENDING',
  });

  const [currentTurn, setCurrentTurn] = useState(0);
  const [reviewRounds, setReviewRounds] = useState(0);
  const eventSourceRef = useRef<EventSource | null>(null);
  const traceEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (runId) {
      clearError();
      clearTrace();
      getRun(runId).then((run) => {
        setCurrentTurn(run.currentTurn);
        setReviewRounds(run.reviewRounds);
        // Initialize agent statuses based on run status
        if (run.status === 'COMPLETED' || run.status === 'FAILED' || run.status === 'STOPPED') {
          Object.keys(agentStatuses).forEach((key) => {
            setAgentStatuses((prev) => ({ ...prev, [key]: 'DONE' as AgentStatus }));
          });
        }
      });
    }
  }, [runId, getRun, clearError, clearTrace]);

  useEffect(() => {
    if (runId && (currentRun?.status === 'PLANNING' || currentRun?.status === 'ARCHITECTING' ||
        currentRun?.status === 'DEVELOPING' || currentRun?.status === 'REVIEWING' ||
        currentRun?.status === 'FIXING')) {
      eventSourceRef.current = connectSSE(runId);
    }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [runId, currentRun?.status, connectSSE]);

  // Process trace events to update agent statuses
  useEffect(() => {
    traceEvents.forEach((event) => {
      switch (event.type) {
        case 'AGENT_STARTED': {
          const agent = (event.data as any).agent as AgentRole;
          if (agent) setAgentStatuses((prev) => ({ ...prev, [agent]: 'RUNNING' }));
          break;
        }
        case 'AGENT_COMPLETED': {
          const agent = (event.data as any).agent as AgentRole;
          if (agent) setAgentStatuses((prev) => ({ ...prev, [agent]: 'DONE' }));
          break;
        }
        case 'AGENT_FAILED': {
          const agent = (event.data as any).agent as AgentRole;
          if (agent) setAgentStatuses((prev) => ({ ...prev, [agent]: 'FAILED' }));
          break;
        }
        case 'RUN_COMPLETED':
          Object.keys(agentStatuses).forEach((key) => {
            setAgentStatuses((prev) => ({ ...prev, [key]: 'DONE' }));
          });
          break;
        case 'RUN_FAILED':
        case 'RUN_STOPPED':
          break;
      }
    });
  }, [traceEvents]);

  // Auto-scroll to bottom of trace
  useEffect(() => {
    traceEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [traceEvents]);

  const handleStop = async () => {
    if (!runId) return;
    if (window.confirm('Are you sure you want to stop this run? This cannot be undone.')) {
      const { stopRun } = useRunStore.getState();
      await stopRun(runId);
      navigate(`/output/${runId}`);
    }
  };

  const getRunStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      PENDING: 'Pending',
      PLANNING: 'Planning',
      ARCHITECTING: 'Architecting',
      DEVELOPING: 'Developing',
      REVIEWING: 'Reviewing',
      FIXING: 'Fixing',
      COMPLETED: 'Completed',
      FAILED: 'Failed',
      STOPPED: 'Stopped',
    };
    return labels[status] || status;
  };

  const getRunStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      PENDING: 'bg-gray-100 text-gray-700',
      PLANNING: 'bg-blue-100 text-blue-700',
      ARCHITECTING: 'bg-cyan-100 text-cyan-700',
      DEVELOPING: 'bg-emerald-100 text-emerald-700',
      REVIEWING: 'bg-amber-100 text-amber-700',
      FIXING: 'bg-orange-100 text-orange-700',
      COMPLETED: 'bg-green-100 text-green-700',
      FAILED: 'bg-red-100 text-red-700',
      STOPPED: 'bg-gray-100 text-gray-700',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  if (!runId) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Live Agent Trace</h1>
          <p className="text-gray-600 mt-1">Run ID: <code className="font-mono text-sm">{runId.slice(0, 12)}...</code></p>
        </div>
        <div className="flex items-center space-x-4">
          <div className={`flex items-center space-x-2 px-3 py-1 rounded-full ${getRunStatusColor(currentRun?.status || 'PENDING')}`}>
            <span className="w-2 h-2 rounded-full bg-current animate-pulse"></span>
            <span className="text-sm font-medium">{getRunStatusLabel(currentRun?.status || 'PENDING')}</span>
          </div>
          {(currentRun?.status === 'PLANNING' || currentRun?.status === 'ARCHITECTING' ||
            currentRun?.status === 'DEVELOPING' || currentRun?.status === 'REVIEWING' ||
            currentRun?.status === 'FIXING') && (
            <button onClick={handleStop} className="px-4 py-2 text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-md hover:bg-red-100">
              Stop Run
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-sm" role="alert">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Agent Status Panel */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 sticky top-24 h-fit">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Agent Status</h3>
            <div className="space-y-3">
              {(Object.keys(AGENT_LABELS) as AgentRole[]).map((agent) => (
                <div key={agent} className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className={`agent-status-dot ${{
                      PENDING: 'agent-status-pending',
                      RUNNING: 'agent-status-running',
                      DONE: 'agent-status-done',
                      FAILED: 'agent-status-failed',
                    }[agentStatuses[agent]]}`} />
                    <span className="text-sm font-medium text-gray-700">{AGENT_LABELS[agent]}</span>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    agentStatuses[agent] === 'PENDING' ? 'bg-gray-100 text-gray-600' :
                    agentStatuses[agent] === 'RUNNING' ? 'bg-blue-100 text-blue-700' :
                    agentStatuses[agent] === 'DONE' ? 'bg-green-100 text-green-700' :
                    'bg-red-100 text-red-700'
                  }`}>
                    {agentStatuses[agent]}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-gray-200 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Current Turn</span>
                <span className="font-medium">{currentTurn} / 15</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Review Rounds</span>
                <span className="font-medium">{reviewRounds} / 3</span>
              </div>
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-primary-500 transition-all duration-300"
                  style={{ width: `${Math.min((currentTurn / 15) * 100, 100)}%` }}
                />
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-200">
              <div className="flex items-center space-x-2">
                <span className={`w-3 h-3 rounded-full ${sseConnected ? 'bg-green-500' : 'bg-red-500'}`} />
                <span className="text-sm text-gray-600">
                  {sseConnected ? 'Live Connected' : 'Disconnected'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Trace Timeline */}
        <div className="lg:col-span-3">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <h3 className="text-lg font-semibold text-gray-900">Event Timeline</h3>
              <p className="text-sm text-gray-500 mt-1">{traceEvents.length} events</p>
            </div>

            <div className="max-h-[600px] overflow-y-auto p-4 space-y-4">
              {traceEvents.length === 0 && (
                <div className="text-center py-12 text-gray-500">
                  <svg className="mx-auto h-12 w-12 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  <p className="mt-2">Waiting for agent events...</p>
                </div>
              )}

              {traceEvents.map((event, index) => (
                <TraceEventItem key={`${event.timestamp}-${index}`} event={event} />
              ))}

              <div ref={traceEndRef} />
            </div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="mt-6 flex justify-between">
        <button
          onClick={() => navigate('/')}
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          ← New Project
        </button>
        {currentRun?.status === 'COMPLETED' && (
          <button
            onClick={() => navigate(`/output/${runId}`)}
            className="px-6 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700"
          >
            View Output →
          </button>
        )}
      </div>
    </div>
  );
}

function TraceEventItem({ event }: { event: SSEEvent }) {
  const timestamp = new Date(event.timestamp).toLocaleTimeString();

  const getEventIcon = (type: SSEEventType) => {
    switch (type) {
      case 'AGENT_STARTED': return '▶️';
      case 'AGENT_COMPLETED': return '✅';
      case 'AGENT_FAILED': return '❌';
      case 'TOOL_CALLED': return '🔧';
      case 'TOOL_COMPLETED': return '✅';
      case 'TOOL_FAILED': return '❌';
      case 'PLAN_CREATED': return '📋';
      case 'PLAN_APPROVED': return '✅';
      case 'REVIEW_STARTED': return '🔍';
      case 'REVIEW_COMPLETED': return '✅';
      case 'REVIEW_ISSUES_FOUND': return '⚠️';
      case 'FIX_STARTED': return '🔨';
      case 'FIX_COMPLETED': return '✅';
      case 'ZIP_CREATED': return '📦';
      case 'RUN_STARTED': return '🚀';
      case 'RUN_COMPLETED': return '🎉';
      case 'RUN_FAILED': return '💥';
      case 'RUN_STOPPED': return '⏹️';
      case 'ERROR': return '💥';
      default: return '📝';
    }
  };

  const getEventColor = (type: SSEEventType) => {
    if (type.includes('FAILED') || type === 'ERROR' || type === 'RUN_FAILED') return 'border-red-300 bg-red-50';
    if (type.includes('COMPLETED') || type === 'RUN_COMPLETED') return 'border-green-300 bg-green-50';
    if (type.includes('STARTED')) return 'border-blue-300 bg-blue-50';
    if (type === 'TOOL_CALLED') return 'border-cyan-300 bg-cyan-50';
    if (type === 'REVIEW_ISSUES_FOUND') return 'border-amber-300 bg-amber-50';
    return 'border-gray-200 bg-gray-50';
  };

  return (
    <div className={`border-l-4 ${getEventColor(event.type)} rounded-r-lg p-4 animate-fade-in`}>
      <div className="flex items-start space-x-3">
        <span className="text-xl">{getEventIcon(event.type)}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center space-x-3">
            <span className="font-medium text-gray-900">{event.type.replace(/_/g, ' ')}</span>
            <span className="text-xs text-gray-500 font-mono">{timestamp}</span>
          </div>
          <div className="mt-2 text-sm text-gray-600 font-mono bg-gray-100 p-2 rounded overflow-x-auto">
            <pre>{JSON.stringify(event.data, null, 2)}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}