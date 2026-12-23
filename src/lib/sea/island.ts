// Great Santa Cruz Island, off Zamboanga City: long, flat and green, with a beach that is pink from
// ground-up red coral. Not to scale and much closer than it really is, but it has the right parts:
// a sandbar that runs out to the west, clear shallow water over the reef, palms and a few cottages.
import { add, clamp, cross, mix, norm, random, scale, smooth, sub, type V3 } from './math.ts';

/** The middle line of the island from west to east, and how far the land reaches from it. */
const spine: [x: number, z: number, wide: number][] = [[-228, -238, 3], [-178, -250, 6], [-128, -258, 9], [-84, -276, 17], [-34, -302, 40], [50, -326, 60], [150, -338, 66], [236, -330, 38]];
/** The piece of sea it lies in: left, far edge, width, depth. */
export const AREA = [-290, -460, 600, 280] as const;
/** Where trees start to grow. West of it there is only sand. */
const TREES = -52;
/** Where a boat can lie off the sandbar. */
export const LANDING: [number, number] = [-206, -219];

const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

/** Metres to the water's edge: less than 0 at sea, more on land. */
export function inland(x: number, z: number): number {
  let most = -Infinity;
  for (let i = 0; i + 1 < spine.length; i++) {
    const [ax, az, aw] = spine[i], [bx, bz, bw] = spine[i + 1], k = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    most = Math.max(most, mix(aw, bw, k) - Math.hypot(x - mix(ax, bx, k), z - mix(az, bz, k)));
  }
  const rough = (noise(x * 0.028 + 3, z * 0.028) - 0.5) * 22 + (noise(x * 0.09, z * 0.09 + 5) - 0.5) * 6;
  return most + rough * clamp((x + 242) / 170);
}
/** The way to the land, as a direction of length 1. */
export function shoreward(x: number, z: number): [number, number] {
  const a = inland(x + 2, z) - inland(x - 2, z), b = inland(x, z + 2) - inland(x, z - 2), d = Math.hypot(a, b) || 1;
  return [a / d, b / d];
}
/** Height of the ground. A beach, low dunes, and under water a shallow reef that drops off. */
export function ground(x: number, z: number): number {
  const s = inland(x, z);
  if (s < 0) return -1.7 * (1 - Math.exp(s / 11)) + Math.min(s + 34, 0) * 0.14;
  return 3.8 * (1 - Math.exp(-s / 13)) + clamp((s - 16) / 40) * (1.2 + 1.6 * noise(x * 0.05, z * 0.05));
}

/** The ground as a picture, so the water knows how deep it is. One byte is 1/20 of a metre, from -9. */
export const MAP: [number, number] = [300, 140];
export function depths(): Uint8Array {
  const [w, h] = MAP, out = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[j * w + i] = clamp((ground(AREA[0] + ((i + 0.5) / w) * AREA[2], AREA[1] + ((j + 0.5) / h) * AREA[3]) + 9) * 20, 0, 255);
  return out;
}

const color = (h: string): V3 => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as V3;
/** Three numbers for the place, three for the normal, three for the colour. A colour of -1 is bare ground. */
export function buildLand(): Float32Array {
  const out: number[] = [], tri = (c: V3, ...p: V3[]) => { const n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0]))); for (const v of p) out.push(...v, ...n, ...c); };
  const X = 232, Z = 74, bare: V3 = [-1, -1, -1];
  const at = (i: number, j: number): V3 => { const x = mix(-258, 292, i / X), z = mix(-424, -226, j / Z); return [x, ground(x, z), z]; };
  const slope = ([x, , z]: V3): V3 => norm([ground(x - 1.5, z) - ground(x + 1.5, z), 3, ground(x, z - 1.5) - ground(x, z + 1.5)]);
  const grid = Array.from({ length: Z + 1 }, (_, j) => Array.from({ length: X + 1 }, (_, i) => { const p = at(i, j); return { p, n: slope(p) }; }));
  for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) {
    const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i], grid[j + 1][i + 1]];
    if (Math.max(a.p[1], b.p[1], c.p[1], d.p[1]) < -0.7) continue;
    for (const v of [a, c, b, b, c, d]) out.push(...v.p, ...v.n, ...bare);
  }
  // Cottages on posts, with a roof of palm leaves, along the south beach.
  const box = (c: V3, [x0, y0, z0]: V3, [x1, y1, z1]: V3) => { const P = (i: number): V3 => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]; for (const [a, b, d, e] of [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 7, 3], [0, 4, 2, 6], [6, 7, 2, 3]]) { tri(c, P(a), P(b), P(d)); tri(c, P(d), P(b), P(e)); } };
  for (const [x, wide] of [[-40, 5], [-22, 4.4], [4, 6.5], [26, 4.4], [47, 5], [78, 7], [104, 4.6]] as const) {
    let z = -240; while (inland(x, z) < 9 && z > -330) z -= 0.5;
    const y = ground(x, z), w = wide / 2, top = y + 4.1, r = w + 1;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(color('#6d4a2a'), [x + sx * w * 0.9 - 0.12, y - 1, z + sz * w * 0.7 - 0.12], [x + sx * w * 0.9 + 0.12, top, z + sz * w * 0.7 + 0.12]);
    box(color('#a5713f'), [x - w, y + 1, z - w * 0.8], [x + w, y + 1.25, z + w * 0.8]); box(color('#c08a52'), [x - w, y + 1.25, z - w * 0.8], [x + w, y + 2.2, z - w * 0.1]);
    const c: V3[] = [[x - r, top - 0.5, z + r * 0.9], [x + r, top - 0.5, z + r * 0.9], [x + r, top - 0.5, z - r * 0.9], [x - r, top - 0.5, z - r * 0.9]], a: V3 = [x - w * 0.45, top + 1.9, z], b: V3 = [x + w * 0.45, top + 1.9, z], roof = color('#b08a4e');
    tri(roof, c[0], c[1], b); tri(roof, c[0], b, a); tri(roof, c[1], c[2], b); tri(roof, c[2], c[3], a); tri(roof, c[2], a, b); tri(roof, c[3], c[0], a);
  }
  return new Float32Array(out);
}

