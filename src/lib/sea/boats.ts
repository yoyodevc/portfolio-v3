// The vinta: a narrow painted hull with an outrigger on each side, bamboo spars and a striped sail.
// Built once as a mesh in the boat's own space: the hull runs along x from -1 (bow) to 1 (stern).
import { cross, norm, sub, type V3 } from './math.ts';

export const RED = '#e3122d', YELLOW = '#ffc20e', GREEN = '#009a5b', BLUE = '#0b4fc4', WHITE = '#fbfaf5', ORANGE = '#ff6b1a', PINK = '#d6187f', CYAN = '#17a7d8', NIGHT = '#1b1d3a';

export type Stripe = [colour: string, width: number];
export type Paint = {
  stripes: Stripe[];
  /** 0 is plain stripes, 1 adds a row of points under the yard, 2 a lower panel cut on the diagonal. */
  kind: 0 | 1 | 2;
  /** The two colours of the points, for kind 1. */
  points?: [string, string];
  /** Rail, band and bottom of the hull. */
  trim: [string, string, string];
};
export type Boat = Paint & { at: [x: number, z: number]; size: number; yaw: number; seed: number };

// Lower mast side, lower free side, upper free side, upper mast side.
export const SAIL: V3[] = [[-0.42, 0.20, 0.07], [0.62, 0.13, -0.09], [0.80, 1.33, -0.09], [-0.52, 1.01, 0.07]];
/** Rough width and height of the sail, for the weave and the hem. */
export const SAIL_SPAN: [number, number] = [1.18, 1.05];

const linear = (h: string): V3 => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as V3;
export { linear };

/** Each corner is a place, a direction, a colour, a spot on the painted band, and how far it turns with the boom. */
export function buildRig(fine: boolean): Float32Array {
  const out: number[] = [];
  let turns: [number, number] = [0, 0]; // for the start and the end of the next tube
  const put = (p: V3, n: V3, c: V3, m: [number, number], k = 0) => out.push(...p, ...n, ...c, ...m, k);
  type Point = { p: V3; m: [number, number] };
  // Turns a grid of points into triangles with smooth normals.
  const skin = (rows: Point[][], c: V3, flip = 1) => {
    const normal = (i: number, j: number) => {
      const a = rows[Math.min(i + 1, rows.length - 1)][j].p, b = rows[Math.max(i - 1, 0)][j].p;
      const d = rows[i][Math.min(j + 1, rows[i].length - 1)].p, e = rows[i][Math.max(j - 1, 0)].p;
      return norm(cross(sub(a, b), sub(d, e))).map((v) => v * flip) as V3;
    };
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++)
      for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i, j + 1], [i + 1, j], [i + 1, j + 1]]) put(rows[a][b].p, normal(a, b), c, rows[a][b].m);
  };
  const tube = (path: V3[], r0: number, r1: number, colour: string) => {
    const sides = fine ? 8 : 4, c = linear(colour), rings = path.map((p, i) => {
      const along = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])), side = norm(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), over = cross(side, along), r = r0 + (r1 - r0) * (i / (path.length - 1));
      return Array.from({ length: sides + 1 }, (_, k) => { const a = (k / sides) * Math.PI * 2, n = [0, 1, 2].map((q) => side[q] * Math.cos(a) + over[q] * Math.sin(a)) as V3; return { p: p.map((v, q) => v + n[q] * r) as V3, n }; });
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++)
      for (const [v, r] of [[rings[i][k], i], [rings[i + 1][k], i + 1], [rings[i][k + 1], i], [rings[i][k + 1], i], [rings[i + 1][k], i + 1], [rings[i + 1][k + 1], i + 1]] as const) put(v.p, v.n, c, [-1, 0], turns[0] + ((turns[1] - turns[0]) * r) / (rings.length - 1));
  };

  // Hull: widest in the middle, swept up to a point at both ends.
  const LONG = fine ? 56 : 18, ROUND = fine ? 14 : 6;
  const top = (x: number) => 0.095 + 0.12 * Math.abs(x) ** 2.6 + 0.085 * Math.abs(x) ** 12;
  const wide = (x: number) => 0.155 * Math.max(1 - x * x, 0) ** 0.55 + 0.004;
  const deep = (x: number) => 0.16 * Math.max(1 - Math.abs(x) ** 3.4, 0) ** 0.72 + 0.012;
  const section = (shrink: number, plain: boolean) => Array.from({ length: LONG + 1 }, (_, i) => {
    const u = i / LONG, x = (u * 2 - 1) * (plain ? 0.985 : 1);
    return Array.from({ length: ROUND + 1 }, (_, j) => {
      const a = (j / ROUND) * Math.PI, z = Math.cos(a), y = Math.sin(a) ** 0.7;
      return { p: [x, top(x) - deep(x) * y * shrink, Math.sign(z) * Math.abs(z) ** 0.8 * wide(x) * shrink] as V3, m: (plain ? [-1, 0] : [u, (y * deep(x)) / 0.172]) as [number, number] };
    });
  });
  skin(section(1, false), [1, 1, 1]);
  skin(section(0.86, true), linear('#8a5a30'), -1);
  const wood = '#d9a441', bamboo = '#e3b453';
  for (const s of [-1, 1]) {
    tube(Array.from({ length: fine ? 29 : 9 }, (_, i) => { const x = (i / (fine ? 28 : 8)) * 1.98 - 0.99; return [x, top(x) + 0.004, s * wide(x)] as V3; }), 0.008, 0.008, wood);
    tube([[-0.92, 0.085, s * 0.70], [-0.78, 0.035, s * 0.71], [-0.60, 0.012, s * 0.72], [0.62, 0.012, s * 0.72], [0.80, 0.03, s * 0.71], [0.90, 0.055, s * 0.70]], 0.012, 0.012, bamboo);
  }
  for (const x of [-0.34, 0.06, 0.46]) tube(Array.from({ length: fine ? 17 : 7 }, (_, i) => { const k = (i / (fine ? 16 : 6)) * 2 - 1; return [x + 0.04 * k * k, 0.165 - 0.145 * Math.abs(k) ** 2.2, k * 0.74] as V3; }), 0.009, 0.009, bamboo);

  // Mast, yard and boom, then the ropes.
  const [bl, br, tr, tl] = SAIL, along = (a: V3, b: V3, k: number) => a.map((v, i) => v + (b[i] - v) * k) as V3;
  const head = along(tl, tr, 0.42), foot: V3 = [-0.13, 0.02, -0.035];
  head[1] += 0.06; head[2] = -0.035;
  tube([foot, head], 0.016, 0.010, '#8a5a23');
  turns = [1, 1];
  tube([along(tl, tr, -0.06), along(tl, tr, 0.4), along(tl, tr, 1.07)], 0.011, 0.007, wood);
  tube([along(bl, br, -0.06), along(bl, br, 0.4), along(bl, br, 1.06)], 0.011, 0.007, wood);
  const rope = '#6a5238';
  turns = [1, 0]; // this rope runs from the boom to the hull, so only one end turns
  tube([br, [0.93, 0.2, 0]], 0.0024, 0.0024, rope);
  turns = [0, 0];
  tube([head, [-0.95, 0.27, 0]], 0.0022, 0.0022, rope);
  tube([head, [0.95, 0.27, 0]], 0.0022, 0.0022, rope);
  return new Float32Array(out);
}

