// Great Santa Cruz Island, off Zamboanga City, at its real size. The waterline and the height of the
// trees were measured from space (see coast.ts); the rest is worked out here: a beach, a reef that
// drops off, a tree for every tree-sized gap, a village at the lagoon and a few cottages on the sand.
import type { Parts } from './parts.ts';
import { AREA, CANOPY, CELL, COAST, VILLAGE } from './coast.ts';
import { add, clamp, cross, mix, mix3, norm, random, scale, smooth, sub, type V2, type V3 } from './math.ts';

export { AREA };
/** Where a boat can lie: off the south corner, where the pink beach turns. */
export const LANDING: V2 = [-86, -246];

// ---------- The lie of the land ----------

const STEP = 8, REACH = 90;
/** Size of the map below, in cells of 8 m. */
export const MAP: V2 = [Math.ceil(AREA[2] / STEP), Math.ceil(AREA[3] / STEP)];
let map: Float32Array | null = null;

/** Metres to the waterline for every cell: more than 0 on land, less at sea, and never more than 90. */
export function survey(): Float32Array {
  if (map) return map;
  const [w, h] = MAP, out = new Float32Array(w * h).fill(REACH), line: V2[] = []; let x = 0, z = 0;
  for (const step of COAST.split(' ')) { const [a, b] = step.split(',').map(Number); line.push([x += a, z += b]); }
  const inside = new Uint8Array(w * h), cx = (i: number) => AREA[0] + (i + 0.5) * STEP, cz = (j: number) => AREA[1] + (j + 0.5) * STEP;
  line.forEach(([ax, az], n) => {
    const [bx, bz] = line[(n + 1) % line.length], dx = bx - ax, dz = bz - az, long = dx * dx + dz * dz || 1, cell = (v: number, from: number, most: number) => clamp(Math.floor((v - from) / STEP), 0, most - 1);
    for (let j = cell(Math.min(az, bz) - REACH, AREA[1], h); j <= cell(Math.max(az, bz) + REACH, AREA[1], h); j++)
      for (let i = cell(Math.min(ax, bx) - REACH, AREA[0], w); i <= cell(Math.max(ax, bx) + REACH, AREA[0], w); i++) {
        const px = cx(i) - ax, pz = cz(j) - az, k = clamp((px * dx + pz * dz) / long); out[j * w + i] = Math.min(out[j * w + i], Math.hypot(px - dx * k, pz - dz * k));
      }
    // Every cell to the right of an odd number of edges is land.
    for (let j = 0; j < h; j++) if (az > cz(j) !== bz > cz(j)) for (let i = Math.max(0, Math.ceil((ax + ((cz(j) - az) / dz) * dx - AREA[0]) / STEP - 0.5)); i < w; i++) inside[j * w + i] ^= 1;
  });
  for (let i = 0; i < out.length; i++) if (!inside[i]) out[i] = -out[i];
  return (map = out);
}
/** The beach is not a straight line: waves leave cusps in it. The same sum is in the shaders. */
const cusps = (x: number, z: number) => 0.9 * Math.sin(x * 0.13 + z * 0.05) + 0.6 * Math.sin(x * 0.05 - z * 0.17 + 1.7);
/** Metres to the water's edge: less than 0 at sea, more on land. */
export function inland(x: number, z: number): number {
  const m = survey(), [w, h] = MAP, u = (x - AREA[0]) / STEP - 0.5, v = (z - AREA[1]) / STEP - 0.5, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return -REACH;
  const k = j * w + i; return mix(mix(m[k], m[k + 1], u - i), mix(m[k + w], m[k + w + 1], u - i), v - j) + cusps(x, z);
}
/** The way to the land, as a direction of length 1. */
export function shoreward(x: number, z: number): V2 {
  const a = inland(x + 4, z) - inland(x - 4, z), b = inland(x, z + 4) - inland(x, z - 4), d = Math.hypot(a, b) || 1;
  return [a / d, b / d];
}
/** Height of the ground, by the distance to the water: a beach with a crest, and a shallow reef that drops off. */
export const rise = (s: number) => (s < 0 ? -1.5 * (1 - Math.exp(s / 9)) + Math.min(s + 30, 0) * 0.16 : 1.9 * (1 - Math.exp(-s / 9)) + smooth(clamp((s - 12) / 14)) * 0.5);
export const ground = (x: number, z: number) => rise(inland(x, z));
/** Height of the trees at a place, in metres. */
export function canopy(x: number, z: number): number {
  const at = (i: number, j: number) => { const c = CANOPY[j]?.charCodeAt(i); return c ? c - 48 : 0; }, u = (x - AREA[0]) / CELL - 0.5, v = (z - AREA[1]) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v);
  return mix(mix(at(i, j), at(i + 1, j), u - i), mix(at(i, j + 1), at(i + 1, j + 1), u - i), v - j);
}

