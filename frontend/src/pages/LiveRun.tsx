import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Code,
  Folder,
  Play,
  StopCircle,
  ArrowRight,
  Clock,
  Zap,
  Database,
  Layers,
  AlertCircle,
} from 'lucide-react';
import { useRunStore } from '../store/runStore';
import type { SSEEvent, AgentRole } from '@shared/types';
import { AgentStatus, RunStatus, SSEEventType } from '@shared/types';

const AGENT_LABELS: Record<AgentRole, string> = {
  ORCHESTRATOR: 'Orchestrator',
  PRODUCT_MANAGER: 'Product Manager',
  ARCHITECT: 'Architect',
  DEVELOPER: 'Developer',
  REVIEWER: 'Reviewer',
};

const AGENT_COLORS: Record<AgentRole, string> = {
  ORCHESTRATOR: 'var(--agent-orchestrator)',
  PRODUCT_MANAGER: 'var(--agent-pm)',
  ARCHITECT: 'var(--agent-architect)',
  DEVELOPER: 'var(--agent-developer)',
  REVIEWER: 'var(--agent-reviewer)',
};

const AGENT_GLOWS: Record<AgentRole, string> = {
  ORCHESTRATOR: 'var(--agent-orchestrator-glow)',
  PRODUCT_MANAGER: 'var(--agent-pm-glow)',
  ARCHITECT: 'var(--agent-architect-glow)',
  DEVELOPER: 'var(--agent-developer-glow)',
  REVIEWER: 'var(--agent-reviewer-glow)',
};

const AGENT_BGS: Record<AgentRole, string> = {
  ORCHESTRATOR: 'var(--agent-orchestrator-bg)',
  PRODUCT_MANAGER: 'var(--agent-pm-bg)',
  ARCHITECT: 'var(--agent-architect-bg)',
  DEVELOPER: 'var(--agent-developer-bg)',
  REVIEWER: 'var(--agent-reviewer-bg)',
};

const STATUS_LABELS: Record<AgentStatus, string> = {
  PENDING: 'Pending',
  RUNNING: 'Running',
  DONE: 'Done',
  FAILED: 'Failed',
};

const STATUS_COLORS: Record<AgentStatus, string> = {
  PENDING: 'var(--fg-muted)',
  RUNNING: 'var(--agent-developer)',
  DONE: 'var(--risk-low)',
  FAILED: 'var(--risk-high)',
};

