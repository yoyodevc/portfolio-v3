// Draws the still pictures of the light: the same ray tracer as src/lib/light.ts, on the CPU.
// They are what people see before WebGL starts, without WebGL, and with reduced motion.
// Run by hand after changing a shape or a light: node scripts/light.mjs [name ...]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const g = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
const BANDS = 64;
// Wavelength to linear sRGB (CIE 1931 fit by Wyman, Sloan and Shirley), scaled so all bands sum to white.
const spectrum = Array.from({ length: BANDS }, (_, i) => {
  const w = 400 + (290 * (i + 0.5)) / BANDS;
  const X = 1.056 * g(w, 599.8, 0.0264, 0.0323) + 0.362 * g(w, 442, 0.0624, 0.0374) - 0.065 * g(w, 501.1, 0.049, 0.0382);
  const Y = 0.821 * g(w, 568.8, 0.0213, 0.0247) + 0.286 * g(w, 530.9, 0.0613, 0.0322);
  const Z = 1.217 * g(w, 437, 0.0845, 0.0278) + 0.681 * g(w, 459, 0.0385, 0.0725);
  return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
});
for (let c = 0; c < 3; c++) { const mean = spectrum.reduce((s, v) => s + v[c], 0) / BANDS; for (const v of spectrum) v[c] /= mean; }

function build(shape) {
  return shape.loops.map((l) => {
    const n = l.length, en = l.map((p, i) => { const q = l[(i + 1) % n]; return [q[1] - p[1], p[0] - q[0]]; });
    const vn = l.map((_, i) => { const a = en[(i + n - 1) % n], b = en[i], x = a[0] + b[0], y = a[1] + b[1], h = Math.hypot(x, y); return [x / h, y / h]; });
    const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]);
    return { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], n, seg: new Float64Array(l.flatMap((p, i) => { const q = l[(i + 1) % n]; return [p[0], p[1], q[0], q[1], ...vn[i], ...vn[(i + 1) % n]]; })) };
  });
}

