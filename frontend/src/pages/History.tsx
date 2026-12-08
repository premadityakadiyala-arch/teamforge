import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRunStore } from '../store/runStore';
import type { Run, RunStatus } from '@shared/types';
import { formatDistanceToNow } from 'date-fns';

const STATUS_COLORS: Record<RunStatus, string> = {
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

const STATUS_ICONS: Record<RunStatus, string> = {
  PENDING: '⏳',
  PLANNING: '📋',
  ARCHITECTING: '🏗️',
  DEVELOPING: '💻',
  REVIEWING: '🔍',
  FIXING: '🔨',
  COMPLETED: '✅',
  FAILED: '❌',
  STOPPED: '⏹️',
};

export default function History() {
  const navigate = useNavigate();
  const { runs, fetchRuns, loading, error, getRun } = useRunStore();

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

  const truncateIdea = (idea: string, maxLength = 80) => {
    if (idea.length <= maxLength) return idea;
    return idea.slice(0, maxLength) + '...';
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Project History</h1>
        <p className="text-gray-600">View and rerun your previous projects</p>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-sm" role="alert">
          {error}
        </div>
      )}

      {loading && runs.length === 0 ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
        </div>
      ) : runs.length === 0 ? (
        <div className="text-center py-16">
          <svg className="mx-auto h-16 w-16 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
          <h3 className="mt-4 text-lg font-medium text-gray-900">No projects yet</h3>
          <p className="mt-2 text-gray-500">Start your first project to see it here</p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition-colors"
          >
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Create New Project
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Project</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Turns</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Reviews</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {runs.map((run) => (
                <tr key={run.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-3">
                      <span className="text-2xl">{STATUS_ICONS[run.status]}</span>
                      <div>
                        <p className="text-sm font-medium text-gray-900 truncate max-w-xs">
                          {truncateIdea(run.idea)}
                        </p>
                        <p className="text-xs text-gray-500 font-mono">{run.id.slice(0, 12)}...</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 py-1 text-xs font-medium rounded-full ${STATUS_COLORS[run.status]}`}>
                      {run.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                    {run.currentTurn} / 15
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                    {run.reviewRounds} / 3
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {formatDate(run.createdAt)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                    <button
                      onClick={() => handleView(run.id)}
                      className="text-primary-600 hover:text-primary-900"
                    >
                      View
                    </button>
                    {['COMPLETED', 'FAILED', 'STOPPED'].includes(run.status) && (
                      <button
                        onClick={() => handleRerun(run)}
                        className="text-gray-600 hover:text-gray-900"
                      >
                        Rerun
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}