// ---------- Ground and buildings ----------

const color = (h: string): V3 => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as V3;
/** Nine numbers for each corner: place, normal and colour. A colour of -1 is ground: the shader puts it at its height, plus the y given here. */
/** The ground is cut into square tiles, so the ones outside the picture can be left out. `first` and `many` count corners. */
export const TILE = 320;
export type Tile = { mid: V2; first: number; many: number };
export function* buildLand(): Parts<{ at: Float32Array; order: Uint32Array; tiles: Tile[] }> {
  const at: number[] = [], order: number[] = [], put = (...v: number[]) => at.push(...v) / 9 - 1;
  // Fine cells along the beach, coarse ones behind it, where only tree tops show.
  const m = survey(), [w, h] = MAP;
  const sheet = function* (cell: number, wanted: (s: number) => boolean, lift: (x: number, z: number) => number): Parts<void> {
    const known = new Map<number, number>(), across = Math.ceil(AREA[2] / cell) + 1;
    const corner = (i: number, j: number) => { const key = j * across + i; let n = known.get(key); if (n === undefined) { const x = AREA[0] + i * cell, z = AREA[1] + j * cell; n = put(x, lift(x, z), z, 0, 1, 0, -1, -1, -1); known.set(key, n); } return n; };
    for (let j = 0; j < AREA[3] / cell; j++, yield) for (let i = 0; i < AREA[2] / cell; i++) {
      const s = m[Math.min(Math.floor(((j + 0.5) * cell) / STEP), h - 1) * w + Math.min(Math.floor(((i + 0.5) * cell) / STEP), w - 1)];
      if (wanted(s)) { const a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1); order.push(a, c, b, b, c, d); }
    }
  };
  yield* sheet(4, (s) => s > -12 && s < 44, () => 0);
  const next = random(5);
  yield* sheet(16, (s) => s > 30, (x, z) => { const s = inland(x, z), high = canopy(x, z); return s < 58 ? -0.4 : clamp((s - 58) / 20) * high * (0.75 + 0.35 * next()); });

  const quad = (c: V3, a: V3, b: V3, d: V3, e: V3) => { const n = norm(cross(sub(b, a), sub(d, a))), [p, q, r, s] = [a, b, d, e].map((v) => put(...v, ...n, ...c)); order.push(p, q, r, r, q, s); };
  /** A box with a gable roof, turned by `yaw`. The roof and the posts can be left out. */
  const house = (x: number, y: number, z: number, wide: number, deep: number, high: number, yaw: number, wall: V3, roof: V3 | null, peak: number, posts = 0) => {
    const c = Math.cos(yaw), k = Math.sin(yaw), P = (a: number, b: number, e: number): V3 => [x + a * c - e * k, y + b, z + a * k + e * c], W = wide / 2, D = deep / 2, lip = 0.5;
    const box = (col: V3, a0: number, b0: number, e0: number, a1: number, b1: number, e1: number) => { quad(col, P(a0, b0, e1), P(a1, b0, e1), P(a0, b1, e1), P(a1, b1, e1)); quad(col, P(a1, b0, e0), P(a0, b0, e0), P(a1, b1, e0), P(a0, b1, e0)); quad(col, P(a1, b0, e1), P(a1, b0, e0), P(a1, b1, e1), P(a1, b1, e0)); quad(col, P(a0, b0, e0), P(a0, b0, e1), P(a0, b1, e0), P(a0, b1, e1)); quad(col, P(a0, b1, e1), P(a1, b1, e1), P(a0, b1, e0), P(a1, b1, e0)); };
    if (posts) { for (const a of [-1, 1]) for (const e of [-1, 1]) box(wall, a * W * 0.92 - 0.09, -1.2, e * D * 0.9 - 0.09, a * W * 0.92 + 0.09, high, e * D * 0.9 + 0.09); box(scale(wall, 1.4), -W, posts, -D, W, posts + 0.16, D); box(scale(wall, 1.2), -W, posts + 0.75, -D, W, posts + 0.85, -D + 0.08); box(scale(wall, 1.2), -W, posts + 0.16, -D, W, posts + 0.6, -D * 0.55); } else box(wall, -W, -1, -D, W, high, D);
    if (roof) for (const e of [1, -1]) { const under = scale(roof, 0.35); quad(roof, P(-W - lip, high - 0.35, e * (D + lip)), P(W + lip, high - 0.35, e * (D + lip)), P(-W - lip, high + peak, 0), P(W + lip, high + peak, 0)); quad(under, P(-W - lip, high - 0.39, e * (D + lip)), P(W + lip, high - 0.39, e * (D + lip)), P(-W - lip, high + peak - 0.04, 0), P(W + lip, high + peak - 0.04, 0)); }
  };
  for (const [x, z, wide] of cottages) { const [a, b] = shoreward(x, z); house(x, ground(x, z), z, wide, wide * 0.72, 3.1, Math.atan2(b, a) - Math.PI / 2, color('#6b4d31'), color('#8d7650'), 1.5, 0.7); }
  // The village at the mouth of the lagoon, roofs of iron and the odd painted one.
  const roofs = ['#b9bdbd', '#a3a8aa', '#cfd2d0', '#8f7a6c', '#a2584a', '#5f7f94', '#c4c6c2'].map(color), walls = ['#b7a78d', '#8d8272', '#c9c4b4', '#7d9489'].map(color), built: V2[] = [];
  for (let n = 0; n < 1600 && built.length < 90; n++) {
    const x = mix(VILLAGE[0], VILLAGE[2], next()), z = mix(VILLAGE[1], VILLAGE[3], next()), s = inland(x, z);
    if (s < 11 || s > 44 || canopy(x, z) > 5.5 || built.some(([a, b]) => Math.hypot(a - x, b - z) < 8.5)) continue;
    built.push([x, z]); const [a, b] = shoreward(x, z); house(x, ground(x, z), z, 4.5 + next() * 3, 3.6 + next() * 2, 2.5 + next() * 0.8, Math.atan2(b, a) + (next() < 0.5 ? 0 : Math.PI / 2) + (next() - 0.5) * 0.2, walls[Math.floor(next() * walls.length)], roofs[Math.floor(next() * roofs.length)], 0.9);
  }
  const tiles = new Map<string, { mid: V2; order: number[] }>();
  for (let n = 0; n < order.length; n += 3) {
    if (n % 30000 === 0) yield;
    const i = Math.floor(at[order[n] * 9] / TILE), j = Math.floor(at[order[n] * 9 + 2] / TILE), key = `${i},${j}`; let t = tiles.get(key); if (!t) tiles.set(key, (t = { mid: [(i + 0.5) * TILE, (j + 0.5) * TILE], order: [] }));
    t.order.push(order[n], order[n + 1], order[n + 2]);
  }
  const sorted = new Uint32Array(order.length), list: Tile[] = []; let first = 0;
  for (const t of tiles.values()) { sorted.set(t.order, first); list.push({ mid: t.mid, first, many: t.order.length }); first += t.order.length; }
  return { at: new Float32Array(at), order: sorted, tiles: list };
}
/** Picnic cottages on the beach: middle and width. */
export const cottages: [x: number, z: number, wide: number][] = ([[-34, 4.6], [-19, 3.8], [29, 5.2], [46, 4.2]] as const).map(([x, wide]) => { let z = -130; while (inland(x, z) < 15.5 && z > -400) z -= 0.5; return [x, z, wide]; });

