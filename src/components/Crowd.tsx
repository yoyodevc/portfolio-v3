// An office of 30 and a campus of 20,000, drawn as one point each. The 30 are lights, and what
// they reach takes their colour. The points flow around the words, line by line.
import { useEffect, useRef, type ReactNode } from 'react';

const STUDENTS = 20_000, STAFF = 30;
type Rect = { l: number; t: number; r: number; b: number };

// The same "random" places on every visit.
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function place(W: number, H: number, holes: Rect[]) {
  const open = (x: number, y: number, pad = 0) => !holes.some((h) => x > h.l - pad && x < h.r + pad && y > h.t - pad && y < h.b + pad);
  const grid = (s: number, each: (x: number, y: number) => void) => {
    const rows = Math.floor(H / (s * 0.88)), cols = Math.floor(W / s);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = (c + (r % 2 ? 0.75 : 0.25)) * (W / cols), y = (r + 0.5) * (H / rows);
      if (open(x, y)) each(x, y);
    }
  };
  // The widest spacing that still fits everyone, then leave out the few that are over.
  let lo = 1, hi = 40;
  for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; let n = 0; grid(mid, () => n++); if (n >= STUDENTS) lo = mid; else hi = mid; }
  const all: number[] = [], roll = dice(7);
  grid(lo, (x, y) => all.push(x + (roll() - 0.5) * lo * 0.8, y + (roll() - 0.5) * lo * 0.8));
  let left = all.length / 2, need = STUDENTS;
  const students = new Float32Array(STUDENTS * 2);
  for (let i = 0, k = 0; i < all.length; i += 2, left--) if (roll() * left < need) { students[k++] = all[i]; students[k++] = all[i + 1]; need--; }
  // Each member of staff takes the emptiest of a few places.
  const staff: [number, number][] = [], m = Math.min(30, W * 0.06);
  while (staff.length < STAFF) {
    let best: [number, number] = [W / 2, H - m], far = -1;
    for (let i = 0; i < 14; i++) {
      const p: [number, number] = [m + roll() * (W - 2 * m), m + roll() * (H - 2 * m)];
      const d = open(...p, 12) ? Math.min(1e6, ...staff.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))) : -1;
      if (d > far) { far = d; best = p; }
    }
    staff.push(best);
  }
  return { students, staff, gap: lo };
}

const rgb = (css: string) => css.trim().match(/[\da-f]{2}/gi)!.map((h) => parseInt(h, 16));

export default function Crowd({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = box.current!, cv = canvas.current!, ctx = cv.getContext('2d');
    if (!ctx) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, near = false, shown = still, began = 0, settle = 0, people: ReturnType<typeof place> | null = null, W = 0, H = 0;
    let lit = new Float32Array(STUDENTS), on = new Float32Array(STAFF);

    function measure() {
      const at = el.getBoundingClientRect(), range = document.createRange();
      W = at.width; H = at.height;
      const holes = [...el.querySelectorAll('[data-words]')].flatMap((w) => { range.selectNodeContents(w); return [...range.getClientRects()]; })
        .map((r) => ({ l: r.left - at.left - 16, r: r.right - at.left + 16, t: r.top - at.top - 5, b: r.bottom - at.top + 5 }));
      people = place(W, H, holes);
      lit = new Float32Array(STUDENTS); on = new Float32Array(STAFF);
      const k = Math.min(devicePixelRatio, 2);
      cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    }

    function draw(t: number) {
      raf = 0;
      if (!people || !ctx) return;
      const { students, staff, gap } = people, reach = Math.sqrt((W * H) / STAFF) * 0.42;
      const time = still ? 1e9 : shown ? t - (began ||= t) : 0;
      let busy = false;
      staff.forEach(([x, y], i) => {
        const p = Math.min(1, Math.max(0, (time - i * 45) / 420)), v = p * p * (3 - 2 * p), more = v - on[i];
        if (shown && p < 1) busy = true;
        if (more <= 0) return;
        on[i] = v;
        for (let j = 0; j < STUDENTS; j++) { const dx = (students[j * 2] - x) / reach, dy = (students[j * 2 + 1] - y) / reach, f = 1 + dx * dx + dy * dy; lit[j] += (more / (f * f)) * 1.25; }
      });
      const css = getComputedStyle(el), far = rgb(css.getPropertyValue('--ink-3')), hot = rgb(css.getPropertyValue('--red'));
      const k = cv.width / W, img = ctx.createImageData(cv.width, cv.height), px = new Uint32Array(img.data.buffer);
      const d = Math.max(1, Math.round(Math.min(2.1, Math.max(0.9, gap * 0.3)) * k));
      for (let j = 0; j < STUDENTS; j++) {
        const y = students[j * 2 + 1], l = Math.min(1, lit[j]), edge = Math.min(1, y / 70, (H - y) / 70);
        const a = (0.34 + 0.66 * l) * (0.25 + 0.75 * Math.max(0, edge)) * 255, c = [0, 1, 2].map((n) => far[n] + (hot[n] - far[n]) * l);
        const v = (a << 24) | (c[2] << 16) | (c[1] << 8) | c[0], x0 = Math.round(students[j * 2] * k), y0 = Math.round(y * k);
        for (let q = 0; q < d; q++) for (let p = 0; p < d; p++) if (x0 + p < cv.width && y0 + q < cv.height) px[(y0 + q) * cv.width + x0 + p] = v >>> 0;
      }
      ctx.putImageData(img, 0, 0);
      const colour = `rgb(${hot})`, size = Math.max(3, Math.min(4.5, W / 300)) * k;
      staff.forEach(([x, y], i) => {
        if (!on[i]) return;
        const glow = ctx.createRadialGradient(x * k, y * k, 0, x * k, y * k, size * 5);
        glow.addColorStop(0, `rgba(${hot}, 0.5)`); glow.addColorStop(1, `rgba(${hot}, 0)`);
        ctx.globalAlpha = on[i];
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x * k, y * k, size * 5, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x * k, y * k, size * 1.35, 0, 7); ctx.fill();
        ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x * k, y * k, size, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
      });
      if (busy) queue();
    }
    const queue = () => { raf ||= requestAnimationFrame(draw); };
    const again = () => { if (!near) return; measure(); queue(); };

    // Nothing is worked out until the section is close, and the lights come on when it is in view.
    const close = new IntersectionObserver(([e]) => { if (e.isIntersecting) { close.disconnect(); near = true; again(); } }, { rootMargin: '400px' });
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.disconnect(); shown = true; queue(); } }, { threshold: 0.4 });
    const size = new ResizeObserver(() => { clearTimeout(settle); if (near && Math.abs(el.clientWidth - W) + Math.abs(el.clientHeight - H) > 1) settle = window.setTimeout(again, 120); });
    const theme = new MutationObserver(queue);
    close.observe(el); seen.observe(el); size.observe(el);
    theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    document.fonts?.ready.then(again);
    return () => { cancelAnimationFrame(raf); clearTimeout(settle); close.disconnect(); seen.disconnect(); size.disconnect(); theme.disconnect(); };
  }, []);

  return (
    <div className="crowd" ref={box}>
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </div>
  );
}