const RUN_STATUS_LABELS: Record<RunStatus, string> = {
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

const RUN_STATUS_COLORS: Record<RunStatus, { bg: string; color: string; border: string }> = {
  PENDING: { bg: 'var(--bg-subtle)', color: 'var(--fg-muted)', border: 'var(--border-strong)' },
  PLANNING: { bg: 'var(--agent-pm-bg)', color: 'var(--agent-pm)', border: 'var(--agent-pm-border)' },
  ARCHITECTING: { bg: 'var(--agent-architect-bg)', color: 'var(--agent-architect)', border: 'var(--agent-architect-border)' },
  DEVELOPING: { bg: 'var(--agent-developer-bg)', color: 'var(--agent-developer)', border: 'var(--agent-developer-border)' },
  REVIEWING: { bg: 'var(--agent-reviewer-bg)', color: 'var(--agent-reviewer)', border: 'var(--agent-reviewer-border)' },
  FIXING: { bg: 'var(--risk-medium-bg)', color: 'var(--risk-medium)', border: 'var(--risk-medium-border)' },
  COMPLETED: { bg: 'var(--risk-low-bg)', color: 'var(--risk-low)', border: 'var(--risk-low-border)' },
  FAILED: { bg: 'var(--risk-high-bg)', color: 'var(--risk-high)', border: 'var(--risk-high-border)' },
  STOPPED: { bg: 'var(--bg-subtle)', color: 'var(--fg-muted)', border: 'var(--border-strong)' },
};

export default function LiveRun() {
  const { runId } = useParams<{ runId: string }>();
  const navigate = useNavigate();
  const {
    currentRun,
    getRun,
    connectSSE,
    traceEvents,
    sseConnected,
    clearTrace,
    clearError,
    error,
    stopRun,
  } = useRunStore();

  const [agentStatuses, setAgentStatuses] = useState<Record<AgentRole, AgentStatus>>({
    ORCHESTRATOR: AgentStatus.PENDING,
    PRODUCT_MANAGER: AgentStatus.PENDING,
    ARCHITECT: AgentStatus.PENDING,
    DEVELOPER: AgentStatus.PENDING,
    REVIEWER: AgentStatus.PENDING,
  });
  const [activeTab, setActiveTab] = useState<'files' | 'review' | 'audit'>('files');
  const [approvalModal, setApprovalModal] = useState<{
    open: boolean;
    action: string;
    risk: 'LOW' | 'MEDIUM' | 'HIGH';
    details: string;
    onApprove: () => void;
    onReject: () => void;
  } | null>(null);
  const [jumpToLatest, setJumpToLatest] = useState(false);
  const traceEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const scrollLockedRef = useRef(false);

  const MAX_TURNS = 15;
  const MAX_REVIEW_ROUNDS = 3;

  // Initialize run data
  useEffect(() => {
    if (runId) {
      clearError();
      clearTrace();
      getRun(runId).then(() => {
        // Reset statuses
        setAgentStatuses({
          ORCHESTRATOR: AgentStatus.PENDING,
          PRODUCT_MANAGER: AgentStatus.PENDING,
          ARCHITECT: AgentStatus.PENDING,
          DEVELOPER: AgentStatus.PENDING,
          REVIEWER: AgentStatus.PENDING,
        });
      });
    }
  }, [runId, getRun, clearError, clearTrace]);

  // Connect SSE when run is active
  useEffect(() => {
    if (!runId) return;

    const activeStatuses: RunStatus[] = [
      RunStatus.PLANNING,
      RunStatus.ARCHITECTING,
      RunStatus.DEVELOPING,
      RunStatus.REVIEWING,
      RunStatus.FIXING,
    ];

    if (currentRun && activeStatuses.includes(currentRun.status as RunStatus)) {
      if (!eventSourceRef.current) {
        eventSourceRef.current = connectSSE(runId);
      }
    }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, currentRun?.status, connectSSE]);

  // Process trace events to update agent statuses and handle approvals
  useEffect(() => {
    traceEvents.forEach((event) => {
      switch (event.type) {
        case 'AGENT_STARTED': {
          const agent = (event.data as any)?.agent as AgentRole;
          if (agent) {
            setAgentStatuses((prev) => ({ ...prev, [agent]: 'RUNNING' }));
            scrollLockedRef.current = false;
          }
          break;
        }
        case 'AGENT_COMPLETED': {
          const agent = (event.data as any)?.agent as AgentRole;
          if (agent) {
            setAgentStatuses((prev) => ({ ...prev, [agent]: 'DONE' }));
          }
          break;
        }
        case 'AGENT_FAILED': {
          const agent = (event.data as any)?.agent as AgentRole;
          if (agent) {
            setAgentStatuses((prev) => ({ ...prev, [agent]: 'FAILED' }));
          }
          break;
        }
        case 'RUN_COMPLETED':
          Object.keys(agentStatuses).forEach((key) => {
            setAgentStatuses((prev) => ({ ...prev, [key]: 'DONE' as AgentStatus }));
          });
          break;
        case 'RUN_FAILED':
        case 'RUN_STOPPED':
          break;
        case 'APPROVAL_NEEDED' as any: {
          const data = event.data as any;
          if (data && !approvalModal) {
            setApprovalModal({
              open: true,
              action: data.action || 'Unknown action',
              risk: data.risk || 'MEDIUM',
              details: data.details || '',
              onApprove: () => {
                // Approve via API
                fetch(`/api/runs/${runId}/approve`, {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ plan: data.plan || {} }),
                }).then(() => setApprovalModal(null));
              },
              onReject: () => {
                setApprovalModal(null);
              },
            });
          }
          break;
        }
      }
    });
  }, [traceEvents, runId, approvalModal]);

  // Auto-scroll trace when new events arrive
  useEffect(() => {
    if (jumpToLatest || scrollLockedRef.current === false) {
      traceEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      setJumpToLatest(false);
    }
  }, [traceEvents.length, jumpToLatest]);

  const handleStop = async () => {
    if (!runId) return;
    if (window.confirm('Stop this run? All progress will be lost.')) {
      await stopRun(runId);
      navigate(`/output/${runId}`);
    }
  };

  const handleScroll = useCallback(() => {
    const element = document.querySelector('.trace-scroll-area');
    if (element) {
      const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 100;
      scrollLockedRef.current = !nearBottom;
    }
  }, []);

  const currentTurn = currentRun?.currentTurn ?? 0;
  const reviewRounds = currentRun?.reviewRounds ?? 0;
  const runStatus = currentRun?.status ?? 'PENDING';

  if (!runId) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <span style={{ color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>Loading run…</span>
      </div>
    );
  }

  return (
    <div className="page">
      {/* Approval Modal */}
      {approvalModal && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4" style={{ background: 'rgba(10, 10, 11, 0.6)' }}>
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="glass-panel w-full max-w-md p-6"
          >
            <div className="flex items-center gap-3 mb-4">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{
                  background: approvalModal.risk === 'HIGH' ? 'var(--risk-high-bg)' : approvalModal.risk === 'MEDIUM' ? 'var(--risk-medium-bg)' : 'var(--risk-low-bg)',
                  color: approvalModal.risk === 'HIGH' ? 'var(--risk-high)' : approvalModal.risk === 'MEDIUM' ? 'var(--risk-medium)' : 'var(--risk-low)',
                }}
              >
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 style={{
                  fontSize: 'var(--text-lg)',
                  fontWeight: 700,
                  color: 'var(--fg)',
                  fontFamily: 'var(--font-ui)',
                  lineHeight: 'var(--leading-tight)',
                }}>
                  Approval Required
                </h3>
                <p style={{
                  fontSize: 'var(--text-sm)',
                  color: 'var(--fg-muted)',
                  fontFamily: 'var(--font-ui)',
                  marginTop: 'var(--space-1)',
                }}>
                  {approvalModal.action}
                </p>
              </div>
            </div>

            <div className="mb-6 rounded-lg p-3" style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
              <div className="flex justify-between items-start mb-2">
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--fg-muted)', fontFamily: 'var(--font-mono)' }}>
                  Risk Level
                </span>
                <span style={{
                  fontSize: 'var(--text-xs)',
                  fontWeight: 600,
                  fontFamily: 'var(--font-mono)',
                  padding: '1px 6px',
                  borderRadius: 'var(--radius-full)',
                  background: approvalModal.risk === 'HIGH' ? 'var(--risk-high-bg)' : approvalModal.risk === 'MEDIUM' ? 'var(--risk-medium-bg)' : 'var(--risk-low-bg)',
                  color: approvalModal.risk === 'HIGH' ? 'var(--risk-high)' : approvalModal.risk === 'MEDIUM' ? 'var(--risk-medium)' : 'var(--risk-low)',
                  border: `1px solid ${approvalModal.risk === 'HIGH' ? 'var(--risk-high-border)' : approvalModal.risk === 'MEDIUM' ? 'var(--risk-medium-border)' : 'var(--risk-low-border)'}`,
                }}>
                  {approvalModal.risk}
                </span>
              </div>
              {approvalModal.details && (
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--fg)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)', lineHeight: 'var(--leading-relaxed)' }}>
                  {approvalModal.details}
                </p>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={approvalModal.onReject}
                className="btn btn-ghost flex-1 py-3"
                style={{ minWidth: '110px' }}
              >
                Reject
              </button>
              <motion.button
                onClick={approvalModal.onApprove}
                className="btn btn-primary flex-1 py-3"
                style={{ minWidth: '110px' }}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
              >
                <span style={{ fontFamily: 'var(--font-ui)' }}>Approve</span>
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Top Bar */}
      <header className="page-header container glass-panel sticky top-0 z-20">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{
              background: 'var(--brand-gradient)',
              boxShadow: 'var(--shadow-glow-brand)',
            }}>
              <Play className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight" style={{
                color: 'var(--fg)',
                fontFamily: 'var(--font-ui)',
              }}>
                {currentRun?.idea?.slice(0, 50) || 'Live Run'}
                {currentRun?.idea && currentRun.idea.length > 50 && '…'}
              </h1>
              <p className="text-xs text-[var(--fg-muted)]" style={{ fontFamily: 'var(--font-ui)' }}>
                Run ID: <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--fg)' }}>{runId.slice(0, 12)}…</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full lg:w-auto justify-end">
            <RunStatusBadge status={runStatus} />

            <div className="flex items-center gap-4 text-xs font-mono" style={{ fontFamily: 'var(--font-mono)' }}>
              <div className="flex items-center gap-1 px-3 py-1.5 rounded-lg" style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
              }}>
                <Clock className="w-3 h-3" style={{ color: 'var(--agent-orchestrator)' }} />
                <span style={{ color: 'var(--fg)' }}>{currentTurn}</span>
                <span style={{ color: 'var(--fg-muted)' }}>/ {MAX_TURNS}</span>
              </div>
              <div className="flex items-center gap-1 px-3 py-1.5 rounded-lg" style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
              }}>
                <Layers className="w-3 h-3" style={{ color: 'var(--agent-reviewer)' }} />
                <span style={{ color: 'var(--fg)' }}>{reviewRounds}</span>
                <span style={{ color: 'var(--fg-muted)' }}>/ {MAX_REVIEW_ROUNDS}</span>
              </div>
              <div className="flex items-center gap-1 px-3 py-1.5 rounded-lg" style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
              }}>
                <Zap className="w-3 h-3" style={{ color: 'var(--agent-architect)' }} />
                <span style={{ color: 'var(--fg)' }}>0</span>
                <span style={{ color: 'var(--fg-muted)' }}>tokens</span>
              </div>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg" style={{
              background: sseConnected ? 'var(--risk-low-bg)' : 'var(--risk-high-bg)',
              border: `1px solid ${sseConnected ? 'var(--risk-low-border)' : 'var(--risk-high-border)'}`,
            }}>
              <span
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ background: sseConnected ? 'var(--risk-low)' : 'var(--risk-high)' }}
              />
              <span style={{
                fontSize: 'var(--text-xs)',
                fontFamily: 'var(--font-ui)',
                color: sseConnected ? 'var(--risk-low)' : 'var(--risk-high)',
                fontWeight: 600,
              }}>
                {sseConnected ? 'Live' : 'Disconnected'}
              </span>
            </div>

            {(runStatus === 'PLANNING' || runStatus === 'ARCHITECTING' ||
              runStatus === 'DEVELOPING' || runStatus === 'REVIEWING' ||
              runStatus === 'FIXING') && (
              <motion.button
                onClick={handleStop}
                className="btn btn-danger px-5 py-2.5"
                style={{ fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)' }}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
              >
                <StopCircle className="w-4 h-4 mr-2" />
                <span style={{ fontFamily: 'var(--font-ui)' }}>Stop Run</span>
              </motion.button>
            )}
          </div>
        </div>
      </header>

      <div className="page-content container" style={{ maxWidth: 'var(--container-xl)' }}>
        {/* Error */}
        {error && (
          <div className="mb-6 rounded-xl p-4" style={{
            background: 'var(--risk-high-bg)',
            border: '1px solid var(--risk-high-border)',
            color: 'var(--risk-high)',
            fontSize: 'var(--text-sm)',
            fontFamily: 'var(--font-ui)',
          }} role="alert">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Agent Roster */}
          <div className="lg:col-span-3 space-y-6">
            <section className="elevated-card p-5 sticky top-24">
              <h2 className="text-sm font-semibold tracking-tight mb-4" style={{
                color: 'var(--fg)',
                fontFamily: 'var(--font-ui)',
              }}>
                Agent Team
              </h2>
              <div className="space-y-3">
                {['ORCHESTRATOR', 'PRODUCT_MANAGER', 'ARCHITECT', 'DEVELOPER', 'REVIEWER'].map((agent) => (
                  <AgentStatusCard
                    key={agent}
                    agent={agent as AgentRole}
                    status={agentStatuses[agent as AgentRole]}
                    label={AGENT_LABELS[agent as AgentRole]}
                  />
                ))}
              </div>
            </section>

            <section className="elevated-card p-5">
              <h2 className="text-sm font-semibold tracking-tight mb-4" style={{
                color: 'var(--fg)',
                fontFamily: 'var(--font-ui)',
              }}>
                Run Progress
              </h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between mb-2">
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>
                    Turns Used
                  </span>
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--fg)', fontFamily: 'var(--font-mono)' }}>
                    {currentTurn} / {MAX_TURNS}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--bg-subtle)]">
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.min((currentTurn / MAX_TURNS) * 100, 100)}%`,
                      background: 'var(--brand-gradient)',
                      transition: 'width 0.3s ease-out',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between mb-2">
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>
                    Review Rounds
                  </span>
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--fg)', fontFamily: 'var(--font-mono)' }}>
                    {reviewRounds} / {MAX_REVIEW_ROUNDS}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--bg-subtle)]">
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.min((reviewRounds / MAX_REVIEW_ROUNDS) * 100, 100)}%`,
                      background: 'var(--agent-reviewer)',
                      transition: 'width 0.3s ease-out',
                    }}
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Center Column: Trace Timeline */}
          <div className="lg:col-span-6 space-y-6">
            <section className="elevated-card flex flex-col h-[calc(100vh-180px)]">
              <div className="p-5 border-b border-[var(--border)] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Code className="w-4 h-4" style={{ color: 'var(--agent-pm)' }} />
                  <h2 className="text-sm font-semibold tracking-tight" style={{
                    color: 'var(--fg)',
                    fontFamily: 'var(--font-ui)',
                  }}>
                    Live Trace
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{
                    background: sseConnected ? 'var(--risk-low)' : 'var(--fg-subtle)',
                    boxShadow: sseConnected ? `0 0 8px var(--risk-low-glow)` : 'none',
                  }} />
                  <span style={{
                    fontSize: 'var(--text-xs)',
                    fontWeight: 500,
                    color: sseConnected ? 'var(--risk-low)' : 'var(--fg-muted)',
                    fontFamily: 'var(--font-ui)',
                  }}>
                    {sseConnected ? 'Connected' : 'Disconnected'}
                  </span>
                </div>
              </div>

              <div
                className="trace-scroll-area flex-1 overflow-y-auto p-4 space-y-3"
                onScroll={handleScroll}
              >
                {traceEvents.length === 0 && (
                  <div className="empty-state py-20 text-center">
                    <div style={{ opacity: 0.4 }}>
                      <Code className="w-12 h-12" />
                    </div>
                    <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
                      Waiting for agent events…
                    </h3>
                    <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
                      Start the run to see live agent activity here.
                    </p>
                  </div>
                )}

                <AnimatePresence>
                  {traceEvents.map((event, index) => (
                    <TraceEventItem
                      key={`${event.timestamp}-${index}`}
                      event={event}
                      index={index}
                      total={traceEvents.length}
                    />
                  ))}
                  <div ref={traceEndRef} />
                </AnimatePresence>

                {jumpToLatest && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex justify-center mb-4"
                  >
                    <button
                      onClick={() => {
                        traceEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                        setJumpToLatest(false);
                      }}
                      className="btn btn-ghost text-xs px-3 py-1.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      Jump to latest →
                    </button>
                  </motion.div>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Tabs */}
          <div className="lg:col-span-3 space-y-6">
            {/* File Tree Tab */}
            <section className="elevated-card flex flex-col h-[calc(100vh-180px)]">
              <div className="p-5 border-b border-[var(--border)] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Folder className="w-4 h-4" style={{ color: 'var(--agent-developer)' }} />
                  <h2 className="text-sm font-semibold tracking-tight" style={{
                    color: 'var(--fg)',
                    fontFamily: 'var(--font-ui)',
                  }}>
                    Files
                  </h2>
                </div>
                <button
                  onClick={() => setActiveTab('files')}
                  className={`p-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === 'files'
                    ? 'bg-[var(--agent-developer-bg)] text-[var(--agent-developer)] border border-[var(--agent-developer-border)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] border border-transparent'}`}
                  style={{ borderWidth: '1px' }}
                >
                  Files
                </button>
                <button
                  onClick={() => setActiveTab('review')}
                  className={`p-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === 'review'
                    ? 'bg-[var(--agent-reviewer-bg)] text-[var(--agent-reviewer)] border border-[var(--agent-reviewer-border)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] border border-transparent'}`}
                  style={{ borderWidth: '1px' }}
                >
                  Review
                </button>
                <button
                  onClick={() => setActiveTab('audit')}
                  className={`p-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === 'audit'
                    ? 'bg-[var(--agent-orchestrator-bg)] text-[var(--agent-orchestrator)] border border-[var(--agent-orchestrator-border)]'
                    : 'text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] border border-transparent'}`}
                  style={{ borderWidth: '1px' }}
                >
                  Audit
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {activeTab === 'files' && <FileTreeView />}
                {activeTab === 'review' && <ReviewLoopView />}
                {activeTab === 'audit' && <AuditLogView logs={currentRun?.auditLogs ?? []} />}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Footer navigation */}
      {runStatus === 'COMPLETED' && (
        <footer className="page-footer container glass-panel">
          <div className="flex justify-center">
            <motion.button
              onClick={() => navigate(`/output/${runId}`)}
              className="btn btn-primary px-6 py-3"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
            >
              <ArrowRight className="w-4 h-4 mr-2" />
              <span style={{ fontFamily: 'var(--font-ui)' }}>View Final Output</span>
            </motion.button>
          </div>
        </footer>
      )}
    </div>
  );
}

