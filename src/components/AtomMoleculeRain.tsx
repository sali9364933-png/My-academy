import { useEffect, useRef, useState } from 'react';

type ParticleKind = 'atom' | 'h2o' | 'co2' | 'benzene' | 'methane' | 'diatomic';

interface Particle {
  x: number;
  y: number;
  baseX: number;
  kind: ParticleKind;
  scale: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  rotation: number;
  rotSpeed: number;
  orbitPhase: number;
  orbitSpeed: number;
  opacity: number;
  hueColor: string;
  secondaryColor: string;
}

const ACCENT_PAIRS: Array<[string, string]> = [
  ['#22D3EE', '#38BDF8'], // Physics Cyan
  ['#A855F7', '#C084FC'], // Chemistry Purple
  ['#10B981', '#34D399'], // Biology Emerald
  ['#38BDF8', '#818CF8'], // Cobalt Indigo
];

const KINDS: ParticleKind[] = ['atom', 'h2o', 'co2', 'benzene', 'methane', 'atom', 'diatomic'];

function createParticle(width: number, height: number, initialStart: boolean): Particle {
  const [hueColor, secondaryColor] = ACCENT_PAIRS[Math.floor(Math.random() * ACCENT_PAIRS.length)];
  const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
  const depth = 0.55 + Math.random() * 0.75;
  const baseX = Math.random() * width;

  return {
    x: baseX,
    y: initialStart ? -10 - Math.random() * (height * 0.45) : -40 - Math.random() * 60,
    baseX,
    kind,
    scale: depth,
    vy: (105 + Math.random() * 85) * (0.75 + depth * 0.45),
    swayAmp: 8 + Math.random() * 18,
    swayFreq: 0.7 + Math.random() * 1.1,
    swayPhase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.9,
    orbitPhase: Math.random() * Math.PI * 2,
    orbitSpeed: 1.8 + Math.random() * 2.2,
    opacity: 0.34 + depth * 0.28,
    hueColor,
    secondaryColor,
  };
}

function drawSphere(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  highlight = '#FFFFFF'
) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = highlight;
  ctx.globalAlpha *= 0.65;
  ctx.fill();
}

function drawBond(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  doubleBond = false
) {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  if (!doubleBond) {
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    return;
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 2.1;
  const ny = (dx / len) * 2.1;
  ctx.lineWidth = 1.3;

  ctx.beginPath();
  ctx.moveTo(x1 + nx, y1 + ny);
  ctx.lineTo(x2 + nx, y2 + ny);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1 - nx, y1 - ny);
  ctx.lineTo(x2 - nx, y2 - ny);
  ctx.stroke();
}

