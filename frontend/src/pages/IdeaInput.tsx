import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useRunStore } from '../store/runStore';

const EXAMPLE_IDEAS = [
  'A todo app with categories, due dates, and drag-and-drop reordering',
  'A markdown note-taking app with live preview and tagging',
  'A simple project management board with columns, cards, and assignments',
  'A habit tracker with streaks, reminders, and statistics dashboard',
  'A recipe organizer with ingredients, steps, and meal planning',
  'A personal finance tracker with budgets, categories, and charts',
];

export default function IdeaInput() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { createRun, loading, error, clearError } = useRunStore();
  const [idea, setIdea] = useState('');
  const [selectedExample, setSelectedExample] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();

    const finalIdea = idea.trim() || selectedExample;
    if (!finalIdea) {
      alert('Please enter an idea or select an example');
      return;
    }

    try {
      const run = await createRun(finalIdea);
      navigate(`/plan/${run.id}`);
    } catch {
      // Error handled in store
    }
  };

  const handleExampleClick = (example: string) => {
    setSelectedExample(example);
    setIdea(''); // Clear custom input when selecting example
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          What do you want to build?
        </h1>
        <p className="text-lg text-gray-600">
          Describe your project idea in plain language. Our AI team will plan, design,
          code, review, and deliver a working web application.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div>
          <label htmlFor="idea" className="block text-sm font-medium text-gray-700 mb-2">
            Your Idea
          </label>
          <textarea
            id="idea"
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            rows={6}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
            placeholder="e.g., A task management app with projects, tasks, due dates, and a Kanban board view..."
            disabled={loading}
          />
          {error && (
            <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-3">
            Or try an example:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {EXAMPLE_IDEAS.map((example, index) => (
              <button
                key={index}
                type="button"
                onClick={() => handleExampleClick(example)}
                className={`p-4 text-left border rounded-lg transition-all ${
                  selectedExample === example
                    ? 'border-primary-500 bg-primary-50 ring-2 ring-primary-200'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                }`}
              >
                <p className="text-sm text-gray-700">{example}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-gray-200">
          <button
            type="submit"
            disabled={loading || (!idea.trim() && !selectedExample)}
            className="w-full py-3 px-6 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? (
              <span className="flex items-center justify-center">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Creating project...
              </span>
            ) : (
              'Start Building'
            )}
          </button>
        </div>
      </form>

      <div className="mt-12 text-center">
        <p className="text-sm text-gray-500">
          Signed in as <span className="font-medium">{user?.email}</span>
        </p>
      </div>
    </div>
  );
}