function trace({ shape, o, w: W, h: H, rays, seed }) {
  const film = new Float32Array(W * H * 3), loops = build(shape), asp = W / H;
  let s = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const [px, py] = o.pos, dl = Math.hypot(...o.dir), dx0 = o.dir[0] / dl, dy0 = o.dir[1] / dl;
  const gain = o.gain;
  const [bandLo, bandHi] = o.band ?? [0, 1];
  const line = (x0, y0, x1, y1, r, gr, b) => {
    x0 = (x0 / asp + 1) * W / 2; x1 = (x1 / asp + 1) * W / 2; y0 = (1 - y0) * H / 2; y1 = (1 - y1) * H / 2;
    let dx = x1 - x0, dy = y1 - y0; const steep = Math.abs(dy) > Math.abs(dx), L = Math.hypot(dx, dy); if (L < 1e-3) return;
    if (steep) { [x0, y0, x1, y1, dx, dy] = [y0, x0, y1, x1, dy, dx]; } if (dx < 0) { [x0, y0, x1, y1] = [x1, y1, x0, y0]; dx = -dx; dy = -dy; }
    const k = dy / dx, m = L / dx, A = steep ? H : W, B = steep ? W : H; r *= m; gr *= m; b *= m;
    let a = Math.max(0, Math.ceil(x0 - rnd())), e = Math.min(A - 1, x1); let y = y0 + k * (a - x0) - 0.5;
    if (k !== 0) { const t0 = (-1 - y) / k, t1 = (B - y) / k; const lo = Math.min(t0, t1), hi = Math.max(t0, t1); if (lo > 0) { const c = Math.ceil(lo); a += c; y += c * k; } e = Math.min(e, a + hi); } else if (y < -1 || y > B) return;
    const sa = steep ? W * 3 : 3, sb = steep ? 3 : W * 3;
    for (; a <= e; a++, y += k) { const f = Math.floor(y), t = y - f; const i = a * sa + f * sb;
      if (f >= 0 && f < B) { film[i] += r * (1 - t); film[i + 1] += gr * (1 - t); film[i + 2] += b * (1 - t); }
      if (f >= -1 && f < B - 1) { const j = i + sb; film[j] += r * t; film[j + 1] += gr * t; film[j + 2] += b * t; } }
  };
  for (let n = 0; n < rays; n++) {
    const x = rnd() * 2 - 1, a = (rnd() - 0.5) * o.spread, l = bandLo + (bandHi - bandLo) * rnd();
    let ox = px - dy0 * x * o.width, oy = py + dx0 * x * o.width, dx = dx0 * Math.cos(a) - dy0 * Math.sin(a), dy = dy0 * Math.cos(a) + dx0 * Math.sin(a), e = gain;
    const [r, gr, b] = spectrum[Math.min(BANDS - 1, (l * BANDS) | 0)], ior = o.ior[1] + (o.ior[0] - o.ior[1]) * l;
    for (let k = 0; k < o.bounces; k++) {
      let best = 8, nx = 0, ny = 0; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9);
      const lx = (ox - o.off[0]) / o.scale, ly = (oy - o.off[1]) / o.scale; best /= o.scale;
      for (const L of loops) { const B = L.box; const a0 = (B[0] - lx) * ix, a1 = (B[2] - lx) * ix, b0 = (B[1] - ly) * iy, b1 = (B[3] - ly) * iy;
        const hi = Math.min(Math.max(a0, a1), Math.max(b0, b1)); if (hi < 0 || Math.max(Math.min(a0, a1), Math.min(b0, b1)) > Math.min(hi, best)) continue;
        const S = L.seg; for (let i = 0; i < S.length; i += 8) { const ex = S[i + 2] - S[i], ey = S[i + 3] - S[i + 1], D = dx * ey - dy * ex; if (D < 1e-9 && D > -1e-9) continue; const rx = S[i] - lx, ry = S[i + 1] - ly, u = (rx * dy - ry * dx) / D; if (u < 0 || u > 1) continue; const t = (rx * ey - ry * ex) / D; if (t > 1e-4 && t < best) { best = t; nx = S[i + 4] + (S[i + 6] - S[i + 4]) * u; ny = S[i + 5] + (S[i + 7] - S[i + 5]) * u; } } }
      best *= o.scale; const qx = ox + dx * best, qy = oy + dy * best; line(ox, oy, qx, qy, r * e, gr * e, b * e);
      if (best >= 7.999) break; ox = qx; oy = qy;
      const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl; let c = nx * dx + ny * dy; const into = c < 0; if (!into) { nx = -nx; ny = -ny; } c = Math.abs(c);
      const eta = into ? 1 / ior : ior, q = 1 - eta * eta * (1 - c * c); let F = 1, ct = 0;
      if (q > 0) { ct = Math.sqrt(q); const n1 = into ? 1 : ior, n2 = into ? ior : 1, rs = (n1 * c - n2 * ct) / (n1 * c + n2 * ct), rp = (n1 * ct - n2 * c) / (n1 * ct + n2 * c); F = (rs * rs + rp * rp) / 2; }
      if (rnd() < F) { dx += 2 * c * nx; dy += 2 * c * ny; } else { dx = eta * dx + (eta * c - ct) * nx; dy = eta * dy + (eta * c - ct) * ny; if (!into) e *= 0.985; }
      const h = Math.hypot(dx, dy); dx /= h; dy /= h;
    }
  }
  return film;
}

if (!isMainThread) { const film = trace(workerData); parentPort.postMessage(film, [film.buffer]); }

// Signed distance from every pixel to the outline, only computed near the letters.
function glass(shape, o, W, H) {
  const d = new Float32Array(W * H).fill(99), asp = W / H, k = o.scale * H / 2, R = 5 * o.edge;
  const X = (x) => ((x * o.scale + o.off[0]) / asp + 1) * W / 2, Y = (y) => (1 - (y * o.scale + o.off[1])) * H / 2;
  const segs = shape.loops.flatMap((l) => l.map((p, i) => { const q = l[(i + 1) % l.length]; return [X(p[0]), Y(p[1]), X(q[0]), Y(q[1])]; }));
  for (const [a, b, c, e] of segs) for (let y = Math.max(0, Math.floor(Math.min(b, e) - R)); y <= Math.min(H - 1, Math.max(b, e) + R); y++) for (let x = Math.max(0, Math.floor(Math.min(a, c) - R)); x <= Math.min(W - 1, Math.max(a, c) + R); x++) {
    const px = x + 0.5 - a, py = y + 0.5 - b, ex = c - a, ey = e - b, t = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey))); d[y * W + x] = Math.min(d[y * W + x], Math.hypot(px - ex * t, py - ey * t)); }
  for (let y = 0; y < H; y++) { const xs = []; for (const [a, b, c, e] of segs) if (b <= y + 0.5 !== e <= y + 0.5) xs.push(a + ((y + 0.5 - b) / (e - b)) * (c - a)); xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, Math.ceil(xs[i] - 0.5)); x < Math.min(W, xs[i + 1] - 0.5); x++) d[y * W + x] *= -1; }
  return d;
}