// Sail patterns. The first three are the boats at the top of the home page.
export const paints: Record<'morning' | 'fiesta' | 'garden' | 'ember' | 'reef' | 'night', Paint> = {
  morning: { kind: 0, stripes: [[GREEN, 1], [WHITE, 0.6], [RED, 1], [YELLOW, 1], [BLUE, 1], [WHITE, 0.6], [ORANGE, 1]], trim: [WHITE, RED, NIGHT] },
  fiesta: { kind: 1, stripes: [[BLUE, 1], [YELLOW, 0.8], [WHITE, 0.5], [PINK, 1], [ORANGE, 0.8], [WHITE, 0.5], [CYAN, 1]], points: [RED, YELLOW], trim: [YELLOW, BLUE, RED] },
  garden: { kind: 0, stripes: [[RED, 1.2], [YELLOW, 1], [WHITE, 0.4], [GREEN, 1.1], [WHITE, 0.4], [BLUE, 1.2], [ORANGE, 0.9], [RED, 0.8]], trim: [WHITE, RED, BLUE] },
  // One for each case study.
  ember: { kind: 1, stripes: [[RED, 1.4], [ORANGE, 0.9], [YELLOW, 0.9], [WHITE, 0.35], [RED, 1.5], [PINK, 0.8], [WHITE, 0.35], [ORANGE, 1.2], [RED, 1]], points: [YELLOW, RED], trim: [WHITE, RED, NIGHT] },
  reef: { kind: 0, stripes: [[GREEN, 1.3], [WHITE, 0.35], [CYAN, 0.8], [GREEN, 1.2], [YELLOW, 0.7], [WHITE, 0.35], [BLUE, 1], [GREEN, 1.4]], trim: [YELLOW, GREEN, BLUE] },
  night: { kind: 2, stripes: [[BLUE, 1.4], [CYAN, 0.9], [WHITE, 0.35], [BLUE, 1.2], [YELLOW, 0.7], [WHITE, 0.35], [PINK, 0.7], [BLUE, 1.5], [CYAN, 0.8]], trim: [WHITE, BLUE, RED] },
};
