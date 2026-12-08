import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useRunStore } from '../store/runStore';
import type { WorkspaceTree, WorkspaceFile } from '@shared/types';
import { api } from '../services/api';

export default function FinalOutput() {
  const { runId } = useParams<{ runId: string }>();
  const navigate = useNavigate();
  const { currentRun, getRun, fileTree, selectedFile, setSelectedFile, setFileTree, loading, error, clearError } = useRunStore();

  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (runId) {
      clearError();
      getRun(runId).then(async (run) => {
        if (run.workspacePath) {
          try {
            const { data } = await api.get(`/runs/${runId}/workspace/tree`);
            setFileTree(data.tree);
          } catch {
            // Ignore errors
          }
        }
      });
    }
  }, [runId, getRun, clearError, setFileTree]);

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
      alert('Failed to download zip file');
    } finally {
      setDownloading(false);
    }
  };

  const handleViewFile = async (file: WorkspaceTree) => {
    if (file.type === 'file') {
      try {
        const { data } = await api.get(`/runs/${runId}/workspace/file`, {
          params: { path: file.path },
        });
        setSelectedFile({ path: file.path, content: data.content, size: data.size });
      } catch (err) {
        console.error('Failed to load file:', err);
      }
    }
  };

  const renderFileTree = (nodes: WorkspaceTree[], depth = 0): React.ReactNode => (
    <ul className="space-y-1">
      {nodes.map((node) => (
        <li key={node.path}>
          {node.type === 'folder' ? (
            <div className="flex items-center space-x-2">
              <span className="text-gray-500">📁</span>
              <span className="font-medium text-gray-900">{node.name}</span>
              {node.children && (
                <div className="ml-4 border-l border-gray-200 pl-2">
                  {renderFileTree(node.children, depth + 1)}
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => handleViewFile(node)}
              className={`w-full flex items-center space-x-2 px-2 py-1 rounded text-sm transition-colors ${
                selectedFile?.path === node.path
                  ? 'bg-primary-50 text-primary-700'
                  : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              <span className="text-gray-500">📄</span>
              <span className="font-mono truncate">{node.name}</span>
              {node.size && (
                <span className="text-xs text-gray-400 ml-auto">{(node.size / 1024).toFixed(1)} KB</span>
              )}
            </button>
          )}
        </li>
      ))}
    </ul>
  );

  if (!runId) {
    return <div className="text-center py-12">Loading...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Project Complete</h1>
          <p className="text-gray-600">
            Your AI software team has delivered the project. Review the files and download the zip.
          </p>
        </div>
        <button
          onClick={handleDownloadZip}
          disabled={downloading}
          className="px-6 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700 disabled:opacity-50 flex items-center space-x-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          <span>{downloading ? 'Downloading...' : 'Download ZIP'}</span>
        </button>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-sm" role="alert">
          {error}
        </div>
      )}

      {/* Summary */}
      <div className="mb-8 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Summary</h2>
        <div className="prose max-w-none text-gray-700">
          {currentRun?.summary ? (
            <div className="whitespace-pre-wrap">{currentRun.summary}</div>
          ) : (
            <p className="text-gray-500">No summary available.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* File Tree */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden h-full">
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <h3 className="text-lg font-semibold text-gray-900">File Tree</h3>
            </div>
            <div className="p-4 overflow-y-auto max-h-[600px]">
              {fileTree ? (
                renderFileTree([fileTree])
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <svg className="mx-auto h-12 w-12 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                  </svg>
                  <p className="mt-2">No files generated yet</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Code Viewer */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden h-full">
            {selectedFile ? (
              <>
                <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="text-gray-500">📄</span>
                    <span className="font-mono text-gray-900">{selectedFile.path}</span>
                    <span className="text-xs text-gray-500">({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                  </div>
                </div>
                <div className="h-[500px] overflow-auto p-4">
                  <pre className="text-sm font-mono text-gray-900 bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto">
                    <code>{selectedFile.content}</code>
                  </pre>
                </div>
              </>
            ) : (
              <div className="h-[500px] flex items-center justify-center">
                <div className="text-center text-gray-500">
                  <svg className="mx-auto h-16 w-16 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                  <p className="mt-4 text-lg">Select a file to view its contents</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unresolved Issues */}
      {(currentRun as any)?.unresolvedIssues && (currentRun as any).unresolvedIssues.length > 0 && (
        <div className="mt-8 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4 flex items-center">
            <span className="mr-2 text-amber-500">⚠️</span> What Still Needs Attention
          </h2>
          <ul className="space-y-3">
            {((currentRun as any).unresolvedIssues as any[]).map((issue, index) => (
              <li key={index} className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex items-start space-x-3">
                  <span className="text-amber-500">⚠️</span>
                  <div className="flex-1">
                    <p className="font-medium text-amber-800">{issue.file}:{issue.line}</p>
                    <p className="text-amber-700 mt-1">{issue.problem}</p>
                    <p className="text-sm text-amber-600 mt-1">Suggested: {issue.suggestedFix}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Navigation */}
      <div className="mt-8 flex justify-between">
        <button
          onClick={() => navigate('/')}
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          ← New Project
        </button>
        <button
          onClick={() => navigate('/history')}
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          View History
        </button>
      </div>
    </div>
  );
}