/** A palm of height 1: a trunk that leans a little and fronds that hang. The last number is how much the wind moves it. */
export function buildPalm(): Float32Array {
  const out: number[] = [], put = (p: V3, n: V3, c: V3, k: number) => out.push(...p, ...n, ...c, k), bark = color('#8a7358'), leaf = color('#3f8f3a'), tip = color('#9db24a');
  const stem = (k: number): V3 => [0.16 * k * k, k * 0.92, 0], round = 5, high = 6;
  for (let i = 0; i < high; i++) for (let j = 0; j < round; j++) {
    const v = (a: number, b: number) => { const k = a / high, t = (b / round) * 6.2832, r = mix(0.022, 0.011, k), n: V3 = [Math.cos(t), 0, Math.sin(t)]; put(add(stem(k), scale(n, r)), n, bark, k * k * 0.35); };
    v(i, j); v(i + 1, j); v(i, j + 1); v(i, j + 1); v(i + 1, j); v(i + 1, j + 1);
  }
  const head = stem(1), many = 13;
  for (let f = 0; f < many; f++) {
    const t = (f / many) * 6.2832 + (f % 2) * 0.2, up = f % 3 === 0 ? 0.55 : f % 3 === 1 ? 0.2 : -0.05, out_: V3 = [Math.cos(t), 0, Math.sin(t)], side: V3 = [-out_[2], 0, out_[0]], long = 0.36 + (f % 4) * 0.02;
    const rib = (k: number): V3 => add(add(head, scale(out_, long * (k - 0.16 * k * k))), [0, long * (up * k - (0.72 + up * 0.5) * k * k), 0]), wide = (k: number) => 0.058 * Math.sin(Math.PI * clamp(k * 0.9 + 0.08)) ** 0.7;
    const S = 5; for (let s = 0; s < S; s++) for (const w of [-1, 1]) {
      const p = (k: number, e: number) => add(rib(k), add(scale(side, e * wide(k)), [0, -Math.abs(e) * wide(k) * 0.75, 0])), a = s / S, b = (s + 1) / S, n = norm([side[0] * w * 0.5 + out_[0] * 0.2, 1, side[2] * w * 0.5 + out_[2] * 0.2]), c = (k: number): V3 => [0, 1, 2].map((q) => mix(leaf[q], tip[q], k * k * 0.7)) as V3;
      for (const [k, e] of [[a, 0], [b, 0], [a, w], [a, w], [b, 0], [b, w]]) put(p(k, e), n, c(k), 0.35 + k * 0.65);
    }
  }
  return new Float32Array(out);
}
/** One round tree top, to be squashed, turned and roughened for each tree. */
export function buildCrown(): Float32Array {
  const g = (1 + Math.sqrt(5)) / 2, V = ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as V3[]).map(norm), out: number[] = [], c = color('#2f7a35');
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((f) => f.map((i) => V[i]));
  for (let n = 0; n < 1; n++) F = F.flatMap(([a, b, d]) => { const m = [norm(add(a, b)), norm(add(b, d)), norm(add(d, a))]; return [[a, m[0], m[2]], [m[0], b, m[1]], [m[2], m[1], d], m]; });
  for (const f of F) for (const p of f) out.push(...p, ...p, ...c, 0.4);
  return new Float32Array(out);
}

/** Where the trees stand: place, height, turn and a number of its own for each. */
export function plant(share = 1): { palms: Float32Array; crowns: Float32Array } {
  const next = random(21), palms: number[] = [], crowns: number[] = [];
  for (let n = 0; n < 9000 && palms.length / 6 < 330 * share; n++) {
    const x = mix(TREES - 6, 276, next()), z = mix(-410, -236, next()), s = inland(x, z);
    if (s < 11 || s > 34 || (s > 22 && next() < 0.55) || (z < -330 && next() < 0.7)) continue;
    palms.push(x, ground(x, z) - 0.2, z, (11 + next() * 8) * clamp(0.62 + (x - TREES) / 60, 0.62, 1), next() * 6.28, next());
  }
  for (let n = 0; n < 9000 && crowns.length / 6 < 620 * share; n++) {
    const x = mix(TREES, 276, next()), z = mix(-410, -240, next()), s = inland(x, z), low = s < 24;
    if (s < 17 || (low && next() < 0.5)) continue;
    const size = low ? 1.8 + next() * 1.6 : 3.6 + next() * 3.4; crowns.push(x, ground(x, z) + size * (low ? 0.5 : 0.9), z, size, next() * 6.28, next());
  }
  return { palms: new Float32Array(palms), crowns: new Float32Array(crowns) };
}