function RunStatusBadge({ status }: { status: string }) {
  const style = RUN_STATUS_COLORS[status as RunStatus] ?? RUN_STATUS_COLORS.PENDING;
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg" style={{
      background: style.bg,
      color: style.color,
      border: `1px solid ${style.border}`,
    }}>
      <span
        className="w-2 h-2 rounded-full"
        style={{
          background: style.color === 'var(--risk-high)' ? 'var(--risk-high)' :
                      style.color === 'var(--risk-low)' ? 'var(--risk-low)' : style.color,
          boxShadow: status === 'COMPLETED' || status === 'ARCHITECTING' || status === 'DEVELOPING' || status === 'REVIEWING' || status === 'FIXING'
            ? `0 0 8px ${style.color}`
            : 'none',
          animation: status === 'ARCHITECTING' || status === 'DEVELOPING' || status === 'REVIEWING' || status === 'FIXING' ? 'pulse 2s infinite' : 'none',
        }}
      />
      <span style={{
        fontSize: 'var(--text-xs)',
        fontWeight: 600,
        fontFamily: 'var(--font-ui)',
        letterSpacing: '0.025em',
        textTransform: 'uppercase',
      }}>
        {RUN_STATUS_LABELS[status as RunStatus] || status}
      </span>
    </div>
  );
}

