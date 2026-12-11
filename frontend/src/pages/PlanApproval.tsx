import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Trash2, Plus, FileText } from 'lucide-react';
import { useRunStore } from '../store/runStore';
import type { PlanOutput, Requirement, Feature, Task } from '@shared/types';

export default function PlanApproval() {
  const { runId } = useParams<{ runId: string }>();
  const navigate = useNavigate();
  const { currentRun, getRun, approvePlan, loading, error, clearError } = useRunStore();
  const [editedPlan, setEditedPlan] = useState<PlanOutput | null>(null);
  const [activeTab, setActiveTab] = useState<'requirements' | 'features' | 'tasks'>('requirements');

  useEffect(() => {
    if (runId) {
      clearError();
      getRun(runId).then((run) => {
        if (run.pmPlan) {
          setEditedPlan(run.pmPlan as PlanOutput);
        }
      }).catch(() => {
        navigate('/');
      });
    }
  }, [runId, getRun, navigate, clearError]);

  useEffect(() => {
    if (currentRun?.pmPlan && !editedPlan) {
      setEditedPlan(currentRun.pmPlan as PlanOutput);
    }
  }, [currentRun, editedPlan]);

  const handleApprove = async () => {
    if (!editedPlan || !runId) return;
    try {
      await approvePlan(runId, editedPlan);
      navigate(`/trace/${runId}`);
    } catch {
      // Error handled in store
    }
  };

  const handleReject = () => {
    navigate('/');
  };

  const updateRequirement = (id: string, field: keyof Requirement, value: any) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      requirements: editedPlan.requirements.map((r) =>
        r.id === id ? { ...r, [field]: value } : r
      ),
    });
  };

  const updateFeature = (id: string, field: keyof Feature, value: any) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      features: editedPlan.features.map((f) =>
        f.id === id ? { ...f, [field]: value } : f
      ),
    });
  };

  const updateTask = (id: string, field: keyof Task, value: any) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      tasks: editedPlan.tasks.map((t) =>
        t.id === id ? { ...t, [field]: value } : t
      ),
    });
  };

  const addRequirement = () => {
    if (!editedPlan) return;
    const newReq: Requirement = {
      id: `req-${Date.now()}`,
      description: '',
      priority: 'MEDIUM',
    };
    setEditedPlan({ ...editedPlan, requirements: [...editedPlan.requirements, newReq] });
  };

  const addFeature = () => {
    if (!editedPlan) return;
    const newFeature: Feature = {
      id: `feat-${Date.now()}`,
      name: '',
      description: '',
      requirements: [],
    };
    setEditedPlan({ ...editedPlan, features: [...editedPlan.features, newFeature] });
  };

  const addTask = () => {
    if (!editedPlan) return;
    const newTask: Task = {
      id: `task-${Date.now()}`,
      title: '',
      description: '',
      featureId: editedPlan.features[0]?.id || '',
      type: 'FRONTEND',
    };
    setEditedPlan({ ...editedPlan, tasks: [...editedPlan.tasks, newTask] });
  };

  const deleteRequirement = (id: string) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      requirements: editedPlan.requirements.filter((r) => r.id !== id),
    });
  };

  const deleteFeature = (id: string) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      features: editedPlan.features.filter((f) => f.id !== id),
    });
  };

  const deleteTask = (id: string) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      tasks: editedPlan.tasks.filter((t) => t.id !== id),
    });
  };

  const TAB_CONFIG = [
    { id: 'requirements', label: 'Requirements', count: editedPlan?.requirements.length || 0 },
    { id: 'features', label: 'Features', count: editedPlan?.features.length || 0 },
    { id: 'tasks', label: 'Tasks', count: editedPlan?.tasks.length || 0 },
  ];

  if (!editedPlan) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <motion.div
          className="flex flex-col items-center gap-4"
          animate={{ opacity: 1 }}
          initial={{ opacity: 0 }}
        >
          <div className="w-12 h-12 rounded-xl bg-[var(--agent-pm-bg)] flex items-center justify-center">
            <FileText style={{ color: 'var(--agent-pm)', width: '28px', height: '28px' }} />
          </div>
          <span style={{ color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>Loading plan…</span>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="page container" style={{ maxWidth: 'var(--container-xl)' }}>
      {/* Header */}
      <motion.div
        className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ArrowRight className="w-5 h-5" style={{ color: 'var(--agent-pm)' }} />
            <LinkButton to="/" style={{ color: 'var(--fg-muted)' }}>
              Back to Ideas
            </LinkButton>
          </div>
          <h1 className="text-2xl font-bold tracking-tight" style={{
            color: 'var(--fg)',
            fontFamily: 'var(--font-ui)',
            lineHeight: 'var(--leading-tight)',
          }}>
            Review & Approve Plan
          </h1>
          <p style={{
            color: 'var(--fg-muted)',
            fontSize: 'var(--text-base)',
            fontFamily: 'var(--font-ui)',
            maxWidth: 'var(--container-md)',
          }}>
            The Product Manager has created a plan based on your idea. Review and edit it below, then approve to start the Architect, Developer, and Reviewer agents.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleReject}
            className="btn btn-ghost px-4 py-2"
            style={{ minWidth: '120px' }}
          >
            Reject & Restart
          </button>
          <motion.button
            onClick={handleApprove}
            disabled={loading}
            className="btn btn-primary px-6 py-3"
            style={{ fontSize: 'var(--text-base)', padding: 'var(--space-3) var(--space-8)' }}
            whileHover={{ y: -1, scale: [1, 1.01, 1] }}
            whileTap={{ scale: 0.98 }}
            aria-busy={loading}
          >
            {loading ? (
              <span className="flex items-center gap-2" style={{ fontFamily: 'var(--font-ui)' }}>
                Approving…
              </span>
            ) : (
              <span className="flex items-center gap-2" style={{ fontFamily: 'var(--font-ui)' }}>
                Approve & Start Agents <ArrowRight className="w-4 h-4" />
              </span>
            )}
          </motion.button>
        </div>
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

      {/* Tabbed Editor */}
      <div className="elevated-card overflow-hidden">
        {/* Tabs */}
        <div className="flex border-b border-[var(--border)] bg-[var(--bg-elevated)] px-6 py-3">
          {TAB_CONFIG.map((tab) => (
            <motion.button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-all"
              style={{
                color: activeTab === tab.id ? 'var(--agent-pm)' : 'var(--fg-muted)',
                borderBottomColor: activeTab === tab.id ? 'var(--agent-pm)' : 'transparent',
                backgroundColor: activeTab === tab.id ? 'var(--agent-pm-bg)' : 'transparent',
              }}
              whileHover={{ scale: [1, 1.02, 1] }}
              whileTap={{ scale: 0.98 }}
            >
              <span style={{ fontFamily: 'var(--font-ui)' }}>{tab.label}</span>
              <span style={{
                fontSize: 'var(--text-xs)',
                fontFamily: 'var(--font-mono)',
                padding: '1px 6px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--bg-subtle)',
                color: 'var(--fg-subtle)',
              }}>
                {tab.count}
              </span>
            </motion.button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-6">
          <AnimatePresence mode="wait">
            {activeTab === 'requirements' && (
              <motion.div
                key="requirements"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
              >
                <RequirementEditor
                  requirements={editedPlan.requirements}
                  onUpdate={updateRequirement}
                  onAdd={addRequirement}
                  onDelete={deleteRequirement}
                />
              </motion.div>
            )}
            {activeTab === 'features' && (
              <motion.div
                key="features"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
              >
                <FeatureEditor
                  features={editedPlan.features}
                  requirements={editedPlan.requirements}
                  onUpdate={updateFeature}
                  onAdd={addFeature}
                  onDelete={deleteFeature}
                />
              </motion.div>
            )}
            {activeTab === 'tasks' && (
              <motion.div
                key="tasks"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
              >
                <TaskEditor
                  tasks={editedPlan.tasks}
                  features={editedPlan.features}
                  onUpdate={updateTask}
                  onAdd={addTask}
                  onDelete={deleteTask}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Summary Panel */}
      <motion.div
        className="glass-panel sticky top-6 p-6 max-h-[calc(100vh-100px)] overflow-y-auto"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        style={{ maxWidth: '380px' }}
      >
        <div className="space-y-5">
          <div>
            <h2 style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
              color: 'var(--fg-muted)',
              fontFamily: 'var(--font-ui)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: 'var(--space-3)',
            }}>
              Plan Summary
            </h2>
            <div className="space-y-3">
              <StatRow label="Requirements" value={editedPlan.requirements.length} color="var(--agent-pm)" />
              <StatRow label="Features" value={editedPlan.features.length} color="var(--agent-architect)" />
              <StatRow label="Tasks" value={editedPlan.tasks.length} color="var(--agent-developer)" />
              <StatRow label="Review rounds cap" value={3} color="var(--agent-reviewer)" />
              <StatRow label="Turn cap" value={15} color="var(--agent-orchestrator)" />
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border)]">
            <h3 style={{
              fontSize: 'var(--text-sm)',
              fontWeight: 600,
              color: 'var(--fg)',
              fontFamily: 'var(--font-ui)',
              marginBottom: 'var(--space-2)',
            }}>
              What happens next
            </h3>
            <ul className="space-y-3 text-sm" style={{ color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>
              <li className="flex items-start gap-3">
                <span style={{ color: 'var(--agent-architect)' }}>●</span>
                <span>Architect designs the system</span>
              </li>
              <li className="flex items-start gap-3">
                <span style={{ color: 'var(--agent-developer)' }}>●</span>
                <span>Developer writes the code</span>
              </li>
              <li className="flex items-start gap-3">
                <span style={{ color: 'var(--agent-reviewer)' }}>●</span>
                <span>Reviewer finds and fixes issues</span>
              </li>
            </ul>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function LinkButton({ to, children, style }: { to: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <a
      href={to}
      className="text-sm font-medium hover:text-[var(--fg)] transition-colors"
      style={{ color: 'var(--fg-muted)', textDecoration: 'none', ...style }}
    >
      {children}
    </a>
  );
}

function StatRow({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex justify-between items-center text-sm" style={{ fontFamily: 'var(--font-ui)' }}>
      <span style={{ color: 'var(--fg-muted)' }}>{label}</span>
      <span style={{
        color: color,
        fontWeight: 600,
        fontFamily: 'var(--font-mono)',
        fontSize: 'var(--text-sm)',
      }}>{value}</span>
    </div>
  );
}

function RequirementEditor({
  requirements,
  onUpdate,
  onAdd,
  onDelete,
}: {
  requirements: Requirement[];
  onUpdate: (id: string, field: keyof Requirement, value: any) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold tracking-tight" style={{
          color: 'var(--fg)',
          fontFamily: 'var(--font-ui)',
        }}>
          Requirements
        </h3>
        <motion.button
          onClick={onAdd}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium"
          style={{
            background: 'var(--agent-pm-bg)',
            color: 'var(--agent-pm)',
            border: '1px solid var(--agent-pm-border)',
          }}
          whileHover={{ scale: [1, 1.05, 1] }}
        >
          <Plus className="w-4 h-4" />
          <span style={{ fontFamily: 'var(--font-ui)' }}>Add Requirement</span>
        </motion.button>
      </div>
      {requirements.length === 0 && (
        <div className="empty-state py-12">
          <div style={{ color: 'var(--agent-pm)' }}>
            <FileText className="w-8 h-8" />
          </div>
          <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
            No requirements yet
          </h3>
          <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
            Click "Add Requirement" to define what the app should do.
          </p>
        </div>
      )}
      {requirements.map((req) => (
        <motion.div
          key={req.id}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3 }}
          className="group rounded-xl p-4"
          style={{
            background: 'var(--bg-elevated)',
            border: `1px solid ${groupBorder(req.priority)}`,
          }}
          whileHover={{ borderColor: 'var(--agent-pm)', boxShadow: '0 0 16px var(--agent-pm-bg)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <Badge label={req.priority} />
                <span className="text-xs font-mono text-[var(--fg-subtle)]" style={{ fontFamily: 'var(--font-mono)' }}>
                  {req.id}
                </span>
              </div>
              <textarea
                value={req.description}
                onChange={(e) => onUpdate(req.id, 'description', e.target.value)}
                rows={2}
                className="w-full text-sm leading-relaxed"
                style={{
                  color: 'var(--fg)',
                  fontFamily: 'var(--font-ui)',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  resize: 'vertical',
                }}
              />
              <div className="flex items-center gap-4 mt-3 pt-2 border-t border-[var(--border)]">
                <span className="text-[var(--text-xs)] text-[var(--fg-muted)]" style={{ fontFamily: 'var(--font-ui)' }}>
                  Priority
                </span>
                <select
                  value={req.priority}
                  onChange={(e) => onUpdate(req.id, 'priority', e.target.value)}
                  className="text-xs rounded px-2 py-1"
                  style={{
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    color: 'var(--fg)',
                    fontFamily: 'var(--font-ui)',
                  }}
                >
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
            </div>
            <button
              onClick={() => onDelete(req.id)}
              className="ml-2 p-1.5 rounded-md text-[var(--fg-muted)] hover:text-[var(--risk-high)] hover:bg-[var(--risk-high-bg)] transition-colors"
              aria-label="Delete requirement"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function FeatureEditor({
  features,
  requirements,
  onUpdate,
  onAdd,
  onDelete,
}: {
  features: Feature[];
  requirements: Requirement[];
  onUpdate: (id: string, field: keyof Feature, value: any) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold tracking-tight" style={{
          color: 'var(--fg)',
          fontFamily: 'var(--font-ui)',
        }}>
          Features
        </h3>
        <motion.button
          onClick={onAdd}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium"
          style={{
            background: 'var(--agent-architect-bg)',
            color: 'var(--agent-architect)',
            border: '1px solid var(--agent-architect-border)',
          }}
          whileHover={{ scale: [1, 1.05, 1] }}
        >
          <Plus className="w-4 h-4" />
          <span style={{ fontFamily: 'var(--font-ui)' }}>Add Feature</span>
        </motion.button>
      </div>
      {features.length === 0 && (
        <div className="empty-state py-12">
          <div style={{ color: 'var(--agent-architect)' }}>
            <FileText className="w-8 h-8" />
          </div>
          <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
            No features yet
          </h3>
          <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
            Click "Add Feature" to group related requirements.
          </p>
        </div>
      )}
      {features.map((feature) => (
        <motion.div
          key={feature.id}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3 }}
          className="group rounded-xl p-4"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
          }}
          whileHover={{ borderColor: 'var(--agent-architect)', boxShadow: '0 0 16px var(--agent-architect-bg)' }}
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <input
                  value={feature.name}
                  onChange={(e) => onUpdate(feature.id, 'name', e.target.value)}
                  className="text-sm font-medium leading-relaxed"
                  style={{
                    color: 'var(--fg)',
                    fontFamily: 'var(--font-ui)',
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    width: '100%',
                  }}
                />
                <textarea
                  value={feature.description}
                  onChange={(e) => onUpdate(feature.id, 'description', e.target.value)}
                  rows={2}
                  className="text-sm text-[var(--fg-muted)] leading-relaxed mt-1"
                  style={{
                    fontFamily: 'var(--font-ui)',
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    resize: 'vertical',
                    width: '100%',
                  }}
                />
              </div>
              <button
                onClick={() => onDelete(feature.id)}
                className="p-1.5 rounded-md text-[var(--fg-muted)] hover:text-[var(--risk-high)] hover:bg-[var(--risk-high-bg)] transition-colors"
                aria-label="Delete feature"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {requirements.map((req) => (
                <label key={req.id} className="inline-flex items-center gap-1.5 cursor-pointer" style={{ fontFamily: 'var(--font-ui)' }}>
                  <input
                    type="checkbox"
                    checked={feature.requirements.includes(req.id)}
                    onChange={(e) => {
                      const newReqs = e.target.checked
                        ? [...feature.requirements, req.id]
                        : feature.requirements.filter((r) => r !== req.id);
                      onUpdate(feature.id, 'requirements', newReqs);
                    }}
                    className="rounded border-[var(--border)] text-[var(--agent-pm)] focus:ring-[var(--agent-pm)]"
                    style={{
                      width: '14px',
                      height: '14px',
                      background: 'var(--bg)',
                    }}
                  />
                  <span className="text-xs text-[var(--fg-subtle)]">
                    {req.description.slice(0, 40)}…
                  </span>
                </label>
              ))}
              {feature.requirements.length === 0 && (
                <span className="text-[var(--text-xs)] text-[var(--fg-subtle)] italic" style={{ fontFamily: 'var(--font-ui)' }}>
                  No requirements linked
                </span>
              )}
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function TaskEditor({
  tasks,
  features,
  onUpdate,
  onAdd,
  onDelete,
}: {
  tasks: Task[];
  features: Feature[];
  onUpdate: (id: string, field: keyof Task, value: any) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold tracking-tight" style={{
          color: 'var(--fg)',
          fontFamily: 'var(--font-ui)',
        }}>
          Tasks
        </h3>
        <motion.button
          onClick={onAdd}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium"
          style={{
            background: 'var(--agent-developer-bg)',
            color: 'var(--agent-developer)',
            border: '1px solid var(--agent-developer-border)',
          }}
          whileHover={{ scale: [1, 1.05, 1] }}
        >
          <Plus className="w-4 h-4" />
          <span style={{ fontFamily: 'var(--font-ui)' }}>Add Task</span>
        </motion.button>
      </div>
      {tasks.length === 0 && (
        <div className="empty-state py-12">
          <div style={{ color: 'var(--agent-developer)' }}>
            <FileText className="w-8 h-8" />
          </div>
          <h3 style={{ color: 'var(--fg)', fontSize: 'var(--text-lg)', fontWeight: 600, fontFamily: 'var(--font-ui)', marginTop: 'var(--space-4)' }}>
            No tasks yet
          </h3>
          <p style={{ color: 'var(--fg-muted)', fontSize: 'var(--text-sm)', fontFamily: 'var(--font-ui)', marginTop: 'var(--space-2)' }}>
            Click "Add Task" to define implementation work.
          </p>
        </div>
      )}
      {tasks.map((task) => (
        <motion.div
          key={task.id}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3 }}
          className="group rounded-xl p-4"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
          }}
          whileHover={{ borderColor: 'var(--agent-developer)', boxShadow: '0 0 16px var(--agent-developer-bg)' }}
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <input
                  value={task.title}
                  onChange={(e) => onUpdate(task.id, 'title', e.target.value)}
                  className="text-sm font-medium leading-relaxed"
                  style={{
                    color: 'var(--fg)',
                    fontFamily: 'var(--font-ui)',
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    width: '100%',
                  }}
                />
                <textarea
                  value={task.description}
                  onChange={(e) => onUpdate(task.id, 'description', e.target.value)}
                  rows={2}
                  className="text-sm text-[var(--fg-muted)] leading-relaxed mt-1"
                  style={{
                    fontFamily: 'var(--font-ui)',
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    resize: 'vertical',
                    width: '100%',
                  }}
                />
                <div className="grid grid-cols-2 gap-4 mt-3 pt-2 border-t border-[var(--border)]">
                  <div>
                    <label className="block text-[var(--text-xs)] text-[var(--fg-muted)] mb-1" style={{ fontFamily: 'var(--font-ui)' }}>
                      Feature
                    </label>
                    <select
                      value={task.featureId}
                      onChange={(e) => onUpdate(task.id, 'featureId', e.target.value)}
                      className="text-xs rounded px-2 py-1 w-full"
                      style={{
                        background: 'var(--bg)',
                        border: '1px solid var(--border)',
                        color: 'var(--fg)',
                        fontFamily: 'var(--font-ui)',
                      }}
                    >
                      {features.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[var(--text-xs)] text-[var(--fg-muted)] mb-1" style={{ fontFamily: 'var(--font-ui)' }}>
                      Type
                    </label>
                    <select
                      value={task.type}
                      onChange={(e) => onUpdate(task.id, 'type', e.target.value)}
                      className="text-xs rounded px-2 py-1 w-full"
                      style={{
                        background: 'var(--bg)',
                        border: '1px solid var(--border)',
                        color: 'var(--fg)',
                        fontFamily: 'var(--font-ui)',
                      }}
                    >
                      <option value="FRONTEND">Frontend</option>
                      <option value="BACKEND">Backend</option>
                      <option value="DATABASE">Database</option>
                      <option value="API">API</option>
                      <option value="CONFIG">Config</option>
                    </select>
                  </div>
                </div>
              </div>
              <button
                onClick={() => onDelete(task.id)}
                className="p-1.5 rounded-md text-[var(--fg-muted)] hover:text-[var(--risk-high)] hover:bg-[var(--risk-high-bg)] transition-colors"
                aria-label="Delete task"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function Badge({ label }: { label: string }) {
  const variants: Record<string, { bg: string; color: string; border: string }> = {
    HIGH: { bg: 'var(--risk-high-bg)', color: 'var(--risk-high)', border: 'var(--risk-high-border)' },
    MEDIUM: { bg: 'var(--risk-medium-bg)', color: 'var(--risk-medium)', border: 'var(--risk-medium-border)' },
    LOW: { bg: 'var(--risk-low-bg)', color: 'var(--risk-low)', border: 'var(--risk-low-border)' },
  };
  const v = variants[label];
  return (
    <span style={{
      fontSize: 'var(--text-xs)',
      fontWeight: 600,
      fontFamily: 'var(--font-ui)',
      padding: '1px 8px',
      borderRadius: 'var(--radius-full)',
      border: `1px solid ${v.border}`,
      background: v.bg,
      color: v.color,
    }}>
      {label}
    </span>
  );
}

function groupBorder(priority: string) {
  const map: Record<string, string> = {
    HIGH: 'var(--risk-high)',
    MEDIUM: 'var(--risk-medium)',
    LOW: 'var(--risk-low)',
  };
  return map[priority] || 'var(--border)';
}