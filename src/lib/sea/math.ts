// Just enough vector and matrix maths for the scene. Matrices are column-major, as WebGL wants them.
export type V2 = [number, number];
export type V3 = [number, number, number];
export type Mat = Float32Array;

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => k * k * (3 - 2 * k);
export const mix3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => scale(a, 1 / (Math.hypot(...a) || 1));

export function perspective(fovY: number, aspect: number, near: number, far: number): Mat {
  const f = 1 / Math.tan(fovY / 2), d = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * d, -1, 0, 0, 2 * far * near * d, 0]);
}

export function lookAt(eye: V3, target: V3): Mat {
  const z = norm(sub(eye, target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

export function multiply(a: Mat, b: Mat): Mat {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

/** Turn about the up axis, then roll and pitch, then scale, then move. */
export function model(at: V3, size: number, yaw: number, roll: number, pitch: number): Mat {
  const [cy, sy, cr, sr, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch)];
  // yaw(y) * pitch(z) * roll(x): the hull runs along x, so pitch turns about z and roll about x.
  const m = [
    cy * cp, sp, -sy * cp,
    -cy * sp * cr + sy * sr, cp * cr, sy * sp * cr + cy * sr,
    cy * sp * sr + sy * cr, -cp * sr, -sy * sp * sr + cy * cr,
  ].map((v) => v * size);
  return new Float32Array([m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, ...at, 1]);
}

export const point = (m: Mat, [x, y, z]: V3): V3 => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

/** Undo a model() matrix for a direction or a point. The matrix is a turn times one scale. */
export function unmodel(m: Mat, v: V3, isPoint: boolean): V3 {
  const p = isPoint ? sub(v, [m[12], m[13], m[14]]) : v, k = 1 / (m[0] ** 2 + m[1] ** 2 + m[2] ** 2);
  return [(m[0] * p[0] + m[1] * p[1] + m[2] * p[2]) * k, (m[4] * p[0] + m[5] * p[1] + m[6] * p[2]) * k, (m[8] * p[0] + m[9] * p[1] + m[10] * p[2]) * k];
}

/** Small repeatable random numbers, so the fleet is the same fleet on every visit. */
export function random(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The way a boat points on the water, and its right-hand side. A larger yaw turns it to port. */
export const bow = (yaw: number): V2 => [-Math.cos(yaw), Math.sin(yaw)];
export const starboard = (yaw: number): V2 => [-Math.sin(yaw), -Math.cos(yaw)];