function AgentStatusCard({
  agent,
  status,
  label,
}: {
  agent: AgentRole;
  status: AgentStatus;
  label: string;
}) {
  const color = AGENT_COLORS[agent];
  const glow = AGENT_GLOWS[agent];
  const bg = AGENT_BGS[agent];
  const statusColor = STATUS_COLORS[status];
  const isRunning = status === 'RUNNING';

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3 }}
      className="group flex items-center gap-3 p-3 rounded-xl cursor-default"
      style={{
        background: isRunning ? bg : 'transparent',
        border: `1px solid ${isRunning ? color : 'var(--border)'}`,
        boxShadow: isRunning ? `0 0 16px ${glow}` : 'none',
      }}
    >
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style={{
          background: isRunning ? color : 'var(--bg-subtle)',
          boxShadow: isRunning ? `0 0 12px ${glow}` : 'none',
        }}
      >
        <span className="text-[10px] font-bold" style={{
          color: isRunning ? 'white' : color,
          fontFamily: 'var(--font-ui)',
        }}>
          {agent.charAt(0)}
        </span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium" style={{
            color: 'var(--fg)',
            fontFamily: 'var(--font-ui)',
          }}>
            {label}
          </span>
          <span
            className="text-[10px] font-bold px-2 py-0.5 rounded-full"
            style={{
              background: status === 'DONE' ? 'var(--risk-low-bg)' : status === 'FAILED' ? 'var(--risk-high-bg)' : 'var(--bg-subtle)',
              color: statusColor,
              border: `1px solid ${status === 'DONE' ? 'var(--risk-low-border)' : status === 'FAILED' ? 'var(--risk-high-border)' : 'var(--border-strong)'}`,
            }}
          >
            {STATUS_LABELS[status]}
          </span>
        </div>
        {status === 'RUNNING' && (
          <div className="w-full h-1.5 mt-1.5 rounded-full overflow-hidden bg-[var(--bg-subtle)]">
            <div
              className="h-full"
              style={{
                width: '100%',
                background: color,
                animation: 'pulse 2s ease-in-out infinite',
              }}
            />
          </div>
        )}
      </div>
    </motion.div>
  );
}

