import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useRunStore } from '../store/runStore';
import type { ReviewIssue } from '@shared/types';

export default function ReviewLoop() {
  const { runId } = useParams<{ runId: string }>();
  const navigate = useNavigate();
  const { currentRun, getRun, reviewIssues, setReviewIssues, loading, error, clearError } = useRunStore();

  const [selectedIssue, setSelectedIssue] = useState<ReviewIssue | null>(null);
  const [showFixedCode, setShowFixedCode] = useState(false);

  useEffect(() => {
    if (runId) {
      clearError();
      getRun(runId);
    }
  }, [runId, getRun, clearError]);

  // Mock review issues for demonstration - in real app, these come from SSE events
  useEffect(() => {
    if (currentRun?.status === 'REVIEWING' || currentRun?.status === 'FIXING') {
      // In real implementation, these would come from the SSE stream
      const mockIssues: ReviewIssue[] = [
        {
          file: 'src/components/TodoList.tsx',
          line: 23,
          problem: 'Missing key prop on list items causing React warning',
          suggestedFix: 'Add unique key prop: <TodoItem key={todo.id} todo={todo} />',
          severity: 'error',
        },
        {
          file: 'src/hooks/useTodos.ts',
          line: 45,
          problem: 'State update uses stale closure in useEffect dependency',
          suggestedFix: 'Add todos to useEffect dependency array or use functional update',
          severity: 'warning',
        },
        {
          file: 'src/api/todos.ts',
          line: 12,
          problem: 'API error handling doesn't distinguish between network and server errors',
          suggestedFix: 'Check error.response for server errors vs error.message for network errors',
          severity: 'info',
        },
      ];
      setReviewIssues(mockIssues);
    }
  }, [currentRun?.status, setReviewIssues]);

  const getSeverityColor = (severity: ReviewIssue['severity']) => {
    switch (severity) {
      case 'error': return 'bg-red-100 text-red-700 border-red-200';
      case 'warning': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'info': return 'bg-blue-100 text-blue-700 border-blue-200';
    }
  };

  const getSeverityIcon = (severity: ReviewIssue['severity']) => {
    switch (severity) {
      case 'error': return '🔴';
      case 'warning': return '🟡';
      case 'info': return '🔵';
    }
  };

  if (!runId) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Review Loop</h1>
        <p className="text-gray-600">
          Reviewer agent has found issues. Developer agent is fixing them. Review rounds: {currentRun?.reviewRounds || 0} / 3
        </p>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-sm" role="alert">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Issues List */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center">
                <span className="mr-2">🔍</span> Issues Found
              </h3>
              <p className="text-sm text-gray-500 mt-1">{reviewIssues.length} issues</p>
            </div>

            <div className="divide-y divide-gray-200 max-h-[600px] overflow-y-auto">
              {reviewIssues.length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                  <svg className="mx-auto h-12 w-12 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  <p className="mt-2">No issues found</p>
                </div>
              ) : (
                reviewIssues.map((issue, index) => (
                  <button
                    key={index}
                    onClick={() => { setSelectedIssue(issue); setShowFixedCode(false); }}
                    className={`w-full p-4 text-left hover:bg-gray-50 transition-colors ${
                      selectedIssue === issue ? 'bg-primary-50 border-l-4 border-primary-500' : ''
                    }`}
                  >
                    <div className="flex items-start space-x-3">
                      <span className="text-xl">{getSeverityIcon(issue.severity)}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className={`text-xs px-2 py-0.5 rounded ${getSeverityColor(issue.severity)}`}>
                            {issue.severity.toUpperCase()}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-mono text-gray-600 truncate">{issue.file}:{issue.line}</p>
                        <p className="mt-1 text-sm text-gray-700 line-clamp-2">{issue.problem}</p>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Issue Detail & Fix */}
        <div className="lg:col-span-2">
          {selectedIssue ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200 bg-gray-50">
                <h3 className="text-lg font-semibold text-gray-900">Issue Detail</h3>
              </div>
              <div className="p-6 space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">File & Location</label>
                  <p className="font-mono text-gray-900">{selectedIssue.file}:{selectedIssue.line}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Problem</label>
                  <p className="text-gray-700 bg-gray-50 p-4 rounded-lg">{selectedIssue.problem}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Suggested Fix</label>
                  <p className="text-gray-700 bg-primary-50 p-4 rounded-lg border border-primary-200">{selectedIssue.suggestedFix}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${getSeverityColor(selectedIssue.severity)}`}>
                    {selectedIssue.severity.toUpperCase()}
                  </span>
                </div>

                <div className="pt-4 border-t border-gray-200">
                  <button
                    onClick={() => setShowFixedCode(true)}
                    className="px-6 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700"
                  >
                    View Fixed Code
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 h-full min-h-[400px] flex items-center justify-center">
              <div className="text-center text-gray-500">
                <svg className="mx-auto h-16 w-16 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
                <p className="mt-4 text-lg">Select an issue to view details</p>
                <p className="mt-1">Click on an issue from the left panel to see the problem and suggested fix</p>
              </div>
            </div>
          )}

          {showFixedCode && selectedIssue && (
            <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden animate-fade-in">
              <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900">Developer Fix</h3>
                <button
                  onClick={() => setShowFixedCode(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="p-6">
                <div className="bg-gray-900 rounded-lg p-4 overflow-x-auto">
                  <pre className="text-gray-100 text-sm font-mono"><code>{`// Fixed: ${selectedIssue.file}
// Issue: ${selectedIssue.problem}
// Fix: ${selectedIssue.suggestedFix}

// ... fixed code would appear here after Developer agent applies the fix ...`}</code></pre>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation */}
      <div className="mt-6 flex justify-between">
        <button
          onClick={() => navigate(`/trace/${runId}`)}
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          ← Back to Trace
        </button>
        {currentRun?.status === 'COMPLETED' && (
          <button
            onClick={() => navigate(`/output/${runId}`)}
            className="px-6 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700"
          >
            View Final Output →
          </button>
        )}
      </div>
    </div>
  );
}