// ---------- Trees ----------

// A tree is a trunk and a lot of small cards with leaves on them. The leaves are drawn below.
// Eleven numbers for each corner: place, normal, place in the drawing, how much wind it takes, how much light
// reaches it, and whether it is bark.
type Put = (p: V3, n: V3, u: number, v: number, sway: number, open: number, bark?: number) => void;
export const TREE = 11;
const shape = (make: (put: Put) => void) => { const out: number[] = []; make((p, n, u, v, sway, open, bark = 0) => out.push(...p, ...n, u, v, sway, open, bark)); return new Float32Array(out); };
const tube = (put: Put, from: V3, to: V3, r0: number, r1: number, sway: number, round = 5, bend: V3 = [0, 0, 0], parts = 1) => {
  const at = (k: number): V3 => add(mix3(from, to, k), scale(bend, k * k - k));
  for (let i = 0; i < parts; i++) for (let j = 0; j < round; j++) { const v = (a: number, b: number) => { const k = a / parts, t = (b / round) * 6.2832, n: V3 = [Math.cos(t), 0.1, Math.sin(t)]; put(add(at(k), scale(n, mix(r0, r1, k))), n, b / round, k * 6, k * k * sway, 0.8, 1); }; v(i, j); v(i + 1, j); v(i, j + 1); v(i, j + 1); v(i + 1, j); v(i + 1, j + 1); }
};
const card = (put: Put, mid: V3, right: V3, up: V3, n: (p: V3) => V3, cell: V2, sway: number, open: number) => { const c = (a: number, b: number): [V3, V3, number, number, number, number] => { const p = add(mid, add(scale(right, a), scale(up, b))); return [p, n(p), (cell[0] + 0.5 + a * 0.49) / 2, (cell[1] + 0.5 - b * 0.49) / 2, sway, open]; }; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]]) put(...c(a, b)); };