function drawParticle(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  timeSec: number,
  fadeMultiplier: number
) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.scale, p.scale);
  ctx.globalAlpha = p.opacity * fadeMultiplier;

  if (p.kind === 'atom') {
    const orbits = [0, Math.PI / 3, (2 * Math.PI) / 3];
    for (let i = 0; i < orbits.length; i++) {
      ctx.save();
      ctx.rotate(p.rotation * 0.4 + orbits[i]);
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 6.2, 0, 0, Math.PI * 2);
      ctx.strokeStyle = p.hueColor;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      // Orbiting electron
      const theta = p.orbitPhase + timeSec * p.orbitSpeed + i * 2.1;
      const ex = Math.cos(theta) * 16;
      const ey = Math.sin(theta) * 6.2;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#E0F2FE';
      ctx.fill();
      ctx.restore();
    }

    // Nucleus cluster
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = p.secondaryColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-1.4, -1.2, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  } else if (p.kind === 'h2o') {
    ctx.rotate(p.rotation);
    const angle = (104.5 * Math.PI) / 180 / 2;
    const dist = 13;
    const h1x = Math.sin(angle) * dist;
    const h1y = Math.cos(angle) * dist;
    const h2x = -h1x;
    const h2y = h1y;

    drawBond(ctx, 0, 0, h1x, h1y, 'rgba(226,232,240,0.75)');
    drawBond(ctx, 0, 0, h2x, h2y, 'rgba(226,232,240,0.75)');
    drawSphere(ctx, 0, 0, 5.2, p.hueColor);
    ctx.globalAlpha = p.opacity * fadeMultiplier;
    drawSphere(ctx, h1x, h1y, 3.2, '#E0F2FE');
    ctx.globalAlpha = p.opacity * fadeMultiplier;
    drawSphere(ctx, h2x, h2y, 3.2, '#E0F2FE');
  } else if (p.kind === 'co2') {
    ctx.rotate(p.rotation);
    drawBond(ctx, -14, 0, 0, 0, 'rgba(226,232,240,0.75)', true);
    drawBond(ctx, 0, 0, 14, 0, 'rgba(226,232,240,0.75)', true);
    drawSphere(ctx, 0, 0, 4.8, p.secondaryColor);
    ctx.globalAlpha = p.opacity * fadeMultiplier;
    drawSphere(ctx, -14, 0, 4.1, p.hueColor);
    ctx.globalAlpha = p.opacity * fadeMultiplier;
    drawSphere(ctx, 14, 0, 4.1, p.hueColor);
  } else if (p.kind === 'methane') {
    ctx.rotate(p.rotation);
    const arms: Array<[number, number]> = [
      [0, -13],
      [12.3, 4],
      [-12.3, 4],
      [4.5, 11],
    ];
    for (const [ax, ay] of arms) {
      drawBond(ctx, 0, 0, ax, ay, 'rgba(226,232,240,0.7)');
    }
    drawSphere(ctx, 0, 0, 5.0, p.hueColor);
    for (const [ax, ay] of arms) {
      ctx.globalAlpha = p.opacity * fadeMultiplier;
      drawSphere(ctx, ax, ay, 3.0, p.secondaryColor);
    }
  } else if (p.kind === 'benzene') {
    ctx.rotate(p.rotation);
    const radius = 12.5;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const vx = Math.cos(a) * radius;
      const vy = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.strokeStyle = p.hueColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner aromatic ring
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
    ctx.strokeStyle = p.secondaryColor;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius, Math.sin(a) * radius, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = p.secondaryColor;
      ctx.fill();
    }
  } else {
    // Diatomic (O2 / N2)
    ctx.rotate(p.rotation);
    drawBond(ctx, -8, 0, 8, 0, 'rgba(226,232,240,0.75)', true);
    drawSphere(ctx, -8, 0, 4.4, p.hueColor);
    ctx.globalAlpha = p.opacity * fadeMultiplier;
    drawSphere(ctx, 8, 0, 4.4, p.secondaryColor);
  }

  ctx.restore();
}

const ENTRY_DELAY_MS = 3000;
const RAIN_DURATION_MS = 15000;
const FADE_OUT_MS = 1500;

export function AtomMoleculeRain() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rainActive, setRainActive] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    // Start the rain 3 seconds after entering the website, then stop after 10 seconds
    const startTimer = window.setTimeout(() => {
      setRainActive(true);
    }, ENTRY_DELAY_MS);

    const stopTimer = window.setTimeout(() => {
      setRainActive(false);
    }, ENTRY_DELAY_MS + RAIN_DURATION_MS);

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(stopTimer);
    };
  }, []);

  useEffect(() => {
    if (!rainActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count = Math.min(44, Math.max(18, Math.floor(width / 34)));
    const particles: Particle[] = Array.from({ length: count }, () =>
      createParticle(width, height, true)
    );

    let rafId = 0;
    const rainStart = performance.now();
    let lastTime = rainStart;

    const frame = (now: number) => {
      const elapsed = now - rainStart;
      if (elapsed >= RAIN_DURATION_MS) {
        ctx.clearRect(0, 0, width, height);
        setRainActive(false);
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const timeSec = now / 1000;

      const remaining = RAIN_DURATION_MS - elapsed;
      const fadeMultiplier = remaining < FADE_OUT_MS ? Math.max(0, remaining / FADE_OUT_MS) : 1;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.y += p.vy * dt;
        p.rotation += p.rotSpeed * dt;
        p.x = p.baseX + Math.sin(timeSec * p.swayFreq + p.swayPhase) * p.swayAmp;

        if (p.y > height + 65) {
          if (remaining > FADE_OUT_MS) {
            particles[i] = createParticle(width, height, false);
          } else {
            continue;
          }
        }

        drawParticle(ctx, p, timeSec, fadeMultiplier);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [rainActive]);

  if (!rainActive) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 select-none"
    />
  );
}
