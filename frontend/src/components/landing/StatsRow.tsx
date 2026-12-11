import { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';

interface Stat {
  value: number;
  label: string;
  suffix?: string;
}

const STATS: Stat[] = [
  { value: 4, label: 'specialist agents', suffix: '' },
  { value: 3, label: 'review rounds', suffix: '' },
  { value: 15, label: 'turn safety cap', suffix: '' },
];

export function StatsRow() {
  const prefersReducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-100px' });

  useEffect(() => {
    if (isInView && !visible) {
      setVisible(true);
    }
  }, [isInView, visible]);

  return (
    <motion.div
      ref={ref}
      className="flex flex-wrap items-center justify-center gap-8 md:gap-12 max-w-4xl mx-auto"
      style={{ padding: 'var(--space-6) 0' }}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : 20 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.6, ease: 'easeOut' }}
      role="list"
      aria-label="Key statistics"
    >
      {STATS.map((stat, index) => (
        <motion.div
          key={stat.label}
          className="flex flex-col items-center text-center"
          style={{ minWidth: '120px' }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : 20 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.5, delay: index * 0.1, ease: 'easeOut' }}
          role="listitem"
        >
          <motion.span
            className="font-bold tabular-nums"
            style={{
              fontSize: 'var(--text-4xl)',
              fontFamily: 'var(--font-ui)',
              fontWeight: 700,
              background: 'var(--brand-gradient)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
              lineHeight: 1,
            }}
          >
            {visible && !prefersReducedMotion ? (
              <CountUp target={stat.value} duration={1.5} />
            ) : (
              stat.value
            )}
            {stat.suffix}
          </motion.span>
          <span className="mt-1" style={{ fontSize: 'var(--text-sm)', color: 'var(--fg)', fontFamily: 'var(--font-ui)', fontWeight: 500 }}>
            {stat.label}
          </span>
        </motion.div>
      ))}
    </motion.div>
  );
}

function CountUp({ target, duration = 1.5 }: { target: number; duration?: number }) {
  const [count, setCount] = useState(0);
  const startTime = useRef<number>(Date.now());

  useEffect(() => {
    const animate = () => {
      const elapsed = (Date.now() - startTime.current) / 1000;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.floor(eased * target));
      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setCount(target);
      }
    };
    animate();
  }, [target, duration]);

  return <>{count}</>;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return reduced;
}