/** A broad tree, 1 high: branches that end in clumps, and each clump a handful of cards. `cards` for each clump. */
export const buildTree = (seed: number, cards: number, clumps = 13) => shape((put) => {
  const next = random(seed), dir = (): V3 => { const y = next() * 1.7 - 0.7, t = next() * 6.2832, r = Math.sqrt(Math.max(0, 1 - y * y)); return norm([r * Math.cos(t), y, r * Math.sin(t)]); };
  const fork: V3 = [(next() - 0.5) * 0.1, 0.34, (next() - 0.5) * 0.1], heart: V3 = [0, 0.56, 0];
  tube(put, [0, -0.06, 0], fork, 0.026, 0.018, 0.02, cards > 3 ? 6 : 4);
  for (let i = 0; i < clumps; i++) {
    // Low clumps hang out wide, high ones close the roof.
    const k = (i + 0.5) / clumps, t = i * 2.4 + next() * 0.7, wide = 0.40 * Math.sqrt(Math.max(0.05, 1 - (k * 1.5 - 0.5) ** 2)) * (0.72 + next() * 0.4), mid: V3 = [Math.cos(t) * wide, 0.30 + k * 0.58 + (next() - 0.5) * 0.08, Math.sin(t) * wide], size = 0.15 + next() * 0.075;
    if (cards > 3 && i % 2 === 0) tube(put, fork, mid, 0.013, 0.004, 0.1, 3);
    for (let c = 0; c < cards; c++) {
      const d = dir(), at = add(mid, scale([d[0], d[1] * 0.75, d[2]], size * 0.62)), face = norm(add(d, scale(dir(), 0.8))), side = norm(cross(face, Math.abs(face[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), up = cross(side, face), turn = next() * 6.28, s = size * (0.72 + next() * 0.35) * (cards > 3 ? 1 : 1.35);
      const a = add(scale(side, Math.cos(turn) * s), scale(up, Math.sin(turn) * s)), b = add(scale(side, -Math.sin(turn) * s), scale(up, Math.cos(turn) * s));
      const out = sub(at, heart), open = clamp(0.30 + Math.hypot(...out) * 1.05 + d[1] * 0.22 + (at[1] - 0.5) * 0.45, 0.12, 1);
      card(put, at, a, b, (p) => norm(add(add(scale(norm(sub(p, mid)), 0.8), scale(norm(sub(p, heart)), 0.7)), [0, 0.25, 0])), [0, 0], 0.25 + at[1] * 0.5, open);
    }
  }
});

/** A coconut palm, 1 high: a trunk that bends towards the light and fronds that hang under their own weight. */
export const buildPalm = (fronds: number, parts: number) => shape((put) => {
  const next = random(17), head: V3 = [0.17, 0.86, 0.02];
  tube(put, [0, -0.04, 0], head, 0.0165, 0.0095, 0.35, parts > 3 ? 6 : 4, [0.13, 0, 0.03], parts > 3 ? 6 : 3);
  for (let f = 0; f < fronds; f++) {
    const k = f / fronds, t = f * 2.39996 + next() * 0.3, tilt = mix(1.25, -0.55, k ** 0.8) + (next() - 0.5) * 0.2, long = 0.30 + next() * 0.06, out: V3 = [Math.cos(t), 0, Math.sin(t)], side: V3 = [-out[2], 0, out[0]], sag = 0.55 + next() * 0.35;
    // Walk along the rib: it leaves the crown at its own angle and bends down more and more.
    const rib: V3[] = [head], fall: number[] = [tilt]; for (let i = 1; i <= parts; i++) { const a = tilt - sag * 2.1 * (i / parts) ** 1.5; fall.push(a); rib.push(add(rib[i - 1], add(scale(out, (Math.cos(a) * long) / parts), [0, (Math.sin(a) * long) / parts, 0]))); }
    const wide = 0.074, open = mix(1, 0.42, k);
    for (let i = 0; i < parts; i++) for (const w of [-1, 1]) {
      const v = (j: number, e: number) => { const a = fall[j], up: V3 = add(scale(out, -Math.sin(a)), [0, Math.cos(a), 0]), g = j / parts, p = add(rib[j], add(scale(side, e * wide), scale(up, -Math.abs(e) * wide * 0.55))); put(p, norm(add(up, scale(side, -e * 0.0 + w * 0.45))), (1.5 + e * 0.47) / 2, (0.985 - g * 0.97) / 2, 0.35 + g * 0.65, open * (0.75 + 0.25 * g)); };
      v(i, 0); v(i + 1, 0); v(i, w); v(i, w); v(i + 1, 0); v(i + 1, w);
    }
  }
});
/** One card with a whole tree on it, for the far shore. The shader turns it to you. */
export const buildCard = () => shape((put) => card(put, [0, 0.5, 0], [0.5, 0, 0], [0, 0.5, 0], (p) => norm([p[0] * 1.6, p[1] - 0.25, 0.55]), [0, 1], 0.4, 0.8));

/** The leaves, drawn once when the island is made: a twig with broad leaves, a palm frond, a whole tree and a whole palm. */
export function* drawLeaves(size = 512): Parts<HTMLCanvasElement> {
  // Drawn without the graphics card: hundreds of small pictures copied back and forth would hold up everything else it does.
  const slow: CanvasRenderingContext2DSettings = { willReadFrequently: true }, page = document.createElement('canvas'), c = page.getContext('2d', slow)!, half = size / 2, next = random(3); page.width = page.height = size;
  const grey = (v: number, a = 1) => { const n = Math.round(clamp(v) * 255); return `rgba(${n},${n},${n},${a})`; };
  const leaf = (x: number, y: number, long: number, wide: number, turn: number, light: number) => {
    c.save(); c.translate(x, y); c.rotate(turn); const g = c.createLinearGradient(0, -wide, 0, wide); g.addColorStop(0, grey(light * 1.12)); g.addColorStop(0.49, grey(light)); g.addColorStop(0.51, grey(light * 0.78)); g.addColorStop(1, grey(light * 0.7));
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(long * 0.45, -wide, long, 0); c.quadraticCurveTo(long * 0.45, wide, 0, 0); c.fill(); c.restore();
  };
  // A twig: leaves from dark ones behind to light ones in front.
  for (let i = 0; i < 150; i++) { if (i % 30 === 0) yield; const k = i / 150, t = next() * 6.2832, r = Math.sqrt(next()) * half * 0.37; leaf(half / 2 + Math.cos(t) * r, half / 2 + Math.sin(t) * r, half * (0.10 + next() * 0.055), half * 0.031, t + (next() - 0.5) * 2.2, 0.34 + k * 0.42 + next() * 0.14); }
  // A frond: leaflets on both sides of a rib, with gaps where the wind tore them.
  const mid = half * 1.5; c.lineCap = 'round';
  for (let i = 0; i < 40; i++) for (const w of [-1, 1]) { if (i % 10 === 0) yield; const k = i / 40, y = half * (0.985 - k * 0.95), long = half * 0.44 * Math.sin(Math.PI * clamp(0.10 + k * 0.86)) ** 0.55 * (0.88 + next() * 0.16); if (next() < 0.05) continue; c.strokeStyle = grey(0.44 + next() * 0.34 + k * 0.1); c.lineWidth = half * mix(0.0135, 0.0095, k); c.beginPath(); c.moveTo(mid, y); c.quadraticCurveTo(mid + w * long * 0.5, y - long * 0.30, mid + w * long, y - long * 0.24 - half * 0.02); c.stroke(); }
  c.strokeStyle = grey(0.86); c.lineWidth = half * 0.016; c.beginPath(); c.moveTo(mid, half * 0.99); c.lineTo(mid, half * 0.06); c.stroke();
  // Whole trees, made of the two drawings above.
  const twig = document.createElement('canvas'), tc = twig.getContext('2d', slow)!; twig.width = twig.height = half / 2;
  const stamp = (x: number, y: number, r: number, light: number) => { tc.globalCompositeOperation = 'copy'; tc.drawImage(page, 0, 0, half, half, 0, 0, half / 2, half / 2); tc.globalCompositeOperation = 'source-atop'; tc.fillStyle = `rgba(0,0,0,${clamp(1 - light)})`; tc.fillRect(0, 0, half, half); c.save(); c.translate(x, y); c.rotate(next() * 6.28); c.drawImage(twig, -r, -r, r * 2, r * 2); c.restore(); };
  c.strokeStyle = grey(0.3); c.lineWidth = half * 0.03; c.beginPath(); c.moveTo(half / 2, half * 1.99); c.lineTo(half / 2, half * 1.6); c.stroke();
  for (let i = 0; i < 90; i++) { if (i % 6 === 0) yield; const k = i / 90, t = next() * 6.2832, r = Math.sqrt(next()), x = Math.cos(t) * r, y = Math.sin(t) * r; stamp(half / 2 + x * half * 0.36, half * 1.43 + y * half * 0.31, half * (0.11 + next() * 0.05), clamp(0.42 + k * 0.32 - y * 0.26 + (next() - 0.5) * 0.18)); }
  c.strokeStyle = grey(0.55); c.lineWidth = half * 0.017; c.beginPath(); c.moveTo(half * 1.44, half * 1.99); c.quadraticCurveTo(half * 1.44, half * 1.6, half * 1.54, half * 1.26); c.stroke();
  for (let f = 0; f < 17; f++) { yield; const a = -Math.PI / 2 + ((f * 7) % 17 - 8) * 0.29; for (let i = 0; i < 26; i++) { const k = i / 26, x = half * 1.54 + Math.cos(a) * k * half * 0.40, y = half * 1.26 + Math.sin(a) * k * half * 0.26 + k * k * half * 0.20; c.strokeStyle = grey(0.42 + next() * 0.34 - (f % 3) * 0.06); c.lineWidth = half * 0.007; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * half * 0.03, y + half * 0.055 * Math.sin(Math.PI * clamp(k + 0.15))); c.stroke(); } }
  return page;
}

/** Trees that stand together, so that near ones can be drawn finer than far ones. Eight numbers for each tree: place, height, turn, a number of its own, width and kind. */
export type Grove = { mid: V2; first: number; many: number; kind: number };
export const EACH = 8, BLOCK = 80;
/** Plants the outer forest: bushes along the sand, then palms and broad trees as high as they were measured. */
export function* plant(share = 1): Parts<{ each: Float32Array; groves: Grove[] }> {
  const next = random(21), blocks = new Map<string, { mid: V2; kind: number; each: number[] }>();
  const put = (kind: number, x: number, z: number, high: number, wide: number) => {
    const i = Math.floor(x / BLOCK), j = Math.floor(z / BLOCK), key = `${i},${j},${kind}`; let b = blocks.get(key); if (!b) blocks.set(key, (b = { mid: [(i + 0.5) * BLOCK, (j + 0.5) * BLOCK], kind, each: [] }));
    b.each.push(x, ground(x, z) - 0.15, z, high, next() * 6.28, next(), wide, kind);
  };
  const m = survey(), [w, h] = MAP, free = (x: number, z: number, room: number) => cottages.every(([a, b]) => Math.abs(a - x) > room || Math.abs(b - z) > room);
  for (let j = 0; j < h; j++, yield) for (let i = 0; i < w; i++) {
    const s0 = m[j * w + i]; if (s0 < 6 || s0 > 64) continue;
    const spot = (): [number, number, number] => { const x = AREA[0] + (i + next()) * STEP, z = AREA[1] + (j + next()) * STEP; return [x, z, inland(x, z)]; };
    for (let n = 0; n < 5 * share; n++) { const [x, z, s] = spot(), high = canopy(x, z); if (s > 14.5 && s < 25 && high > 1.2 && free(x, z, 4.5)) put(0, x, z, 1.1 + next() * 1.5 + clamp((s - 15) / 8) * 1.8, 1.5 + next() * 0.5); }
    for (let n = 0; n < 3; n++) {
      const [x, z, s] = spot(), high = canopy(x, z); if (s < 17.5 || high < 2 || next() > (s < 34 ? 1 : 0.6) * share || !free(x, z, 5.5)) continue;
      if (s < 36 && next() < 0.13) put(2, x, z, clamp(high * 1.05 + 3 + next() * 3.5, 8, 19), 1); else put(1, x, z, clamp(high * (0.72 + next() * 0.45) + 1 + clamp((s - 17) / 9) * 1.5, 3.5, 17), 0.85 + next() * 0.4);
    }
  }
  const all: number[] = [], groves: Grove[] = [];
  // Strip by strip, the nearest first, so that what is hidden needn't be worked out, and blocks next to each other in the picture are next to each other in the list too.
  for (const { mid, kind, each } of [...blocks.values()].sort((a, b) => a.mid[0] - b.mid[0] || b.mid[1] - a.mid[1])) { groves.push({ mid, kind, first: all.length / EACH, many: each.length / EACH }); for (const v of each) all.push(v); }
  return { each: new Float32Array(all), groves };
}
