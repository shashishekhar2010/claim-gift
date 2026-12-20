import { useEffect, useRef } from 'react';

interface ConfettiPiece {
  x: number;
  y: number;
  r: number;
  d: number;
  color: string;
  tilt: number;
  tiltAngle: number;
  tiltAngleInc: number;
}

interface BurstSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  rotation: number;
  vr: number;
  shape: 'circle' | 'diamond';
}

const CONFETTI_COLORS = [
  '#E8C56B',
  '#E04F76',
  '#F7F4EF',
  '#3EC6A8',
  '#7FB5FF',
  '#F7E3A3',
  '#FF8FAB',
];

interface ConfettiCanvasProps {
  burstKey: number;
  continuousPulse?: boolean;
}

export default function ConfettiCanvas({
  burstKey,
  continuousPulse = false,
}: ConfettiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const piecesRef = useRef<ConfettiPiece[]>([]);
  const sparksRef = useRef<BurstSpark[]>([]);
  const activeRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const drawFnRef = useRef<(() => void) | null>(null);

  const ensureLoop = () => {
    if (rafIdRef.current !== null || !drawFnRef.current) return;
    rafIdRef.current = window.requestAnimationFrame(drawFnRef.current);
  };

  const spawnExplosion = (originX: number, originY: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = 3.5 + Math.random() * 10.5;
      sparksRef.current.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.2,
        size: 3 + Math.random() * 5.2,
        alpha: 1,
        decay: 0.014 + Math.random() * 0.014,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.25,
        shape: Math.random() > 0.45 ? 'diamond' : 'circle',
      });
    }
    ensureLoop();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const draw = () => {
      const pieces = piecesRef.current;
      const sparks = sparksRef.current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Falling confetti ribbons
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        ctx.beginPath();
        ctx.lineWidth = p.r / 2;
        ctx.strokeStyle = p.color;
        ctx.moveTo(p.x + p.tilt + p.r / 4, p.y);
        ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 4);
        ctx.stroke();

        p.tiltAngle += p.tiltAngleInc;
        p.y += (Math.cos(p.d) + 2.2 + p.r / 3) * 0.9;
        p.x += Math.sin(p.d) * 1.15;
        p.tilt = Math.sin(p.tiltAngle) * 13;

        if (p.y > canvas.height) {
          if (activeRef.current) {
            p.y = -20;
            p.x = Math.random() * canvas.width;
          } else {
            pieces.splice(i, 1);
          }
        }
      }

      // Radial center explosion sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.16;
        s.vx *= 0.985;
        s.alpha -= s.decay;
        s.rotation += s.vr;

        if (s.alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, s.alpha);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rotation);
        ctx.fillStyle = s.color;

        if (s.shape === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -s.size);
          ctx.lineTo(s.size * 0.75, 0);
          ctx.lineTo(0, s.size);
          ctx.lineTo(-s.size * 0.75, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, s.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Demand-driven loop: stop scheduling rAF completely when idle
      if (pieces.length > 0 || sparks.length > 0 || activeRef.current) {
        rafIdRef.current = window.requestAnimationFrame(draw);
      } else {
        rafIdRef.current = null;
      }
    };

    drawFnRef.current = draw;

    return () => {
      drawFnRef.current = null;
      window.removeEventListener('resize', resizeCanvas);
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (burstKey === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReducedMotion) return;

    const isMobile = window.innerWidth < 640;
    spawnExplosion(canvas.width / 2, canvas.height / 2, isMobile ? 55 : 80);

    piecesRef.current = Array.from({ length: isMobile ? 85 : 120 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height,
      r: 4 + Math.random() * 6,
      d: Math.random() * 90,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      tilt: Math.random() * 10 - 5,
      tiltAngle: 0,
      tiltAngleInc: 0.05 + Math.random() * 0.09,
    }));

    activeRef.current = true;
    ensureLoop();
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = window.setTimeout(() => {
      activeRef.current = false;
    }, 4800);
  }, [burstKey]);

  useEffect(() => {
    if (!continuousPulse) return;
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (prefersReducedMotion) return;

    const interval = window.setInterval(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const x = canvas.width * (0.2 + Math.random() * 0.6);
      const y = canvas.height * (0.18 + Math.random() * 0.42);
      spawnExplosion(x, y, window.innerWidth < 640 ? 18 : 26);
    }, 6200);

    return () => window.clearInterval(interval);
  }, [continuousPulse]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-50"
      aria-hidden="true"
    />
  );
}
