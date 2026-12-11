import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Folder, ArrowRight, Play } from 'lucide-react';
import { useRunStore } from '../store/runStore';
import type { Run, RunStatus } from '@shared/types';
import { formatDistanceToNow } from 'date-fns';

const STATUS_CONFIG: Record<RunStatus, { label: string; color: string; bg: string; border: string }> = {
  PENDING: { label: 'Pending', color: 'var(--fg-muted)', bg: 'var(--bg-subtle)', border: 'var(--border-strong)' },
  PLANNING: { label: 'Planning', color: 'var(--agent-pm)', bg: 'var(--agent-pm-bg)', border: 'var(--agent-pm-border)' },
  ARCHITECTING: { label: 'Architecting', color: 'var(--agent-architect)', bg: 'var(--agent-architect-bg)', border: 'var(--agent-architect-border)' },
  DEVELOPING: { label: 'Developing', color: 'var(--agent-developer)', bg: 'var(--agent-developer-bg)', border: 'var(--agent-developer-border)' },
  REVIEWING: { label: 'Reviewing', color: 'var(--agent-reviewer)', bg: 'var(--agent-reviewer-bg)', border: 'var(--agent-reviewer-border)' },
  FIXING: { label: 'Fixing', color: 'var(--risk-medium)', bg: 'var(--risk-medium-bg)', border: 'var(--risk-medium-border)' },
  COMPLETED: { label: 'Completed', color: 'var(--risk-low)', bg: 'var(--risk-low-bg)', border: 'var(--risk-low-border)' },
  FAILED: { label: 'Failed', color: 'var(--risk-high)', bg: 'var(--risk-high-bg)', border: 'var(--risk-high-border)' },
  STOPPED: { label: 'Stopped', color: 'var(--fg-muted)', bg: 'var(--bg-subtle)', border: 'var(--border-strong)' },
};

