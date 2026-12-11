import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface AgentNode {
  id: string;
  label: string;
  shortLabel: string;
  status: string;
  color: string;
  glowColor: string;
  bgColor: string;
  borderColor: string;
}

const AGENTS: AgentNode[] = [
  {
    id: 'pm',
    label: 'Product Manager',
    shortLabel: 'PM',
    status: 'Planning...',
    color: 'var(--agent-pm)',
    glowColor: 'var(--agent-pm-glow)',
    bgColor: 'var(--agent-pm-bg)',
    borderColor: 'var(--agent-pm-border)',
  },
  {
    id: 'architect',
    label: 'Architect',
    shortLabel: 'Arch',
    status: 'Designing...',
    color: 'var(--agent-architect)',
    glowColor: 'var(--agent-architect-glow)',
    bgColor: 'var(--agent-architect-bg)',
    borderColor: 'var(--agent-architect-border)',
  },
  {
    id: 'developer',
    label: 'Developer',
    shortLabel: 'Dev',
    status: 'Coding...',
    color: 'var(--agent-developer)',
    glowColor: 'var(--agent-developer-glow)',
    bgColor: 'var(--agent-developer-bg)',
    borderColor: 'var(--agent-developer-border)',
  },
  {
    id: 'reviewer',
    label: 'Reviewer',
    shortLabel: 'Rev',
    status: 'Reviewing...',
    color: 'var(--agent-reviewer)',
    glowColor: 'var(--agent-reviewer-glow)',
    bgColor: 'var(--agent-reviewer-bg)',
    borderColor: 'var(--agent-reviewer-border)',
  },
];

const STATUS_LABELS: Record<string, string> = {
  pm: 'Planning...',
  architect: 'Designing...',
  developer: 'Coding...',
  reviewer: 'Reviewing...',
};

const FIX_LABEL = 'fixes →';

const CONNECTOR_INACTIVE = 'var(--border)';
const CONNECTOR_ACTIVE_TO = 'var(--agent-pm)';

