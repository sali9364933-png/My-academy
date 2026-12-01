import { useEffect, useRef, useState } from 'react';

interface AtomNode {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  dx: number;
  dy: number;
  r: number;
  color: string;
  phase: number;
  hasOrbit: boolean;
  orbitAngle: number;
}

const NODE_COLORS = ['#22D3EE', '#38BDF8', '#A855F7', '#10B981', '#E0F2FE'];
const WELCOME_DURATION_MS = 5000;

export function MolecularWelcome() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, WELCOME_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Sample "Welcome our academy" pixels on an offscreen canvas
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const octx = offscreen.getContext('2d');
    if (!octx) return;

    const isNarrow = width < 720;
    const lines = isNarrow ? ['Welcome', 'our academy'] : ['Welcome our academy'];
    const fontSize = isNarrow
      ? Math.min(60, Math.max(36, Math.floor(width * 0.13)))
      : Math.min(84, Math.max(46, Math.floor(width * 0.068)));

    octx.clearRect(0, 0, width, height);
    octx.fillStyle = '#FFFFFF';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.font = `800 ${fontSize}px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif`;

    if (lines.length === 1) {
      octx.fillText(lines[0], width / 2, height / 2);
    } else {
      const lineGap = fontSize * 1.18;
      octx.fillText(lines[0], width / 2, height / 2 - lineGap / 2);
      octx.fillText(lines[1], width / 2, height / 2 + lineGap / 2);
    }

    const imgData = octx.getImageData(0, 0, width, height).data;
    const step = isNarrow ? 4 : 5;
    const nodes: AtomNode[] = [];

    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const alpha = imgData[(y * width + x) * 4 + 3];
        if (alpha > 128) {
          const scatterAngle = Math.random() * Math.PI * 2;
          const scatterDist = 45 + Math.random() * 140;
          const disperseAngle = Math.random() * Math.PI * 2;
          const disperseDist = 35 + Math.random() * 110;
          nodes.push({
            tx: x,
            ty: y,
            sx: x + Math.cos(scatterAngle) * scatterDist,
            sy: y + Math.sin(scatterAngle) * scatterDist,
            dx: x + Math.cos(disperseAngle) * disperseDist,
            dy: y + Math.sin(disperseAngle) * disperseDist,
            r: (isNarrow ? 1.55 : 1.9) + Math.random() * 1.15,
            color: NODE_COLORS[Math.floor(Math.random() * NODE_COLORS.length)],
            phase: Math.random() * Math.PI * 2,
            hasOrbit: Math.random() < 0.06,
            orbitAngle: Math.random() * Math.PI,
          });
        }
      }
    }

    // Build covalent bond pairs between nearby target positions for molecular lattice look
    const bondDistMax = step * 1.65;
    const bondDistSqMax = bondDistMax * bondDistMax;
    const bonds: Array<[number, number]> = [];
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      let links = 0;
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        if (b.ty - a.ty > bondDistMax) break;
        const dx = b.tx - a.tx;
        const dy = b.ty - a.ty;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0 && dSq <= bondDistSqMax) {
          bonds.push([i, j]);
          links++;
          if (links >= 2) break;
        }
      }
    }

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed >= WELCOME_DURATION_MS) {
        ctx.clearRect(0, 0, width, height);
        setVisible(false);
        return;
      }

      // Phases within 5000ms:
      // 0..550ms: assemble atoms into letters
      // 550..4500ms: hold glowing molecular text
      // 4500..5000ms: disperse & fade out
      const assembleT = prefersReduced ? 1 : Math.min(1, elapsed / 550);
      const easeAssemble = 1 - Math.pow(1 - assembleT, 3);

      const disperseT =
        elapsed > 4500 ? Math.min(1, (elapsed - 4500) / (WELCOME_DURATION_MS - 4500)) : 0;
      const easeDisperse = disperseT * disperseT;

      const globalAlpha =
        elapsed < 220
          ? elapsed / 220
          : elapsed > 4550
            ? Math.max(0, (WELCOME_DURATION_MS - elapsed) / 450)
            : 1;

      ctx.clearRect(0, 0, width, height);

      // Soft central contrast veil so molecular letters remain crisp over the hero
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        20,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.52
      );
      grad.addColorStop(0, `rgba(7, 11, 20, ${0.84 * globalAlpha})`);
      grad.addColorStop(0.65, `rgba(7, 11, 20, ${0.52 * globalAlpha})`);
      grad.addColorStop(1, 'rgba(7, 11, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const timeSec = now / 1000;
      const px = new Float32Array(nodes.length);
      const py = new Float32Array(nodes.length);

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        let curX = n.sx + (n.tx - n.sx) * easeAssemble;
        let curY = n.sy + (n.ty - n.sy) * easeAssemble;

        if (!prefersReduced) {
          curX += Math.sin(timeSec * 5 + n.phase) * 0.9;
          curY += Math.cos(timeSec * 4.5 + n.phase) * 0.9;
        }

        if (easeDisperse > 0 && !prefersReduced) {
          curX += (n.dx - n.tx) * easeDisperse;
          curY += (n.dy - n.ty) * easeDisperse;
        }

        px[i] = curX;
        py[i] = curY;
      }

      // Draw molecular covalent bonds connecting adjacent atoms
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.42 * globalAlpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < bonds.length; i++) {
        const [ia, ib] = bonds[i];
        ctx.moveTo(px[ia], py[ia]);
        ctx.lineTo(px[ib], py[ib]);
      }
      ctx.stroke();
      ctx.restore();

      // Draw atom spheres & subtle orbital rings
      ctx.save();
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const x = px[i];
        const y = py[i];

        ctx.globalAlpha = globalAlpha * 0.95;
        ctx.beginPath();
        ctx.arc(x, y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.fill();

        if (n.hasOrbit && !prefersReduced) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(n.orbitAngle + timeSec * 1.8);
          ctx.globalAlpha = globalAlpha * 0.45;
          ctx.beginPath();
          ctx.ellipse(0, 0, n.r * 3.1, n.r * 1.25, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 0.85;
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-label="Welcome our academy"
      className="pointer-events-none fixed inset-0 z-50 select-none"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