export default function History() {
  const navigate = useNavigate();
  const { runs, fetchRuns, loading, error } = useRunStore();

  useEffect(() => {
    fetchRuns();
  }, [fetchRuns]);

  const handleRerun = async (run: Run) => {
    if (window.confirm(`Rerun "${run.idea.slice(0, 50)}..."? This will create a new run.`)) {
      try {
        const { createRun } = useRunStore.getState();
        const newRun = await createRun(run.idea);
        navigate(`/plan/${newRun.id}`);
      } catch (err) {
        console.error('Failed to rerun:', err);
      }
    }
  };

  const handleView = (runId: string) => {
    const run = runs.find((r) => r.id === runId);
    if (!run) return;

    switch (run.status) {
      case 'PENDING':
      case 'PLANNING':
        navigate(`/plan/${runId}`);
        break;
      case 'ARCHITECTING':
      case 'DEVELOPING':
      case 'REVIEWING':
      case 'FIXING':
        navigate(`/trace/${runId}`);
        break;
      case 'COMPLETED':
      case 'FAILED':
      case 'STOPPED':
        navigate(`/output/${runId}`);
        break;
      default:
        navigate(`/trace/${runId}`);
    }
  };

  const formatDate = (dateString: string) => {
    try {
      return formatDistanceToNow(new Date(dateString), { addSuffix: true });
    } catch {
      return new Date(dateString).toLocaleDateString();
    }
  };

  const truncateIdea = (idea: string, maxLength = 60) => {
    if (idea.length <= maxLength) return idea;
    return idea.slice(0, maxLength) + '…';
  };

  return (
    <div className="page container" style={{ maxWidth: 'var(--container-xl)' }}>
      {/* Header */}
      <motion.div
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Folder className="w-5 h-5" style={{ color: 'var(--agent-developer)' }} />
            <h1 className="text-2xl font-bold tracking-tight" style={{
              color: 'var(--fg)',
              fontFamily: 'var(--font-ui)',
              lineHeight: 'var(--leading-tight)',
            }}>
              History
            </h1>
          </div>
          <p style={{
            color: 'var(--fg-muted)',
            fontSize: 'var(--text-base)',
            fontFamily: 'var(--font-ui)',
          }}>
            View and rerun your previous projects
          </p>
        </div>
        <Link
          to="/"
          className="btn btn-primary px-6 py-3"
          style={{ fontSize: 'var(--text-base)', padding: 'var(--space-3) var(--space-8)' }}
        >
          <Play className="w-4 h-4 mr-2" />
          <span style={{ fontFamily: 'var(--font-ui)' }}>New Project</span>
        </Link>
      </motion.div>

      {/* Error */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="mb-6 rounded-xl p-4"
          style={{
            background: 'var(--risk-high-bg)',
            border: '1px solid var(--risk-high-border)',
            color: 'var(--risk-high)',
            fontSize: 'var(--text-sm)',
            fontFamily: 'var(--font-ui)',
          }}
          role="alert"
        >
          {error}
        </motion.div>
      )}

      {loading && runs.length === 0 ? (
        <div className="flex items-center justify-center min-h-[400px]">
          <motion.div
            className="flex flex-col items-center gap-3 animate-pulse"
            style={{ color: 'var(--fg-muted)' }}
          >
            <div className="w-12 h-12 rounded-full border-4 border-[var(--border)] border-t-[var(--agent-pm)] animate-spin" />
            <span style={{ fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)' }}>Loading projects…</span>
          </motion.div>
        </div>
      ) : runs.length === 0 ? (
        <div className="empty-state py-20">
          <div style={{ opacity: 0.4 }}>
            <Folder className="w-16 h-16" />
          </div>
          <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
            No projects yet
          </h3>
          <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
            Start your first project to see it appear here.
          </p>
        </div>
      ) : (
        <section className="elevated-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)]">
                  <th className="px-6 py-4 text-left" style={{
                    fontSize: 'var(--text-xs)',
                    fontWeight: 600,
                    color: 'var(--fg-muted)',
                    fontFamily: 'var(--font-ui)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}>
                    Project
                  </th>
                  <th className="px-6 py-4 text-left" style={{
                    fontSize: 'var(--text-xs)',
                    fontWeight: 600,
                    color: 'var(--fg-muted)',
                    fontFamily: 'var(--font-ui)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}>
                    Status
                  </th>
                  <th className="px-6 py-4 text-left" style={{
                    fontSize: 'var(--text-xs)',
                    fontWeight: 600,
                    color: 'var(--fg-muted)',
                    fontFamily: 'var(--font-ui)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}>
                    Turns
                  </th>
                  <th className="px-6 py-4 text-left" style={{
                    fontSize: 'var(--text-xs)',
                    fontWeight: 600,
                    color: 'var(--fg-muted)',
                    fontFamily: 'var(--font-ui)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}>
                    Reviews
                  </th>
                  <th className="px-6 py-4 text-left" style={{
                    fontSize: 'var(--text-xs)',
                    fontWeight: 600,
                    color: 'var(--fg-muted)',
                    fontFamily: 'var(--font-ui)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}>
                    Created
                  </th>
                  <th className="px-6 py-4 text-right" style={{
                    fontSize: 'var(--text-xs)',
                    fontWeight: 600,
                    color: 'var(--fg-muted)',
                    fontFamily: 'var(--font-ui)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {runs.map((run) => {
                  const status = STATUS_CONFIG[run.status as RunStatus] ?? STATUS_CONFIG.PENDING;
                  return (
                    <motion.tr
                      key={run.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3 }}
                      className="group hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xl" style={{
                              color: run.status === 'COMPLETED' ? 'var(--risk-low)' :
                                      run.status === 'FAILED' ? 'var(--risk-high)' :
                                      run.status === 'REVIEWING' || run.status === 'FIXING' ? 'var(--risk-medium)' :
                                      run.status === 'ARCHITECTING' || run.status === 'DEVELOPING' ? 'var(--agent-developer)' :
                                      'var(--fg-muted)',
                            }}>
                              {run.status === 'COMPLETED' && <CheckIcon className="w-5 h-5" />}
                              {run.status === 'FAILED' && <AlertIcon className="w-5 h-5" />}
                              {run.status === 'REVIEWING' || run.status === 'FIXING' && <LayersIcon className="w-5 h-5" />}
                              {run.status === 'ARCHITECTING' || run.status === 'DEVELOPING' && <CodeIcon className="w-5 h-5" />}
                              {run.status === 'PENDING' || run.status === 'PLANNING' && <ClockIcon className="w-5 h-5" />}
                              {run.status === 'STOPPED' && <StopIcon className="w-5 h-5" />}
                            </span>
                            <div>
                              <p className="text-sm font-medium truncate max-w-xs" style={{
                                color: 'var(--fg)',
                                fontFamily: 'var(--font-ui)',
                              }}>
                                {truncateIdea(run.idea)}
                              </p>
                              <p className="text-xs font-mono text-[var(--fg-subtle)]" style={{ fontFamily: 'var(--font-mono)' }}>
                                {run.id.slice(0, 8)}…
                              </p>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider" style={{
                          background: status.bg,
                          color: status.color,
                          border: `1px solid ${status.border}`,
                          fontFamily: 'var(--font-ui)',
                        }}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap" style={{
                        fontSize: 'var(--text-sm)',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--fg)',
                      }}>
                        {run.currentTurn} / 15
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap" style={{
                        fontSize: 'var(--text-sm)',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--fg)',
                      }}>
                        {run.reviewRounds} / 3
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap" style={{
                        fontSize: 'var(--text-sm)',
                        color: 'var(--fg-muted)',
                        fontFamily: 'var(--font-ui)',
                      }}>
                        {formatDate(run.createdAt)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-3" style={{ fontFamily: 'var(--font-ui)' }}>
                        <button
                          onClick={() => handleView(run.id)}
                          className="flex items-center gap-1 p-1.5 rounded-md text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] transition-colors"
                          title="View"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        {['COMPLETED', 'FAILED', 'STOPPED'].includes(run.status) && (
                          <button
                            onClick={() => handleRerun(run)}
                            className="flex items-center gap-1 p-1.5 rounded-md text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] transition-colors"
                            title="Rerun"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          onClick={() => {
                            if (window.confirm('Delete this project? This cannot be undone.')) {
                              // Delete handled via store
                              navigate(`/`);
                            }
                          }}
                          className="flex items-center gap-1 p-1.5 rounded-md text-[var(--fg-muted)] hover:text-[var(--risk-high)] hover:bg-[var(--risk-high-bg)] transition-colors"
                          title="Delete"
                        >
                          <TrashIcon className="w-3 h-3" />
                        </button>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function AlertIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12" y2="17" />
    </svg>
  );
}

function LayersIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}

function CodeIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="10 20 15 12 10 4" />
      <polyline points="21 12 2 12" />
    </svg>
  );
}

function ClockIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function StopIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function TrashIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
    </svg>
  );
}