export function AgentPipeline() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [showFixArrow, setShowFixArrow] = useState(false);
  const [fixProgress, setFixProgress] = useState(0);
  const intervalRef = useRef<number>();
  const containerRef = useRef<HTMLDivElement>(null);
  const isVisibleRef = useRef(true);

  // Pause when tab hidden
  useEffect(() => {
    const handleVisibilityChange = () => {
      isVisibleRef.current = !document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Main animation loop
  useEffect(() => {
    if (prefersReducedMotion) return;

    const runCycle = () => {
      if (!isVisibleRef.current) return;

      // Step through agents: 0 -> 1 -> 2 -> 3
      const cycle = async () => {
        for (let i = 0; i < AGENTS.length; i++) {
          if (!isVisibleRef.current) return;
          setActiveIndex(i);
          await new Promise((r) => setTimeout(r, 1200));
        }

        // Show fix arrow from Reviewer (3) back to Developer (2)
        if (!isVisibleRef.current) return;
        setShowFixArrow(true);
        setFixProgress(0);

        // Animate fix arrow progress
        const steps = 20;
        for (let step = 0; step <= steps; step++) {
          if (!isVisibleRef.current) return;
          setFixProgress(step / steps);
          await new Promise((r) => setTimeout(r, 30));
        }

        if (!isVisibleRef.current) return;
        await new Promise((r) => setTimeout(r, 500));
        setShowFixArrow(false);
        setFixProgress(0);
      };

      cycle();
    };

    // Start after a brief delay
    const initialTimeout = setTimeout(runCycle, 1000);
    intervalRef.current = window.setInterval(runCycle, 7000);

    return () => {
      clearTimeout(initialTimeout);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [prefersReducedMotion]);

  // Reset on reduced motion change
  useEffect(() => {
    if (prefersReducedMotion) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      setActiveIndex(0);
      setShowFixArrow(false);
    }
  }, [prefersReducedMotion]);

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  return (
    <div
      ref={containerRef}
      className="w-full max-w-4xl mx-auto"
      style={{
        display: isMobile ? 'flex' : 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: isMobile ? 'var(--space-4)' : 'var(--space-2)',
        padding: 'var(--space-4)',
      }}
      role="region"
      aria-label="AI agent pipeline animation"
    >
      {AGENTS.map((agent, index) => {
        const isActive = index === activeIndex;

        return (
          <div
            key={agent.id}
            className="flex flex-col items-center"
            style={{
              flex: isMobile ? 0 : 1,
              minWidth: isMobile ? '100%' : undefined,
            }}
          >
            {/* Connection line (except last) */}
            {index < AGENTS.length - 1 && !isMobile && (
              <motion.div
                className="w-full h-0.5"
                style={{
                  background: `linear-gradient(90deg, ${CONNECTOR_INACTIVE} 50%, ${CONNECTOR_ACTIVE_TO} 50%)`,
                  backgroundSize: '200% 100%',
                  position: 'relative',
                  top: '-8px',
                  marginBottom: 'var(--space-2)',
                  zIndex: 0,
                }}
                animate={{ backgroundPosition: isActive ? '100% 0' : '0% 0' }}
                transition={{ duration: 1.2, ease: 'easeInOut' }}
                aria-hidden="true"
              />
            )}

            {/* Vertical connection on mobile */}
            {index < AGENTS.length - 1 && isMobile && (
              <motion.div
                className="w-0.5 flex-1"
                style={{
                  background: `linear-gradient(180deg, ${CONNECTOR_INACTIVE} 50%, ${CONNECTOR_ACTIVE_TO} 50%)`,
                  backgroundSize: '100% 200%',
                  position: 'relative',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  marginBottom: 'var(--space-2)',
                  zIndex: 0,
                }}
                animate={{ backgroundPosition: isActive ? '0 100%' : '0 0%' }}
                transition={{ duration: 1.2, ease: 'easeInOut' }}
                aria-hidden="true"
              />
            )}

            {/* Agent Node */}
            <motion.div
              className="relative flex flex-col items-center"
              style={{ zIndex: 1 }}
            >
              {/* Outer glow ring when active */}
              <motion.div
                className="absolute -inset-2 rounded-full"
                style={{
                  background: isActive ? agent.glowColor : 'transparent',
                  filter: 'blur(8px)',
                  opacity: isActive ? 0.6 : 0,
                  pointerEvents: 'none',
                  zIndex: -1,
                }}
                animate={{ opacity: isActive ? 0.6 : 0, scale: isActive ? 1.1 : 1 }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
                aria-hidden="true"
              />

              {/* Node circle */}
              <motion.div
                className="flex items-center justify-center rounded-full"
                style={{
                  width: '64px',
                  height: '64px',
                  background: isActive ? agent.color : 'var(--bg-elevated)',
                  border: `2px solid ${isActive ? agent.color : agent.borderColor}`,
                  boxShadow: isActive
                    ? `0 0 24px ${agent.glowColor}, 0 0 48px ${agent.glowColor}`
                    : `0 0 0 1px ${agent.borderColor}`,
                  transition: 'all 0.3s ease-out',
                }}
                animate={{
                  scale: isActive ? 1.1 : 1,
                  boxShadow: isActive
                    ? `0 0 24px ${agent.glowColor}, 0 0 48px ${agent.glowColor}`
                    : `0 0 0 1px ${agent.borderColor}`,
                }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
              >
                <span
                  className="font-semibold text-sm"
                  style={{
                    color: isActive ? 'var(--fg-inverse)' : agent.color,
                    fontFamily: 'var(--font-ui)',
                  }}
                >
                  {agent.shortLabel}
                </span>
              </motion.div>

              {/* Status label */}
              <motion.div
                className="mt-2 text-center"
                style={{
                  minHeight: '20px',
                  fontSize: 'var(--text-xs)',
                  fontFamily: 'var(--font-ui)',
                }}
              >
                <motion.span
                  key={isActive ? 'active' : 'idle'}
                  style={{
                    color: isActive ? agent.color : 'var(--fg)',
                    fontWeight: isActive ? 600 : 500,
                  }}
                  animate={{ opacity: [0, 1, 0], y: [4, 0, -4] }}
                  transition={{ duration: 1.2, ease: 'easeInOut' }}
                >
                  {isActive ? STATUS_LABELS[agent.id] : agent.label}
                </motion.span>
              </motion.div>
            </motion.div>

            {/* Fix arrow from Reviewer to Developer */}
            {index === 3 && showFixArrow && !isMobile && (
              <motion.div
                className="absolute"
                style={{
                  top: '50%',
                  left: '50%',
                  width: 'calc(100% + 32px)',
                  height: '1px',
                  zIndex: 2,
                  pointerEvents: 'none',
                }}
              >
                <motion.svg
                  viewBox="0 0 200 60"
                  style={{ width: '100%', height: '60px', position: 'absolute', top: '-30px', left: '-16px' }}
                >
                  <motion.path
                    d="M10,30 Q100,10 190,30"
                    stroke={AGENTS[3].color}
                    strokeWidth={2.5}
                    fill="none"
                    strokeDasharray={200}
                    strokeDashoffset={200 * (1 - fixProgress)}
                    style={{
                      filter: `drop-shadow(0 0 4px ${AGENTS[3].glowColor})`,
                    }}
                    animate={{ strokeDashoffset: 200 * (1 - fixProgress) }}
                    transition={{ duration: 0.6, ease: 'easeInOut' }}
                  />
                  <motion.polygon
                    points="190,30 180,25 180,35"
                    fill={AGENTS[3].color}
                    style={{
                      opacity: fixProgress > 0.8 ? 1 : 0,
                      filter: `drop-shadow(0 0 4px ${AGENTS[3].glowColor})`,
                    }}
                    animate={{ opacity: fixProgress > 0.8 ? 1 : 0 }}
                    transition={{ delay: 0.6 }}
                  />
                  <motion.text
                    x="100"
                    y="12"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="var(--font-ui)"
                    fill={AGENTS[3].color}
                    style={{ opacity: fixProgress > 0.5 ? 1 : 0 }}
                    animate={{ opacity: fixProgress > 0.5 ? 1 : 0 }}
                    transition={{ delay: 0.3 }}
                  >
                    {FIX_LABEL}
                  </motion.text>
                </motion.svg>
              </motion.div>
            )}

            {/* Mobile fix arrow */}
            {index === 3 && showFixArrow && isMobile && (
              <motion.div
                className="w-full flex justify-center"
                style={{ marginTop: 'var(--space-2)', zIndex: 2 }}
              >
                <motion.div
                  className="flex items-center gap-2"
                  style={{ color: AGENTS[3].color }}
                  animate={{ opacity: [0, 1], x: [-10, 0] }}
                  transition={{ delay: 0.3 }}
                >
                  <motion.span
                    style={{
                      display: 'inline-block',
                      width: '40px',
                      height: '2px',
                      background: `linear-gradient(90deg, ${AGENTS[3].color}, transparent)`,
                    }}
                    animate={{ width: ['0px', '40px'] }}
                    transition={{ duration: 0.6 }}
                  />
                  <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, fontFamily: 'var(--font-ui)' }}>
                    {FIX_LABEL}
                  </span>
                  <motion.span
                    style={{
                      display: 'inline-block',
                      width: '40px',
                      height: '2px',
                      background: `linear-gradient(270deg, ${AGENTS[3].color}, transparent)`,
                    }}
                    animate={{ width: ['0px', '40px'] }}
                    transition={{ duration: 0.6 }}
                  />
                </motion.div>
              </motion.div>
            )}
          </div>
        );
      })}
    </div>
  );
}