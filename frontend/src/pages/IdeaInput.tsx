import { useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Sparkles, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useRunStore } from '../store/runStore';
import { AnimatedBackground } from '../components/landing/AnimatedBackground';
import { TypewriterPlaceholder } from '../components/landing/TypewriterPlaceholder';
import { AgentPipeline } from '../components/landing/AgentPipeline';
import { LiveTraceStrip } from '../components/landing/LiveTraceStrip';
import { StatsRow } from '../components/landing/StatsRow';

const EXAMPLE_IDEAS = [
  'A todo app with categories, due dates, and drag-and-drop reordering',
  'A markdown note-taking app with live preview and tagging',
  'A simple project management board with columns, cards, and assignments',
  'A habit tracker with streaks, reminders, and statistics dashboard',
  'A recipe organizer with ingredients, steps, and meal planning',
  'A personal finance tracker with budgets, categories, and charts',
];

const TYPEWRITER_EXAMPLES = [
  'A task management app with projects, tasks, due dates, and a Kanban board view...',
  'A markdown note-taking app with live preview, tagging, and full-text search...',
  'A habit tracker with streaks, reminders, statistics, and data export...',
  'A recipe organizer with ingredients, steps, meal planning, and shopping lists...',
];

export default function IdeaInput() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { createRun, loading, error, clearError } = useRunStore();

  const [idea, setIdea] = useState('');
  const [selectedExample, setSelectedExample] = useState('');
  const [isTextareaFocused, setIsTextareaFocused] = useState(false);
  const [typewriterStopped, setTypewriterStopped] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);

  // Stop typewriter when user interacts
  const handleTextareaFocus = useCallback(() => {
    if (!typewriterStopped) {
      setTypewriterStopped(true);
    }
    setIsTextareaFocused(true);
  }, [typewriterStopped]);

  const handleTextareaChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (!typewriterStopped) {
      setTypewriterStopped(true);
    }
    setIdea(e.target.value);
    setSelectedExample('');
  }, [typewriterStopped]);

  const handleExampleClick = useCallback((example: string) => {
    if (!typewriterStopped) {
      setTypewriterStopped(true);
    }
    setSelectedExample(example);
    setIdea('');
    // Animate text into textarea
    if (textareaRef.current) {
      const targetText = example;
      let i = 0;
      const typeChar = () => {
        if (i <= targetText.length) {
          setIdea(targetText.slice(0, i));
          i++;
          requestAnimationFrame(typeChar);
        } else {
          textareaRef.current?.focus();
        }
      };
      typeChar();
    }
  }, [typewriterStopped]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();

    const finalIdea = idea.trim() || selectedExample;
    if (!finalIdea) {
      // Shake animation on empty submit
      submitButtonRef.current?.animate(
        [
          { transform: 'translateX(0)' },
          { transform: 'translateX(-8px)' },
          { transform: 'translateX(8px)' },
          { transform: 'translateX(-8px)' },
          { transform: 'translateX(0)' },
        ],
        { duration: 400, easing: 'ease-out' }
      );
      return;
    }

    try {
      const run = await createRun(finalIdea);
      navigate(`/plan/${run.id}`);
    } catch {
      // Error handled in store
    }
  };

  const hasInput = idea.trim() || selectedExample;

  return (
    <div className="page">
      {/* Animated Background */}
      <AnimatedBackground />

      {/* Main Content */}
      <main className="page-content container" style={{ maxWidth: 'var(--container-lg)' }}>
        <div className="flex flex-col items-center min-h-[calc(100vh-120px)] justify-center">
          {/* Hero Section */}
          <motion.div
            className="w-full max-w-3xl text-center"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Logo / Brand */}
            <motion.div
              className="inline-flex items-center gap-2 mb-6"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1, ease: [0.34, 1.56, 0.64, 1] }}
            >
              <motion.div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{
                  background: 'var(--brand-gradient)',
                  boxShadow: 'var(--shadow-glow-brand)',
                }}
                animate={{ rotate: [0, 0, 360] }}
                transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
              >
                <Sparkles className="w-6 h-6 text-white" />
              </motion.div>
              <span className="font-bold" style={{ fontSize: 'var(--text-xl)', fontFamily: 'var(--font-ui)' }}>
                TeamForge
              </span>
            </motion.div>

            {/* Headline with animated gradient */}
            <motion.h1
              className="mb-4"
              style={{
                fontSize: 'clamp(var(--text-3xl), 5vw, var(--text-5xl))',
                fontWeight: 700,
                lineHeight: 'var(--leading-tight)',
                fontFamily: 'var(--font-ui)',
                letterSpacing: '-0.02em',
              }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              Describe it.{' '}
              <span className="gradient-text-animated">Your AI team builds it.</span>
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              className="mb-10 max-w-2xl mx-auto"
              style={{
                fontSize: 'var(--text-lg)',
                color: 'var(--fg-muted)',
                lineHeight: 'var(--leading-relaxed)',
                fontFamily: 'var(--font-ui)',
              }}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              Share your project idea in plain language. Our AI specialists — Product Manager, Architect, Developer, and Reviewer — will plan, design, code, review, and deliver a working web application.
            </motion.p>
          </motion.div>

          {/* Form Card */}
          <motion.div
            className="w-full max-w-3xl"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
          >
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Textarea with typewriter placeholder */}
              <motion.div
                className="elevated-card p-6"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.5 }}
              >
                <label htmlFor="idea" className="label">
                  Your Idea
                </label>
                <div className="relative">
                  <textarea
                    ref={textareaRef}
                    id="idea"
                    value={idea}
                    onChange={handleTextareaChange}
                    onFocus={handleTextareaFocus}
                    onBlur={() => setIsTextareaFocused(false)}
                    rows={5}
                    className="input resize-none w-full"
                    placeholder={!typewriterStopped && !isTextareaFocused ? '' : 'e.g., A task management app with projects, tasks, due dates, and a Kanban board view...'}
                    disabled={loading}
                    style={{
                      fontFamily: 'var(--font-ui)',
                      fontSize: 'var(--text-base)',
                      lineHeight: 'var(--leading-relaxed)',
                      background: isTextareaFocused ? 'var(--bg-elevated)' : 'var(--bg-subtle)',
                      borderColor: isTextareaFocused ? 'var(--border-focus)' : 'var(--border)',
                      boxShadow: isTextareaFocused ? '0 0 0 3px var(--agent-pm-bg)' : 'none',
                      transition: 'all var(--duration-fast) var(--ease-out)',
                    }}
                    aria-describedby="idea-hint"
                  />
                  {/* Typewriter placeholder overlay */}
                  {!typewriterStopped && !isTextareaFocused && !loading && (
                    <div
                      className="pointer-events-none absolute inset-0 px-4 py-3"
                      style={{
                        fontFamily: 'var(--font-ui)',
                        fontSize: 'var(--text-base)',
                        lineHeight: 'var(--leading-relaxed)',
                        color: 'var(--fg-subtle)',
                        display: 'flex',
                        alignItems: 'flex-start',
                      }}
                      aria-hidden="true"
                    >
                      <TypewriterPlaceholder examples={TYPEWRITER_EXAMPLES} />
                    </div>
                  )}
                </div>
                <p id="idea-hint" className="mt-2 text-xs text-[var(--fg-subtle)]" style={{ fontFamily: 'var(--font-ui)' }}>
                  {idea.length || selectedExample.length}/5000 characters
                </p>
                {error && (
                  <motion.p
                    className="mt-2 text-sm"
                    style={{ color: 'var(--risk-high)', fontFamily: 'var(--font-ui)' }}
                    role="alert"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    {error}
                  </motion.p>
                )}
              </motion.div>

              {/* Example Chips */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.6 }}
              >
                <label className="label">
                  Or try an example:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {EXAMPLE_IDEAS.map((example, index) => (
                    <motion.button
                      key={index}
                      type="button"
                      onClick={() => handleExampleClick(example)}
                      className="elevated-card p-4 text-left w-full"
                      style={{
                        padding: 'var(--space-4)',
                        borderColor: selectedExample === example ? 'var(--agent-pm)' : 'var(--border)',
                        background: selectedExample === example ? 'var(--agent-pm-bg)' : 'var(--bg-elevated)',
                        boxShadow: selectedExample === example ? '0 0 16px var(--agent-pm-glow)' : 'none',
                      }}
                      whileHover={{
                        y: -2,
                        scale: 1.01,
                        borderColor: 'var(--agent-pm)',
                        boxShadow: '0 8px 24px var(--agent-pm-glow)',
                        transition: { duration: 0.2 },
                      }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.2, delay: index * 0.05 }}
                    >
                      <p className="text-sm" style={{ color: selectedExample === example ? 'var(--agent-pm)' : 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>
                        {example}
                      </p>
                      {selectedExample === example && (
                        <motion.div
                          className="mt-3 flex items-center gap-1"
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                        >
                          <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--agent-pm)' }} />
                          <span className="text-xs font-medium" style={{ color: 'var(--agent-pm)' }}>Selected</span>
                        </motion.div>
                      )}
                    </motion.button>
                  ))}
                </div>
              </motion.div>

              {/* Submit Button */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.7 }}
              >
                <motion.button
                  ref={submitButtonRef}
                  type="submit"
                  disabled={loading}
                  className={`btn btn-primary w-full py-4 ${hasInput ? 'btn-has-input' : ''}`}
                  style={{
                    fontSize: 'var(--text-base)',
                    padding: 'var(--space-4) var(--space-8)',
                    opacity: hasInput ? 1 : 0.5,
                    cursor: hasInput ? 'pointer' : 'not-allowed',
                  }}
                  whileHover={hasInput ? { y: -1, scale: [1, 1.01, 1] } : {}}
                  whileTap={hasInput ? { scale: 0.98 } : {}}
                  aria-busy={loading}
                >
                  <AnimatePresence mode="wait">
                    {loading ? (
                      <motion.div
                        key="loading"
                        className="flex items-center justify-center gap-2"
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                      >
                        <motion.span
                          className="animate-spin"
                          style={{ width: '20px', height: '20px', borderWidth: '2px' }}
                        >
                          <Loader2 className="w-5 h-5" />
                        </motion.span>
                        <span>Creating project...</span>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="default"
                        className="flex items-center justify-center gap-2"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 10 }}
                      >
                        <span>Start Building</span>
                        <motion.div
                          className="relative overflow-hidden"
                          style={{ width: '20px', height: '20px' }}
                        >
                          <ArrowRight className="w-5 h-5" />
                          <motion.div
                            className="absolute inset-0"
                            style={{
                              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent)',
                              transform: 'translateX(-100%)',
                            }}
                            animate={{ transform: ['translateX(-100%)', 'translateX(100%)'] }}
                            transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                          />
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.button>
              </motion.div>
            </form>
          </motion.div>

          {/* Agent Pipeline Animation */}
          <motion.div
            className="w-full max-w-4xl mt-12"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.8 }}
          >
            <AgentPipeline />
          </motion.div>

          {/* Live Trace Strip */}
          <motion.div
            className="w-full max-w-4xl mt-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 1.0 }}
          >
            <LiveTraceStrip />
          </motion.div>

          {/* Stats Row */}
          <motion.div
            className="w-full mt-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 1.2 }}
          >
            <StatsRow />
          </motion.div>
        </div>
      </main>

      {/* Footer */}
      <footer className="page-footer container" style={{ maxWidth: 'var(--container-lg)' }}>
        <div className="flex items-center justify-center gap-4 text-sm" style={{ color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)' }}>
          <span>Signed in as</span>
          <span className="font-medium" style={{ color: 'var(--fg)' }}>{user?.email}</span>
          <span style={{ color: 'var(--border-strong)' }}>•</span>
          <span>Press <kbd style={{ padding: '2px 6px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-hover)', border: '1px solid var(--border)', fontFamily: 'var(--font-mono)' }}>Enter</kbd> to submit</span>
        </div>
      </footer>
    </div>
  );
}