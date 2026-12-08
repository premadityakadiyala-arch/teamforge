import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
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

  // Also check currentRun from store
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
    // In a real app, this would send a rejection to the backend
    // For now, just go back to idea input
    navigate('/');
  };

  const updateRequirement = (id: string, field: keyof Requirement, value: any) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      requirements: editedPlan.requirements.map((r: Requirement) =>
        r.id === id ? { ...r, [field]: value } : r
      ),
    });
  };

  const updateFeature = (id: string, field: keyof Feature, value: any) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      features: editedPlan.features.map((f: Feature) =>
        f.id === id ? { ...f, [field]: value } : f
      ),
    });
  };

  const updateTask = (id: string, field: keyof Task, value: any) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      tasks: editedPlan.tasks.map((t: Task) =>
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
      requirements: editedPlan.requirements.filter((r: Requirement) => r.id !== id),
    });
  };

  const deleteFeature = (id: string) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      features: editedPlan.features.filter((f: Feature) => f.id !== id),
    });
  };

  const deleteTask = (id: string) => {
    if (!editedPlan) return;
    setEditedPlan({
      ...editedPlan,
      tasks: editedPlan.tasks.filter((t: Task) => t.id !== id),
    });
  };

  if (!editedPlan) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Review & Approve Plan</h1>
        <p className="text-gray-600">
          The Product Manager has created a plan based on your idea. Review and edit it below,
          then approve to start the Architect, Developer, and Reviewer agents.
        </p>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-sm" role="alert">
          {error}
        </div>
      )}

      <div className="border border-gray-200 rounded-lg overflow-hidden">
        {/* Tabs */}
        <div className="flex border-b border-gray-200 bg-gray-50">
          {[
            { id: 'requirements', label: 'Requirements', count: editedPlan.requirements.length },
            { id: 'features', label: 'Features', count: editedPlan.features.length },
            { id: 'tasks', label: 'Tasks', count: editedPlan.tasks.length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-primary-500 text-primary-600 bg-white'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'
              }`}
            >
              {tab.label} <span className="ml-2 px-2 py-0.5 text-xs bg-gray-200 rounded-full">{tab.count}</span>
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === 'requirements' && (
            <RequirementEditor
              requirements={editedPlan.requirements}
              onUpdate={updateRequirement}
              onAdd={addRequirement}
              onDelete={deleteRequirement}
            />
          )}

          {activeTab === 'features' && (
            <FeatureEditor
              features={editedPlan.features}
              requirements={editedPlan.requirements}
              onUpdate={updateFeature}
              onAdd={addFeature}
              onDelete={deleteFeature}
            />
          )}

          {activeTab === 'tasks' && (
            <TaskEditor
              tasks={editedPlan.tasks}
              features={editedPlan.features}
              onUpdate={updateTask}
              onAdd={addTask}
              onDelete={deleteTask}
            />
          )}
        </div>

        {/* Actions */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-end space-x-4">
          <button
            onClick={handleReject}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Reject & Restart
          </button>
          <button
            onClick={handleApprove}
            disabled={loading}
            className="px-6 py-2 text-sm font-medium text-white bg-primary-600 border border-transparent rounded-md hover:bg-primary-700 disabled:opacity-50"
          >
            {loading ? 'Approving...' : 'Approve & Start Agents'}
          </button>
        </div>
      </div>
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
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-medium text-gray-900">Requirements</h3>
        <button onClick={onAdd} className="text-sm text-primary-600 hover:text-primary-700">
          + Add Requirement
        </button>
      </div>
      {requirements.length === 0 && (
        <p className="text-gray-500 text-center py-8">No requirements yet. Click "Add Requirement" to start.</p>
      )}
      {requirements.map((req) => (
        <div key={req.id} className="border border-gray-200 rounded-lg p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={req.description}
                onChange={(e) => onUpdate(req.id, 'description', e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <button
              onClick={() => onDelete(req.id)}
              className="ml-4 text-red-500 hover:text-red-700 p-1"
              aria-label="Delete requirement"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v10m4-10v10m-10-10h14" />
              </svg>
            </button>
          </div>
          <div className="flex items-center space-x-4">
            <label className="text-sm text-gray-700">Priority:</label>
            <select
              value={req.priority}
              onChange={(e) => onUpdate(req.id, 'priority', e.target.value)}
              className="px-3 py-1 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <span className="text-xs text-gray-500 font-mono">{req.id}</span>
          </div>
        </div>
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
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-medium text-gray-900">Features</h3>
        <button onClick={onAdd} className="text-sm text-primary-600 hover:text-primary-700">
          + Add Feature
        </button>
      </div>
      {features.length === 0 && (
        <p className="text-gray-500 text-center py-8">No features yet. Click "Add Feature" to start.</p>
      )}
      {features.map((feature) => (
        <div key={feature.id} className="border border-gray-200 rounded-lg p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex-1 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input
                  value={feature.name}
                  onChange={(e) => onUpdate(feature.id, 'name', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={feature.description}
                  onChange={(e) => onUpdate(feature.id, 'description', e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Linked Requirements</label>
                <div className="flex flex-wrap gap-2">
                  {requirements.map((req) => (
                    <label key={req.id} className="inline-flex items-center">
                      <input
                        type="checkbox"
                        checked={feature.requirements.includes(req.id)}
                        onChange={(e) => {
                          const newReqs = e.target.checked
                            ? [...feature.requirements, req.id]
                            : feature.requirements.filter((r: string) => r !== req.id);
                          onUpdate(feature.id, 'requirements', newReqs);
                        }}
                        className="mr-2 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-sm text-gray-700">{req.description.slice(0, 50)}...</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <button
              onClick={() => onDelete(feature.id)}
              className="ml-4 text-red-500 hover:text-red-700 p-1"
              aria-label="Delete feature"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v10m4-10v10m-10-10h14" />
              </svg>
            </button>
          </div>
          <span className="text-xs text-gray-500 font-mono">{feature.id}</span>
        </div>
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
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-medium text-gray-900">Tasks</h3>
        <button onClick={onAdd} className="text-sm text-primary-600 hover:text-primary-700">
          + Add Task
        </button>
      </div>
      {tasks.length === 0 && (
        <p className="text-gray-500 text-center py-8">No tasks yet. Click "Add Task" to start.</p>
      )}
      {tasks.map((task) => (
        <div key={task.id} className="border border-gray-200 rounded-lg p-4 space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex-1 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  value={task.title}
                  onChange={(e) => onUpdate(task.id, 'title', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={task.description}
                  onChange={(e) => onUpdate(task.id, 'description', e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Feature</label>
                  <select
                    value={task.featureId}
                    onChange={(e) => onUpdate(task.id, 'featureId', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {features.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                  <select
                    value={task.type}
                    onChange={(e) => onUpdate(task.id, 'type', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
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
              className="ml-4 text-red-500 hover:text-red-700 p-1"
              aria-label="Delete task"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v10m4-10v10m-10-10h14" />
              </svg>
            </button>
          </div>
          <span className="text-xs text-gray-500 font-mono">{task.id}</span>
        </div>
      ))}
    </div>
  );
}