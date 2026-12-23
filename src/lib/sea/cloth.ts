// A sheet of cloth as points held together by threads. It hangs from the yard and the boom, the wind
// fills it, and you can take hold of it. Positions are kept in the boat's own space.
import { atOnce, type Parts } from './parts.ts';
import { mix, type V3 } from './math.ts';

export const COLS = 30, ROWS = 24;
const N = COLS * ROWS;
/** The threads are a little longer than the frame, so there is something for the wind to fill. */
const SLACK = 1.055;

const shapes = new WeakMap<V3[], Float32Array>();
const gusts = new Float64Array(COLS);

export class Cloth {
  /** How far each point has moved from where it would hang flat: x, y, z and one spare for the texture. */
  readonly moved = new Float32Array(N * 4);
  private now = new Float32Array(N * 3);
  private old = new Float32Array(N * 3);
  private flat = new Float32Array(N * 3);
  private threads: { a: Uint16Array; b: Uint16Array; rest: Float32Array };
  private held: { i: number; to: V3 } | null = null;
  private clock: number;

  constructor(private corners: V3[], seed: number, full = true) {
    this.clock = seed * 50;
    for (let r = 0, k = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (let n = 0; n < 3; n++, k++) {
      const u = c / (COLS - 1), v = r / (ROWS - 1);
      this.flat[k] = mix(mix(corners[0][n], corners[1][n], u), mix(corners[3][n], corners[2][n], u), v);
      this.now[k] = this.old[k] = this.flat[k] + (n === 2 ? 0.16 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) : 0);
    }
    const a: number[] = [], b: number[] = [], rest: number[] = [];
    const tie = (i: number, j: number) => { a.push(i); b.push(j); rest.push(SLACK * Math.hypot(...[0, 1, 2].map((n) => this.flat[i * 3 + n] - this.flat[j * 3 + n]))); };
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (c + 1 < COLS) tie(i, i + 1);
      if (r + 1 < ROWS) tie(i, i + COLS);
      if (c + 1 < COLS && r + 1 < ROWS) { tie(i, i + COLS + 1); tie(i + 1, i + COLS); }
      if (c + 2 < COLS) tie(i, i + 2);
      if (r + 2 < ROWS) tie(i, i + 2 * COLS);
    }
    this.threads = { a: new Uint16Array(a), b: new Uint16Array(b), rest: new Float32Array(rest) };
    if (full) atOnce(this.fill());
  }
  /** Lets the wind fill it. Sails of the same cut start from the same shape and then go their own way. */
  *fill(): Parts<void> {
    const filled = shapes.get(this.corners);
    if (filled) { this.now.set(filled); this.old.set(filled); }
    for (let i = filled ? 80 : 0; i < 90; i++, yield) { if (i === 80 && !filled) shapes.set(this.corners, this.now.slice()); this.step(0.6); }
  }

  /** Moves the cloth on by 1/60 of a second. `side` is 1 when the wind fills it, -1 when it fills the other way, and near 0 it flaps. */
  step(wind: number, side = 1) {
    const { now, old, moved, flat, threads: { a, b, rest } } = this, t = (this.clock += 1 / 60);
    const flap = (1 - Math.abs(side)) * 1.5, across = gusts; for (let c = 0; c < COLS; c++) across[c] = 0.62 + 0.30 * Math.sin(t * 1.1 + (c / (COLS - 1)) * 2.2);
    for (let r = 1; r < ROWS - 1; r++) for (let c = 0, v = r / (ROWS - 1), high = 0.6 + 0.4 * Math.sin(t * 0.7 + v * 4); c < COLS; c++) {
      const i = r * COLS + c, k = i * 3, u = c / (COLS - 1);
      const left = c ? k - 3 : k, right = c < COLS - 1 ? k + 3 : k, down = k - COLS * 3, up = k + COLS * 3;
      const ax = now[right] - now[left], ay = now[right + 1] - now[left + 1], az = now[right + 2] - now[left + 2];
      const bx = now[up] - now[down], by = now[up + 1] - now[down + 1], bz = now[up + 2] - now[down + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l;
      // Gusts run across the sail from the mast to the free edge, which moves the most.
      const gust = across[c] + (0.18 + 0.45 * u) * Math.sin(u * 8.5 - t * 5.2 + v * 3.1) * high;
      const vx = now[k] - old[k], vy = now[k + 1] - old[k + 1], vz = now[k + 2] - old[k + 2];
      const blow = ((gust * side + (flap ? flap * u * Math.sin(u * 7 - t * 13 + v * 2.5) : 0)) * (0.35 + wind) * 0.0016 * nz + 0.0002 * nx) - (vx * nx + vy * ny + vz * nz) * 0.03;
      old[k] = now[k]; old[k + 1] = now[k + 1]; old[k + 2] = now[k + 2];
      now[k] += vx * 0.985 + nx * blow; now[k + 1] += vy * 0.985 + ny * blow - 0.00012; now[k + 2] += vz * 0.985 + nz * blow;
    }
    if (this.held) for (let n = 0; n < 3; n++) { const k = this.held.i * 3 + n; now[k] += (this.held.to[n] - now[k]) * 0.35; }
    for (let pass = 0; pass < 5; pass++) for (let e = 0; e < a.length; e++) {
      const i = a[e] * 3, j = b[e] * 3, dx = now[j] - now[i], dy = now[j + 1] - now[i + 1], dz = now[j + 2] - now[i + 2];
      // Math.hypot would be several times slower, and this runs twenty thousand times for each picture.
      const dd = dx * dx + dy * dy + dz * dz; if (dd <= rest[e] * rest[e]) continue; // cloth pulls, it never pushes
      const d = Math.sqrt(dd), far = d - rest[e], fi = a[e] < COLS || a[e] >= N - COLS ? 0 : 1, fj = b[e] < COLS || b[e] >= N - COLS ? 0 : 1, w = fi + fj; // the edges at the yard and the boom stay put
      if (!w) continue;
      const s = (far / d / w) * 0.92;
      now[i] += dx * s * fi; now[i + 1] += dy * s * fi; now[i + 2] += dz * s * fi;
      now[j] -= dx * s * fj; now[j + 1] -= dy * s * fj; now[j + 2] -= dz * s * fj;
    }
    for (let i = 0, j = 0, k = 0; i < N; i++, j += 4, k += 3) { moved[j] = now[k] - flat[k]; moved[j + 1] = now[k + 1] - flat[k + 1]; moved[j + 2] = now[k + 2] - flat[k + 2]; }
  }

  /** Takes hold of the point nearest to a spot on the sail, from 0 to 1 across and up. */
  grab(u: number, v: number): V3 {
    const c = Math.round(Math.min(Math.max(u, 0), 1) * (COLS - 1)), r = Math.min(Math.max(Math.round(v * (ROWS - 1)), 2), ROWS - 3), i = r * COLS + c;
    const at = [0, 1, 2].map((n) => this.now[i * 3 + n]) as V3;
    this.held = { i, to: at };
    return at;
  }
  pull(to: V3) { if (this.held) this.held.to = to; }
  release() { this.held = null; }

  /** A puff of air at one spot. */
  puff(u: number, v: number, force: number) {
    for (let r = 1; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) {
      const d = (c / (COLS - 1) - u) ** 2 + (r / (ROWS - 1) - v) ** 2;
      this.old[(r * COLS + c) * 3 + 2] -= force * Math.exp(-d * 28);
    }
  }
}
