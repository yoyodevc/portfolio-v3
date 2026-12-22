// The sky over Zamboanga City: where the sun really is at a given moment, how much of the moon is
// lit tonight, and the colours that go with that height of the sun.
import { clamp, mix, smooth, type V3 } from './math.ts';

const LAT = 6.91, LON = 122.07, RAD = Math.PI / 180;
/** Philippine time is always UTC+8, with no summer time. */
export const manilaHour = (at = new Date()) => (((at.getTime() / 36e5 + 8) % 24) + 24) % 24;

const days = (at: Date) => at.getTime() / 864e5 - 10957.5; // since noon on 1 January 2000

/** Height of the sun in degrees at an hour of the current day in Zamboanga. */
export function sunHeight(hour: number, today = new Date()): number {
  const midnight = Math.floor((today.getTime() + 8 * 36e5) / 864e5) * 864e5 - 8 * 36e5;
  const d = days(new Date(midnight + hour * 36e5));
  const g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(tilt) * Math.sin(l));
  const siderial = (280.46062 + 360.98564737 * d + LON) * RAD, h = siderial - ra;
  return Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(h)) / RAD;
}

/** 0 is a new moon, 0.5 a full one. */
export const moonPhase = (at = new Date()) => ((((days(at) - 5.76) / 29.530588) % 1) + 1) % 1;

export type Sky = {
  low: V3; high: V3; near: V3; deep: V3; glow: V3;
  /** Degrees over the horizon where the sun or the moon is drawn, and how solid it is. */
  height: number; disc: number; stars: number; lamp: number;
  /** Light on the boats, in linear colour: from all around, from the key light, and through the cloth. */
  ambient: V3; key: V3; through: V3; from: V3;
  ink: string;
};

type Row = [sun: number, low: string, high: string, near: string, deep: string, glow: string, height: number, disc: number, stars: number, lamp: number, ambient: V3, key: V3, through: V3, from: V3, ink: string];
const NIGHT: Row = [-32, '#27478a', '#060b26', '#14356f', '#040a20', '#e9edff', 15, 1, 1, 1, [0.06, 0.09, 0.24], [0.11, 0.17, 0.38], [0.05, 0.07, 0.2], [0.1, 0.7, 0.6], '#fff1cf'];
const DAY: Row = [27, '#f0faf6', '#6fcbe6', '#0f97b0', '#054a78', '#ffffff', 40, 0, 0, 0, [0.34, 0.38, 0.48], [0.88, 0.86, 0.8], [0.4, 0.38, 0.3], [-0.5, 0.75, 0.55], '#0a1d52'];
const at = (row: Row, sun: number): Row => [sun, ...row.slice(1)] as Row;
// Everything between two rows is mixed. The morning is pink, the evening is orange.
const morning: Row[] = [
  NIGHT, at(NIGHT, -15),
  [-6, '#7b70ab', '#2b2f6b', '#3b4a86', '#101a44', '#ffd9c0', -3, 0, 0.5, 0.7, [0.16, 0.16, 0.32], [0.3, 0.26, 0.42], [0.3, 0.18, 0.2], [-0.4, 0.4, 0.6], '#fff1cf'],
  [-1, '#ffd6b8', '#ef9fb4', '#4a7fa6', '#1b2a5e', '#fff0c9', 0.6, 1, 0, 0.25, [0.3, 0.27, 0.4], [0.8, 0.58, 0.5], [0.75, 0.42, 0.25], [-0.6, 0.3, 0.6], '#2a1147'],
  [9, '#ffeed6', '#ffc3b0', '#2f8aae', '#0f3c74', '#fff6dc', 6, 1, 0, 0, [0.32, 0.32, 0.44], [0.88, 0.76, 0.64], [0.6, 0.42, 0.26], [-0.6, 0.5, 0.6], '#0a1d52'],
  DAY, at(DAY, 90),
];
const evening: Row[] = [
  NIGHT,
  [-14, '#5a5fa8', '#141a4e', '#27336f', '#080d2e', '#ffd9b0', -6, 0, 0.7, 0.9, [0.1, 0.11, 0.28], [0.18, 0.18, 0.38], [0.15, 0.1, 0.2], [-0.2, 0.6, 0.6], '#fff1cf'],
  [-7, '#a05883', '#43357e', '#4d3f7c', '#141040', '#ffd0a0', -5, 0, 0.25, 0.7, [0.18, 0.14, 0.32], [0.42, 0.28, 0.36], [0.5, 0.24, 0.2], [-0.4, 0.4, 0.6], '#fff1cf'],
  [-1, '#ffc46e', '#f0615c', '#8a4d7c', '#23164f', '#ffe9b0', 0.2, 1, 0, 0.35, [0.3, 0.2, 0.34], [0.92, 0.52, 0.34], [0.95, 0.48, 0.22], [-0.6, 0.3, 0.6], '#2b0a3d'],
  [8, '#ffe6b8', '#ffb851', '#1b6a9e', '#07265a', '#fff3cf', 4.6, 1, 0, 0, [0.3, 0.31, 0.44], [0.9, 0.76, 0.56], [0.7, 0.45, 0.22], [-0.62, 0.45, 0.6], '#0a1d52'],
  [18, '#fff0d2', '#ffd37a', '#0d6fa8', '#052a5e', '#fff6dc', 8, 1, 0, 0, [0.3, 0.33, 0.46], [0.86, 0.8, 0.68], [0.55, 0.42, 0.25], [-0.62, 0.52, 0.6], '#0a1d52'],
  at(DAY, 40), at(DAY, 90),
];

const rgb = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as V3;
function blend<T extends number | string | V3>(a: T, b: T, k: number): number | V3 {
  if (typeof a === 'number') return mix(a, b as number, k);
  const [x, y] = (typeof a === 'string' ? [rgb(a), rgb(b as string)] : [a, b]) as [V3, V3];
  return x.map((v, i) => mix(v, y[i], k)) as V3;
}

const light = (c: V3) => c.reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), 0);
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** The ink that reads better on the worst part of a sky. */
function best(one: string, other: string, low: V3, high: V3) {
  const worst = (ink: string) => Math.min(...[low, high].map((c) => contrast(light(rgb(ink)), light(c))));
  return worst(one) >= worst(other) ? one : other;
}

export function skyAt(hour: number, today = new Date()): Sky {
  const sun = sunHeight(hour, today), rows = hour < 12 ? morning : evening;
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1][0] <= sun) i++;
  const a = rows[i], b = rows[i + 1], turns = a[14] !== b[14], along = clamp((sun - a[0]) / (b[0] - a[0]));
  // Where the words change from dark to light, the sky passes quickly: halfway, neither is easy to read.
  const k = smooth(turns ? clamp((along - 0.5) * 3 + 0.5) : along);
  const v = (n: number) => blend(a[n] as V3, b[n] as V3, k), n = (j: number) => v(j) as unknown as number;
  // The sun and the moon take turns: each fades out where it stands instead of sliding into the other.
  const swap = a[8] !== b[8], near = k < 0.5 ? a : b;
  return {
    low: v(1) as V3, high: v(2) as V3, near: v(3) as V3, deep: v(4) as V3, glow: v(5) as V3,
    height: swap && a[7] !== b[7] ? (a[7] ? a[6] : b[6]) : n(6), disc: n(7), stars: n(8), lamp: n(9),
    ambient: v(10) as V3, key: v(11) as V3, through: v(12) as V3, from: v(13) as V3, ink: turns ? best(a[14], b[14], v(1) as V3, v(2) as V3) : near[14],
  };
}
