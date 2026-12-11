import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Folder,
  Download,
  AlertTriangle,
  Code,
  ChevronRight,
} from 'lucide-react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { useRunStore } from '../store/runStore';
import type { WorkspaceTree, WorkspaceFile, ReviewIssue } from '@shared/types';
import { api } from '../services/api';

const FILE_ICONS: Record<string, React.ReactNode> = {
  ts: <Code className="w-4 h-4" />,
  tsx: <Code className="w-4 h-4" />,
  js: <Code className="w-4 h-4" />,
  jsx: <Code className="w-4 h-4" />,
  json: <FileText className="w-4 h-4" />,
  css: <Code className="w-4 h-4" />,
  html: <Code className="w-4 h-4" />,
  md: <FileText className="w-4 h-4" />,
  py: <Code className="w-4 h-4" />,
  default: <FileText className="w-4 h-4" />,
};

const getFileIcon = (path: string): React.ReactNode => {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  return FILE_ICONS[ext] || FILE_ICONS.default;
};

const getLanguage = (path: string): string => {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'tsx',
    js: 'javascript',
    jsx: 'jsx',
    json: 'json',
    css: 'css',
    html: 'html',
    md: 'markdown',
    py: 'python',
  };
  return map[ext] || 'text';
};

export default function FinalOutput() {
  const { runId } = useParams<{ runId: string }>();
  const {
    currentRun,
    getRun,
    error,
    clearError,
  } = useRunStore();

  const [selectedFile, setSelectedFile] = useState<WorkspaceFile | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  const unresolvedIssues: ReviewIssue[] = (currentRun as any)?.unresolvedIssues ?? [];
  const fileCount = (currentRun as any)?.fileCount ?? 0;
  const turnCount = currentRun?.currentTurn ?? 0;
  const reviewRoundCount = currentRun?.reviewRounds ?? 0;
  useEffect(() => {
    if (runId) {
      clearError();
      getRun(runId);
    }
  }, [runId, getRun, clearError]);

  const handleDownloadZip = async () => {
    if (!runId) return;
    setDownloading(true);
    try {
      const response = await api.get(`/runs/${runId}/workspace/zip`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `teamforge-${runId.slice(0, 8)}.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download zip:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleViewFile = async (file: WorkspaceTree) => {
    if (file.type !== 'file') return;
    try {
      const { data } = await api.get(`/runs/${runId}/workspace/file`, {
        params: { path: file.path },
      });
      setSelectedFile({ path: file.path, content: data.content, size: data.size });
    } catch (err) {
      console.error('Failed to load file:', err);
    }
  };

  const handleCopy = () => {
    if (!selectedFile) return;
    navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderFileTree = (nodes: WorkspaceTree[], depth = 0): React.ReactNode => (
    <ul className="space-y-1" style={{ paddingLeft: depth * 16 }}>
      {nodes.map((node) => (
        <li key={node.path}>
          {node.type === 'folder' ? (
            <div className="flex items-center space-x-2 cursor-pointer select-none" onClick={(e) => {
              e.stopPropagation();
            }}>
              <Folder className="w-4 h-4" style={{ color: 'var(--agent-architect)' }} />
              <span className="text-sm font-medium" style={{ color: 'var(--fg)', fontFamily: 'var(--font-ui)' }}>
                {node.name}
              </span>
              {node.children && (
                <div className="ml-4 border-l border-[var(--border)] pl-2 mt-1">
                  {renderFileTree(node.children, depth + 1)}
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => handleViewFile(node)}
              className="w-full flex items-center space-x-2 px-2 py-1 rounded text-sm transition-colors group"
              style={{
                color: selectedFile?.path === node.path ? 'var(--agent-pm)' : 'var(--fg)',
                backgroundColor: selectedFile?.path === node.path ? 'var(--agent-pm-bg)' : 'transparent',
                border: selectedFile?.path === node.path ? `1px solid var(--agent-pm-border)` : 'none',
              }}
            >
              {getFileIcon(node.name)}
              <span className="text-xs font-mono truncate" style={{ fontFamily: 'var(--font-mono)' }}>
                {node.name}
              </span>
              {node.size && (
                <span className="text-[10px] text-[var(--fg-subtle)] ml-auto" style={{ fontFamily: 'var(--font-mono)' }}>
                  {(node.size / 1024).toFixed(1)} KB
                </span>
              )}
            </button>
          )}
        </li>
      ))}
    </ul>
  );

  if (!runId) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <span style={{ color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>Loading run…</span>
      </div>
    );
  }

  return (
    <div className="page container" style={{ maxWidth: 'var(--container-xl)' }}>
      {/* Header */}
      <motion.div
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{
              background: 'var(--risk-low-bg)',
              boxShadow: 'var(--risk-low-glow)',
            }}>
              <CheckCircle2 className="w-6 h-6" style={{ color: 'var(--risk-low)' }} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight" style={{
              color: 'var(--fg)',
              fontFamily: 'var(--font-ui)',
              lineHeight: 'var(--leading-tight)',
            }}>
              Project Complete
            </h1>
          </div>
          <p style={{
            color: 'var(--fg-muted)',
            fontSize: 'var(--text-base)',
            fontFamily: 'var(--font-ui)',
            maxWidth: 'var(--container-md)',
          }}>
            Your AI software team has delivered the project. Review the files below and download the complete codebase.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <motion.button
            onClick={handleDownloadZip}
            disabled={downloading}
            className="btn btn-primary px-6 py-3"
            style={{ fontSize: 'var(--text-base)', padding: 'var(--space-3) var(--space-8)' }}
            whileHover={{ y: -1, scale: [1, 1.01, 1] }}
            whileTap={{ scale: 0.98 }}
            aria-busy={downloading}
          >
            <Download className="w-4 h-4 mr-2" />
            <span style={{ fontFamily: 'var(--font-ui)' }}>
              {downloading ? 'Downloading…' : 'Download ZIP'}
            </span>
          </motion.button>
        </div>
      </motion.div>

      {/* Stats Row */}
      <motion.div
        className="flex gap-4 mb-8"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        <StatCard
          label="Files Created"
          value={fileCount}
          icon={<FileText className="w-5 h-5" />}
          color="var(--agent-developer)"
        />
        <StatCard
          label="Turns Used"
          value={`${turnCount} / 15`}
          icon={<Clock className="w-5 h-5" />}
          color="var(--agent-orchestrator)"
        />
        <StatCard
          label="Review Rounds"
          value={`${reviewRoundCount} / 3`}
          icon={<LayersIcon className="w-5 h-5" />}
          color="var(--agent-reviewer)"
        />
        <StatCard
          label="Status"
          value="Complete"
          icon={<CheckCircle2 className="w-5 h-5" />}
          color="var(--risk-low)"
        />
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: File Tree */}
        <div className="lg:col-span-3 space-y-6">
          <section className="elevated-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Folder className="w-4 h-4" style={{ color: 'var(--agent-architect)' }} />
              <h2 className="text-sm font-semibold tracking-tight" style={{
                color: 'var(--fg)',
                fontFamily: 'var(--font-ui)',
              }}>
                Project Files
              </h2>
            </div>
            <div className="overflow-y-auto max-h-[calc(100vh-220px)]">
              {currentRun?.workspacePath ? (
                renderFileTree([{
                  name: 'Project Root',
                  path: currentRun.workspacePath,
                  type: 'folder',
                  children: [],
                } as WorkspaceTree])
              ) : (
                <div className="empty-state py-8 text-center">
                  <div style={{ opacity: 0.4 }}>
                    <Folder className="w-10 h-10" />
                  </div>
                  <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
                    No file tree available
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right: Code Viewer */}
        <div className="lg:col-span-9">
          <section className="elevated-card flex flex-col h-[calc(100vh-220px)]">
            <div className="p-4 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                {selectedFile ? getFileIcon(selectedFile.path) : <FileText className="w-4 h-4" style={{ color: 'var(--fg-muted)' }} />}
                <span className="text-sm font-medium truncate max-w-[200px]" style={{
                  color: 'var(--fg)',
                  fontFamily: 'var(--font-ui)',
                }}>
                  {selectedFile?.path || 'Select a file'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {selectedFile && (
                  <motion.button
                    onClick={handleCopy}
                    className="p-2 rounded-md text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] transition-colors"
                    title="Copy to clipboard"
                  >
                    {copied ? (
                      <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--risk-low)' }} />
                    ) : (
                      <Code className="w-4 h-4" />
                    )}
                  </motion.button>
                )}
                <button
                  className="p-2 rounded-md text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--bg-hover)] transition-colors"
                  title="Expand"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-hidden flex flex-col">
              {selectedFile ? (
                <div className="flex-1 overflow-auto relative">
                  <div className="flex items-center gap-2 px-3 py-1 bg-[var(--bg)] border-b border-[var(--border)] text-xs">
                    <span className="w-3 h-3 rounded-full bg-[var(--risk-high)]" />
                    <span className="w-3 h-3 rounded-full bg-[var(--risk-medium)]" />
                    <span className="w-3 h-3 rounded-full bg-[var(--risk-low)]" />
                    <span className="ml-auto text-[var(--fg-subtle)] font-mono">{getLanguage(selectedFile.path)}</span>
                  </div>
                  <SyntaxHighlighter
                    language={getLanguage(selectedFile.path)}
                    style={vscDarkPlus}
                    customStyle={{
                      padding: 'var(--space-4)',
                      fontSize: '12px',
                      lineHeight: '1.5',
                      fontFamily: 'var(--font-mono)',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--fg)',
                    }}
                    showLineNumbers
                  >
                    {selectedFile.content}
                  </SyntaxHighlighter>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
                  <div style={{ opacity: 0.3 }}>
                    <Code className="w-16 h-16" />
                  </div>
                  <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
                    Select a file to view
                  </h3>
                  <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
                    Click any file in the tree to open it in the viewer.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Unresolved Issues */}
      {unresolvedIssues.length > 0 && (
        <motion.div
          className="mt-8"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <section className="elevated-card overflow-hidden">
            <div className="p-5 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" style={{ color: 'var(--risk-medium)' }} />
                <h2 className="text-sm font-semibold tracking-tight" style={{
                  color: 'var(--fg)',
                  fontFamily: 'var(--font-ui)',
                }}>
                  What Still Needs Attention
                </h2>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{
                background: 'var(--risk-medium-bg)',
                color: 'var(--risk-medium)',
                border: '1px solid var(--risk-medium-border)',
                fontFamily: 'var(--font-ui)',
              }}>
                {unresolvedIssues.length} issue{unresolvedIssues.length !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {unresolvedIssues.map((issue) => (
                <div key={`${issue.file}:${issue.line}`} className="p-4">
                  <div className="flex items-start gap-3 mb-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider" style={{
                        color: issue.severity === 'error' ? 'var(--risk-high)' : 'var(--risk-medium)',
                        fontFamily: 'var(--font-ui)',
                      }}>
                        {issue.severity.toUpperCase()}
                      </span>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      <span className="text-[10px] font-mono text-[var(--fg-subtle)]" style={{ fontFamily: 'var(--font-mono)' }}>
                        {issue.file}:{issue.line}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-[var(--fg)] mb-2" style={{ fontFamily: 'var(--font-ui)' }}>
                    {issue.problem}
                  </p>
                  <div className="p-3 rounded-md bg-[var(--bg-subtle)] border border-[var(--border)]">
                    <div className="flex items-start gap-2 mb-1">
                      <span className="text-[10px] font-bold text-[var(--fg-muted)] w-16" style={{ fontFamily: 'var(--font-mono)' }}>
                        Suggested Fix
                      </span>
                      <p className="text-xs text-[var(--fg)] leading-relaxed" style={{ fontFamily: 'var(--font-mono)' }}>
                        {issue.suggestedFix}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </motion.div>
      )}

      {/* Footer Navigation */}
      <footer className="mt-8 page-footer container glass-panel">
        <div className="flex justify-center gap-4">
          <Link
            to="/"
            className="btn btn-ghost px-6 py-3"
            style={{ minWidth: '140px', fontFamily: 'var(--font-ui)' }}
          >
            <ChevronRight className="w-4 h-4 mr-2" style={{ transform: 'rotate(180deg)' }} />
            New Project
          </Link>
          <Link
            to="/history"
            className="btn btn-ghost px-6 py-3"
            style={{ minWidth: '140px', fontFamily: 'var(--font-ui)' }}
          >
            View History <ArrowRight className="w-4 h-4 ml-2" />
          </Link>
        </div>
      </footer>
    </div>
  );
}

function StatCard({ label, value, icon, color }: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-xl" style={{
      background: 'var(--bg-elevated)',
      border: '1px solid var(--border)',
      boxShadow: 'var(--shadow-sm)',
    }}>
      <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{
        background: `${color}20`,
        color,
        boxShadow: `0 0 12px ${color}40`,
      }}>
        {icon}
      </div>
      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider" style={{
          color: 'var(--fg-muted)',
          fontFamily: 'var(--font-ui)',
        }}>
          {label}
        </p>
        <p className="text-base font-semibold tabular-nums" style={{
          color: 'var(--fg)',
          fontFamily: 'var(--font-ui)',
        }}>
          {value}
        </p>
      </div>
    </div>
  );
}

function LayersIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}