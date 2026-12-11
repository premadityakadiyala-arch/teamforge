import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

interface TraceEvent {
  id: number;
  agent: string;
  color: string;
  glowColor: string;
  message: string;
  timestamp: string;
}

const MOCK_EVENTS: Omit<TraceEvent, 'id' | 'timestamp'>[] = [
  { agent: 'PM', color: 'var(--agent-pm)', glowColor: 'var(--agent-pm-glow)', message: 'drafted 6 requirements from idea' },
  { agent: 'Architect', color: 'var(--agent-architect)', glowColor: 'var(--agent-architect-glow)', message: 'chose React + Express + SQLite stack' },
  { agent: 'Developer', color: 'var(--agent-developer)', glowColor: 'var(--agent-developer-glow)', message: 'wrote App.tsx with routing & auth' },
  { agent: 'Reviewer', color: 'var(--agent-reviewer)', glowColor: 'var(--agent-reviewer-glow)', message: 'found 2 issues: error handling, types' },
  { agent: 'Developer', color: 'var(--agent-developer)', glowColor: 'var(--agent-developer-glow)', message: 'fixed error handling in api/todos.ts' },
  { agent: 'Developer', color: 'var(--agent-developer)', glowColor: 'var(--agent-developer-glow)', message: 'added strict types to hooks' },
  { agent: 'Reviewer', color: 'var(--agent-reviewer)', glowColor: 'var(--agent-reviewer-glow)', message: 'approved — all checks passing' },
  { agent: 'PM', color: 'var(--agent-pm)', glowColor: 'var(--agent-pm-glow)', message: 'finalized 23 tasks for sprint' },
  { agent: 'Architect', color: 'var(--agent-architect)', glowColor: 'var(--agent-architect-glow)', message: 'designed database schema for todos' },
  { agent: 'Developer', color: 'var(--agent-developer)', glowColor: 'var(--agent-developer-glow)', message: 'implemented Kanban drag-and-drop' },
];

export function LiveTraceStrip() {
  const prefersReducedMotion = useReducedMotion();
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const eventIdRef = useRef(0);
  const intervalRef = useRef<number>();

  useEffect(() => {
    if (prefersReducedMotion) return;

    // Initial seed with a few events
    const seedEvents = MOCK_EVENTS.slice(0, 3).map((e, i) => ({
      ...e,
      id: eventIdRef.current++,
      timestamp: new Date(Date.now() - (2 - i) * 90000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    }));
    setEvents(seedEvents);

    // Add new event every ~1.5s
    intervalRef.current = window.setInterval(() => {
      const template = MOCK_EVENTS[eventIdRef.current % MOCK_EVENTS.length];
      const newEvent: TraceEvent = {
        ...template,
        id: eventIdRef.current++,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      };

      setEvents((prev) => {
        const next = [...prev, newEvent];
        // Keep max 6 events visible
        if (next.length > 6) next.shift();
        return next;
      });
    }, 1500);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion || events.length === 0) {
    return (
      <div className="glass-panel p-4 max-w-4xl mx-auto" style={{ minHeight: '120px' }} aria-label="Live trace preview">
        <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)] mb-3">
          <span style={{ color: 'var(--agent-pm)' }}>●</span> Live trace preview
        </div>
        <div className="space-y-2 font-mono text-sm" style={{ color: 'var(--fg)' }}>
          {MOCK_EVENTS.slice(0, 4).map((e, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="shrink-0" style={{ color: 'var(--fg-muted)' }}>{new Date(Date.now() - (3 - i) * 30000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              <span style={{ color: e.color }}>{e.agent}</span>
              <span>{e.message}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="glass-panel p-4 max-w-4xl mx-auto" style={{ minHeight: '140px' }} aria-label="Live trace preview" role="log" aria-live="polite">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-xs text-[var(--fg-muted)]">
          <span style={{ color: 'var(--agent-pm)' }}>●</span>
          <span>Live trace preview</span>
          <span className="px-1.5 py-0.5 rounded-full" style={{
            background: 'var(--risk-low-bg)',
            color: 'var(--risk-low)',
            border: '1px solid var(--risk-low-border)',
            fontSize: 'var(--text-xs)',
            fontWeight: 600,
          }}>
            SIMULATED
          </span>
        </div>
      </div>

      <AnimatePresence mode="popLayout">
        {events.map((event: TraceEvent) => (
          <motion.div
            key={event.id}
            initial={{ opacity: 0, x: 20, height: 0 }}
            animate={{ opacity: 1, x: 0, height: 'auto' }}
            exit={{ opacity: 0, x: -20, height: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: 'easeOut' }}
            className="flex items-start gap-3 px-2 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors"
            style={{
              borderLeft: `3px solid ${event.color}`,
              background: event.glowColor.replace('0.4', '0.05'),
            }}
          >
            <span className="shrink-0 font-mono text-xs" style={{ minWidth: '70px', color: 'var(--fg-muted)' }}>
              {event.timestamp}
            </span>
            <span className="shrink-0 font-medium text-xs" style={{ color: event.color, minWidth: '60px' }}>
              {event.agent}
            </span>
            <span className="text-sm font-mono" style={{ color: 'var(--fg)', fontSize: 'var(--text-sm)' }}>
              {event.message}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}