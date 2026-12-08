import { useEffect, useRef } from 'react';

// Confeti en <canvas> liviano (~120 partículas, 2.5 s). Respeta "reducir movimiento".
const COLORES = ['#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#0ea5e9', '#ec4899'];

export default function Confetti({ activo, duracion = 2500 }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!activo) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ancho = window.innerWidth;
    const alto = window.innerHeight;
    canvas.width = ancho * dpr;
    canvas.height = alto * dpr;
    ctx.scale(dpr, dpr);

    const particulas = Array.from({ length: 120 }, () => ({
      x: ancho / 2 + (Math.random() - 0.5) * 120,
      y: alto * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 14 - 4,
      r: Math.random() * 6 + 4,
      color: COLORES[Math.floor(Math.random() * COLORES.length)],
      giro: Math.random() * Math.PI,
      vGiro: (Math.random() - 0.5) * 0.3,
    }));

    let frame;
    const inicio = performance.now();
    const dibujar = (t) => {
      const transcurrido = t - inicio;
      ctx.clearRect(0, 0, ancho, alto);
      ctx.globalAlpha = Math.max(0, 1 - transcurrido / duracion);
      for (const p of particulas) {
        p.vy += 0.35;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.giro += p.vGiro;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.giro);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        ctx.restore();
      }
      if (transcurrido < duracion) frame = requestAnimationFrame(dibujar);
      else ctx.clearRect(0, 0, ancho, alto);
    };
    frame = requestAnimationFrame(dibujar);
    return () => cancelAnimationFrame(frame);
  }, [activo, duracion]);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-50 h-full w-full" aria-hidden="true" />;
}
