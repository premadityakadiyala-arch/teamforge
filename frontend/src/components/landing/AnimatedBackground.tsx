import { useEffect, useRef, useState } from 'react';

/**
 * Subtle animated dark gradient mesh + radial glow following cursor
 * Respects prefers-reduced-motion
 */
export function AnimatedBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>();
  const mousePos = useRef({ x: 0.5, y: 0.5 });
  const targetPos = useRef({ x: 0.5, y: 0.5 });
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      targetPos.current = {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
      };
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let time = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.scale(dpr, dpr);
    };

    resize();
    window.addEventListener('resize', resize);

    // Smooth interpolation for cursor glow
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const draw = () => {
      if (!ctx) return;

      // Smooth mouse following
      mousePos.current.x = lerp(mousePos.current.x, targetPos.current.x, 0.05);
      mousePos.current.y = lerp(mousePos.current.y, targetPos.current.y, 0.05);

      time += 0.003;

      // Clear
      ctx.clearRect(0, 0, width, height);

      // Base gradient mesh (very subtle)
      const gradient1 = ctx.createRadialGradient(
        width * 0.2 + Math.sin(time * 0.3) * 50,
        height * 0.3 + Math.cos(time * 0.2) * 30,
        0,
        width * 0.2 + Math.sin(time * 0.3) * 50,
        height * 0.3 + Math.cos(time * 0.2) * 30,
        width * 0.6
      );
      gradient1.addColorStop(0, 'rgba(139, 92, 246, 0.02)');
      gradient1.addColorStop(1, 'rgba(139, 92, 246, 0)');

      const gradient2 = ctx.createRadialGradient(
        width * 0.8 + Math.cos(time * 0.25) * 40,
        height * 0.7 + Math.sin(time * 0.35) * 25,
        0,
        width * 0.8 + Math.cos(time * 0.25) * 40,
        height * 0.7 + Math.sin(time * 0.35) * 25,
        width * 0.5
      );
      gradient2.addColorStop(0, 'rgba(6, 182, 212, 0.02)');
      gradient2.addColorStop(1, 'rgba(6, 182, 212, 0)');

      ctx.fillStyle = gradient1;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = gradient2;
      ctx.fillRect(0, 0, width, height);

      // Cursor-following radial glow (very subtle)
      const glow = ctx.createRadialGradient(
        mousePos.current.x * width,
        mousePos.current.y * height,
        0,
        mousePos.current.x * width,
        mousePos.current.y * height,
        Math.max(width, height) * 0.5
      );
      glow.addColorStop(0, 'rgba(139, 92, 246, 0.03)');
      glow.addColorStop(0.5, 'rgba(6, 182, 212, 0.015)');
      glow.addColorStop(1, 'rgba(139, 92, 246, 0)');

      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Faint grid lines (optional, very subtle)
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.015)';
      ctx.lineWidth = 1;
      const gridSize = 60;
      const offsetX = (time * 10) % gridSize;
      const offsetY = (time * 8) % gridSize;

      for (let x = -offsetX; x < width + gridSize; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = -offsetY; y < height + gridSize; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      animationRef.current = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      window.removeEventListener('resize', resize);
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [reducedMotion]);

  if (reducedMotion) {
    return (
      <div
        className="fixed inset-0 -z-10"
        style={{
          background: 'radial-gradient(ellipse at 20% 30%, rgba(139, 92, 246, 0.04) 0%, transparent 50%), radial-gradient(ellipse at 80% 70%, rgba(6, 182, 212, 0.04) 0%, transparent 50%)',
        }}
        aria-hidden="true"
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 -z-10 w-full h-full"
      aria-hidden="true"
      style={{ touchAction: 'none' }}
    />
  );
}