// The same two "prints" as the shader: light on black, and ink on paper.
export function develop(film, d, o, light) {
  const out = Buffer.alloc(film.length), P = [0.965, 0.965, 0.972], K = o.glass ? [0.043, 0.043, 0.052] : [0.02, 0.02, 0.026];
  for (let i = 0, j = 0; i < film.length; i += 3, j++) {
    const rim = Math.exp((-Math.abs(d[j]) * 0.7) / o.edge), body = (d[j] < 0 ? 1 : 0) * o.edge ** 2, c = [film[i] * o.exposure, film[i + 1] * o.exposure, film[i + 2] * o.exposure].map((v) => Math.max(0, v)), sum = (c[0] + c[1] + c[2]) / 3;
    for (let k = 0; k < 3; k++) {
      let v;
      if (light) v = P[k] * Math.exp(-Math.max(0, sum * 1.6 - (o.sat < 1 ? sum + (c[k] - sum) * o.sat : c[k]) * 1.2) * 1.7 - body * 0.03 - rim * 0.34);
      else { v = Math.max(0, sum + (c[k] - sum) * o.sat); v = v * v / (v + 0.03) + body * 0.01 + rim * 0.12; v = (v * (1 + v / 9)) / (1 + v); v = K[k] + (1 - K[k]) * v ** (1 / 2); }
      out[i + k] = Math.min(255, Math.max(0, v * 255 + Math.random() - 0.5));
    }
  }
  return out;
}

// A screenshot is mounted in a slab of glass: a rounded box, given in pixels of the picture.
const slab = ([x, y, w, h, r], [W, H]) => [[x + r, y + h - r, 180], [x + w - r, y + h - r, 90], [x + w - r, y + r, 0], [x + r, y + r, -90]].flatMap(([cx, cy, from]) => Array.from({ length: 9 }, (_, i) => {
  const a = ((from - 90 * (i / 8)) * Math.PI) / 180;
  return [(cx + r * Math.cos(a) - W / 2) / (H / 2), (H / 2 - cy - r * Math.sin(a)) / (H / 2)];
}));

export async function picture(shape, opt, W, H, count = 1e6) {
  const o = { scale: 1, off: [0, 0], ior: [1.42, 1.62], spread: 0, width: 0.05, exposure: 1, sat: 1.35, edge: 1, bounces: 12, ...opt };
  const n = Math.max(2, availableParallelism()); o.gain = H / count * 0.05;
  const films = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { shape, o, w: W, h: H, rays: Math.round(count / n), seed: i + 1 } }).once('message', ok).once('error', no))));
  for (let i = 1; i < n; i++) for (let k = 0; k < films[0].length; k++) films[0][k] += films[i][k];
  return { film: films[0], d: glass(shape, o, W, H), o };
}

if (isMainThread && process.argv[1]?.endsWith('light.mjs')) {
  const { default: sharp } = await import('sharp');
  const shapes = JSON.parse(await readFile('src/lib/shapes.json')), scenes = JSON.parse(await readFile('src/lib/scenes.json'));
  const draft = process.argv.includes('--draft'), only = process.argv.slice(2).filter((a) => !a.startsWith('--')), out = draft ? process.env.OUT : 'public/light';
  await mkdir(out, { recursive: true });
  for (const [name, views] of Object.entries(scenes)) if (!only.length || only.includes(name)) for (const [view, s] of Object.entries(views)) if (!process.env.VIEW || process.env.VIEW === view) {
    const k = draft ? 0.4 : 1, W = Math.round(s.size[0] * k), H = Math.round(s.size[1] * k);
    const p = await picture({ loops: s.glass ? s.glass.map((g) => slab(g, s.size)) : shapes[s.shape ?? name] }, { ...s, pos: s.from, dir: [s.aim[0] - s.from[0], s.aim[1] - s.from[1]], ior: [1.32, 1.85] }, W, H, draft ? 15e4 : 14e5);
    // Screenshots stand on a dark panel in both themes, so those need one picture.
    for (const theme of s.glass ? ['dark'] : ['dark', 'light']) await writeFile(`${out}/${name}-${view}${s.glass ? '' : `-${theme}`}.webp`, await sharp(develop(p.film, p.d, p.o, theme === 'light'), { raw: { width: W, height: H, channels: 3 } }).webp({ quality: draft ? 85 : 72 }).toBuffer());
  }
}
