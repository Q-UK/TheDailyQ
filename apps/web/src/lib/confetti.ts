// Brand-coloured confetti on a canvas overlay. No dependencies; skipped for reduced motion.

const COLOURS = ['#89cca1', '#f68f38', '#41aee0', '#2f5f9a', '#ae1f6d', '#92a1bc'];
const GRAVITY = 0.35;
const DRAG = 0.985;

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  colour: string;
  angle: number;
  spin: number;
  wobble: number;
  shape: 'rect' | 'circle';
}

/**
 * Fires confetti from both lower corners. `big` (a one-guess solve) adds a
 * second burst from the top. Resolves when the animation has finished.
 */
export function confetti({ big = false }: { big?: boolean } = {}): Promise<void> {
  if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.testid = 'confetti';
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '60' });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return Promise.resolve();
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);

  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const pieces: Piece[] = [];
  const burst = (x: number, y: number, count: number, angleDeg: number, spread: number, speed: number) => {
    for (let i = 0; i < count; i++) {
      const a = ((angleDeg + rand(-spread, spread)) * Math.PI) / 180;
      const v = rand(speed * 0.6, speed);
      pieces.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: -Math.sin(a) * v,
        size: rand(6, 11),
        colour: COLOURS[i % COLOURS.length]!,
        angle: rand(0, Math.PI * 2),
        spin: rand(-0.3, 0.3),
        wobble: rand(0, Math.PI * 2),
        shape: Math.random() < 0.25 ? 'circle' : 'rect',
      });
    }
  };

  const speed = Math.min(26, Math.max(16, innerHeight / 38));
  burst(0, innerHeight, big ? 90 : 60, 60, 18, speed);
  burst(innerWidth, innerHeight, big ? 90 : 60, 120, 18, speed);

  return new Promise((resolve) => {
    let frame = 0;
    const tick = () => {
      frame++;
      if (big && frame === 25) burst(innerWidth / 2, -20, 80, 270, 60, 8);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      let alive = 0;
      for (const p of pieces) {
        p.vx *= DRAG;
        p.vy = p.vy * DRAG + GRAVITY;
        p.wobble += 0.12;
        p.x += p.vx + Math.sin(p.wobble) * 0.6;
        p.y += p.vy;
        p.angle += p.spin;
        if (p.y > innerHeight + 30) continue;
        alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.colour;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Squash vertically as it "tumbles".
          ctx.fillRect(-p.size / 2, (-p.size / 4) * Math.abs(Math.cos(p.wobble)), p.size, (p.size / 2) * Math.abs(Math.cos(p.wobble)) + 1);
        }
        ctx.restore();
      }
      if ((alive > 0 || frame < 30) && frame < 600) requestAnimationFrame(tick);
      else {
        removeEventListener('resize', resize);
        canvas.remove();
        resolve();
      }
    };
    requestAnimationFrame(tick);
  });
}