function TraceEventItem({
  event,
  index,
  total,
}: {
  event: SSEEvent;
  index: number;
  total: number;
}) {
  const timestamp = new Date(event.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const data = event.data as any;
  const agent = data?.agent as AgentRole;
  const color = agent ? AGENT_COLORS[agent] : 'var(--fg-muted)';
  const glow = agent ? AGENT_GLOWS[agent] : 'transparent';
  const isTool = event.type.includes('TOOL');
  const isCollapsible = data?.toolName || data?.input || data?.output;

  const getTypeLabel = (type: SSEEventType) => {
    const labels: Record<string, string> = {
      [SSEEventType.RUN_STARTED]: 'Run Started',
      [SSEEventType.RUN_COMPLETED]: 'Run Completed',
      [SSEEventType.RUN_FAILED]: 'Run Failed',
      [SSEEventType.RUN_STOPPED]: 'Run Stopped',
      [SSEEventType.AGENT_STARTED]: 'Agent Started',
      [SSEEventType.AGENT_COMPLETED]: 'Agent Completed',
      [SSEEventType.AGENT_FAILED]: 'Agent Failed',
      [SSEEventType.TOOL_CALLED]: 'Tool Called',
      [SSEEventType.TOOL_COMPLETED]: 'Tool Completed',
      [SSEEventType.TOOL_FAILED]: 'Tool Failed',
      [SSEEventType.PLAN_CREATED]: 'Plan Created',
      [SSEEventType.PLAN_APPROVED]: 'Plan Approved',
      [SSEEventType.REVIEW_STARTED]: 'Review Started',
      [SSEEventType.REVIEW_COMPLETED]: 'Review Completed',
      [SSEEventType.REVIEW_ISSUES_FOUND]: 'Issues Found',
      [SSEEventType.FIX_STARTED]: 'Fix Started',
      [SSEEventType.FIX_COMPLETED]: 'Fix Completed',
      [SSEEventType.ZIP_CREATED]: 'ZIP Created',
      [SSEEventType.ERROR]: 'Error',
    };
    return labels[type] || type.replace(/_/g, ' ');
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      transition={{ duration: 0.3 }}
      className="group relative flex items-start gap-3 p-3 rounded-xl border"
      style={{
        borderColor: isTool ? color : 'var(--border)',
        background: isTool ? `${glow.replace('0.4', '0.06')}` : 'var(--bg-elevated)',
      }}
      whileHover={{ borderColor: color }}
    >
      {/* Timeline connector line (except last) */}
      {index < total - 1 && (
        <div
          className="absolute left-2.5 top-6 bottom-2 w-0.5"
          style={{
            background: `linear-gradient(180deg, ${color} 50%, var(--border) 50%)`,
            backgroundSize: '100% 200%',
            zIndex: 0,
          }}
        />
      )}

      {/* Agent dot */}
      <div
        className="relative z-10 shrink-0"
        style={{
          width: '10px',
          height: '10px',
          borderRadius: '50%',
          background: color,
          boxShadow: `0 0 12px ${glow}`,
          marginTop: '3px',
        }}
      />

      <div className="relative z-10 flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[10px] font-bold uppercase tracking-wider" style={{
            color: color,
            fontFamily: 'var(--font-mono)',
          }}>
            {agent || event.type.replace(/_.*$/, '')}
          </span>
          <span className="text-[10px] font-medium" style={{
            color: 'var(--fg-subtle)',
            fontFamily: 'var(--font-ui)',
          }}>
            {getTypeLabel(event.type)}
          </span>
          <span className="text-[10px] font-mono" style={{
            color: 'var(--fg-subtle)',
            background: 'var(--bg-subtle)',
            padding: '1px 4px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)',
          }}>
            {timestamp}
          </span>
        </div>

        <div className="text-sm leading-relaxed" style={{
          color: 'var(--fg)',
          fontFamily: 'var(--font-ui)',
        }}>
          {data?.content || data?.message || data?.summary || formatEventData(event)}
        </div>

        {isCollapsible && (
          <div className="mt-3 pt-3 border-t border-[var(--border)] bg-[var(--bg-subtle)] rounded-lg overflow-hidden group-hover:border-[var(--border-strong)] transition-colors">
            <div className="flex items-center justify-between p-2 bg-[var(--bg)] cursor-pointer" onClick={() => {}}>
              <span className="text-xs font-medium" style={{ color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>
                {data?.toolName || 'Tool Call'}
              </span>
              <ChevronDown className="w-3 h-3" style={{ color: 'var(--fg-subtle)' }} />
            </div>
            <div className="p-3 space-y-2">
              {data?.input && (
                <div className="flex items-start gap-2">
                  <span className="text-[10px] font-bold text-[var(--fg-muted)] w-16" style={{ fontFamily: 'var(--font-mono)' }}>
                    Input
                  </span>
                  <CodeBlock code={JSON.stringify(data.input, null, 2)} />
                </div>
              )}
              {data?.output && (
                <div className="flex items-start gap-2">
                  <span className="text-[10px] font-bold text-[var(--fg-muted)] w-16" style={{ fontFamily: 'var(--font-mono)' }}>
                    Output
                  </span>
                  <CodeBlock code={JSON.stringify(data.output, null, 2)} />
                </div>
              )}
              {data?.durationMs !== undefined && (
                <div className="flex items-start gap-2">
                  <span className="text-[10px] font-bold text-[var(--fg-muted)] w-16" style={{ fontFamily: 'var(--font-mono)' }}>
                    Duration
                  </span>
                  <span className="text-xs text-[var(--fg-muted)]" style={{ fontFamily: 'var(--font-ui)' }}>
                    {data.durationMs}ms
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function formatEventData(event: SSEEvent): string {
  const data = event.data as any;
  if (typeof data === 'string') return data;
  if (data && typeof data === 'object') {
    if (data.message) return data.message;
    if (data.content) return data.content;
    if (data.summary) return data.summary;
    if (data.toolName) return `Called ${data.toolName}`;
    return JSON.stringify(data);
  }
  return 'Event received';
}

function CodeBlock({ code }: { code: string }) {
  return (
    <pre
      className="text-[10px] leading-tight overflow-x-auto rounded-md p-2"
      style={{
        background: 'var(--bg)',
        border: '1px solid var(--border)',
        color: 'var(--fg-muted)',
        fontFamily: 'var(--font-mono)',
      }}
    >
      <code>{code}</code>
    </pre>
  );
}

function FileTreeView() {
  return (
    <div className="empty-state py-8 text-center">
      <div style={{ opacity: 0.4 }}>
        <Folder className="w-10 h-10" />
      </div>
      <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
        Files will appear here
      </h3>
      <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
        As the Developer writes files, they'll show in the tree.
      </p>
    </div>
  );
}

function ReviewLoopView() {
  return (
    <div className="empty-state py-8 text-center">
      <div style={{ opacity: 0.4 }}>
        <Layers className="w-10 h-10" />
      </div>
      <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
        Review issues
      </h3>
      <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
        Reviewer findings will appear here during the review round.
      </p>
    </div>
  );
}

function AuditLogView({ logs }: { logs: any[] }) {
  if (!logs || logs.length === 0) {
    return (
      <div className="empty-state py-8 text-center">
        <div style={{ opacity: 0.4 }}>
          <Database className="w-10 h-10" />
        </div>
        <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
          Audit log
        </h3>
        <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
          Actions and approvals are recorded here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {logs.map((log) => (
        <div key={log.id} className="p-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)]">
          <div className="flex items-start justify-between gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider" style={{
              color: 'var(--agent-orchestrator)',
              fontFamily: 'var(--font-mono)',
            }}>
              {log.action}
            </span>
            <span className="text-[10px] font-mono" style={{
              color: 'var(--fg-subtle)',
            }}>
            {new Date(log.createdAt).toLocaleTimeString()}
          </span>
          </div>
          <p className="text-sm text-[var(--fg)]" style={{ fontFamily: 'var(--font-ui)' }}>
            {log.details ? JSON.stringify(log.details).slice(0, 100) : ''}
          </p>
          {log.riskLevel && (
            <span className="text-[10px] px-2 py-0.5 rounded-full" style={{
              background: log.riskLevel === 'HIGH' ? 'var(--risk-high-bg)' :
                          log.riskLevel === 'MEDIUM' ? 'var(--risk-medium-bg)' : 'var(--risk-low-bg)',
              color: log.riskLevel === 'HIGH' ? 'var(--risk-high)' :
                       log.riskLevel === 'MEDIUM' ? 'var(--risk-medium)' : 'var(--risk-low)',
              border: `1px solid ${log.riskLevel === 'HIGH' ? 'var(--risk-high-border)' :
                           log.riskLevel === 'MEDIUM' ? 'var(--risk-medium-border)' : 'var(--risk-low-border)'}`,
              fontFamily: 'var(--font-mono)',
              fontWeight: 600,
            }}>
              {log.riskLevel}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}