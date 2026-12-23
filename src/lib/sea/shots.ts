// The places the camera can stand, and who is on the water there.
import { YELLOW, WHITE, RED, GREEN, BLUE, ORANGE, PINK, CYAN, NIGHT, paints, type Boat, type Paint } from './boats.ts';
import { inland } from './island.ts';
import { clamp, mix, mix3, random, smooth, type V3 } from './math.ts';

export type Camera = { eye: V3; target: V3 };
export type ShotName = 'home' | 'harbour' | 'drrmo-eams' | 'personal-password' | 'lot-selector' | 'now' | 'missing';
export type Shot = {
  /** Hour of the day. Left out, the sky follows the clock in Zamboanga. */
  hour?: number;
  /** Where the sun and the moon stand, in degrees left (-) or right of straight ahead. */
  sun: (aspect: number) => number;
  /** Lowers the sun where it would stand behind the words. */
  sink?: (aspect: number) => number;
  moon?: (aspect: number) => [across: number, height: number];
  /** Boats with a simulated sail, at most three. Nearest last. */
  boats: (aspect: number) => Boat[];
  /** More boats, far off or many. */
  fleet?: (aspect: number) => Boat[];
  /** One light on the water for each of the students. */
  crowd?: number;
  camera: (aspect: number, progress: number) => Camera;
  calm: (aspect: number) => number;
  /** For how many seconds the wind has been blowing already, so that each page has its own clouds. */
  blown?: number;
  /** Great Santa Cruz Island lies in the background. */
  island?: true;
};

export const FOV = 34, TAN = Math.tan((FOV / 2) * (Math.PI / 180));
const tall = (a: number) => a < 0.8;

/** A camera that stands at `eye` and has the horizon at `line`, from -1 (bottom) to 1 (top). */
const level = (eye: V3, line: number, turn = 0): Camera => ({ eye, target: [eye[0] + Math.sin(turn) * 10, eye[1] - line * TAN * 10, eye[2] - Math.cos(turn) * 10] });
/** Puts a boat of a certain size where it should appear on screen, for a level camera at `eye`. */
const put = (paint: Paint, seed: number, size: number, x: number, s: number, aspect: number, yaw: number, eye: V3 = [0, 1, 0]): Boat => {
  const half = size / s, far = half / TAN;
  return { ...paint, seed, size, yaw, at: [eye[0] + x * aspect * half, eye[2] - far] };
};

/** High over the fleet, with the horizon a third of the way down. */
export const HORIZON = 0.56;
const OVER: Camera = { eye: [-16, 17, -44], target: [-16 + 10 * Math.sin(0.27), 17 - 10 * HORIZON * TAN, -44 - 10 * Math.cos(0.27)] };
const lift = (p: number) => smooth(clamp(p));

// Thirty boats for the thirty-plus people in the office: scattered evenly on what the high camera sees.
const patterns = Object.values(paints);
const trims: Paint['trim'][] = [[WHITE, RED, NIGHT], [YELLOW, BLUE, RED], [WHITE, GREEN, BLUE], [YELLOW, PINK, NIGHT], [WHITE, ORANGE, BLUE], [WHITE, BLUE, RED]];
const bolts = [[RED, YELLOW, GREEN, BLUE, ORANGE, WHITE], [BLUE, WHITE, CYAN, YELLOW, PINK], [PINK, YELLOW, ORANGE, WHITE, RED], [GREEN, WHITE, YELLOW, RED, BLUE], [ORANGE, WHITE, BLUE, YELLOW, GREEN, PINK]];
export const FLEET = 30;
function fleet(aspect: number): Boat[] {
  const next = random(12), out: Boat[] = [], wide = !tall(aspect), fwd = [OVER.target[0] - OVER.eye[0], OVER.target[1] - OVER.eye[1], OVER.target[2] - OVER.eye[2]];
  const len = Math.hypot(...fwd), f = fwd.map((v) => v / len), flat = Math.hypot(f[0], f[2]), r = [-f[2] / flat, 0, f[0] / flat], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  // Where there is little water between the camera and the island they may lie a little closer together.
  for (let tries = 0; out.length < FLEET && tries < 9000; tries++) {
    const close = tries < 3000 ? 1 : tries < 6000 ? 0.8 : 0.66;
    const x = wide ? mix(-0.05, 1.02, next()) : mix(-0.95, 0.95, next()), y = wide ? mix(-0.80, HORIZON - 0.05, next() ** 0.7) : mix(-0.20, HORIZON - 0.05, next() ** 0.8);
    const d = [0, 1, 2].map((i) => f[i] + r[i] * x * aspect * TAN + u[i] * y * TAN), k = OVER.eye[1] / -d[1], at: [number, number] = [OVER.eye[0] + d[0] * k, OVER.eye[2] + d[2] * k];
    // Keep room between them, both on the water and on screen.
    if (d[1] >= 0 || k > 420 || inland(...at) > -22 || out.some((b) => Math.hypot(b.at[0] - at[0], (b.at[1] - at[1]) * 0.8) < (7.5 + k * 0.012) * close)) continue;
    const set = bolts[Math.floor(next() * bolts.length)], from = Math.floor(next() * set.length), base = patterns[Math.floor(next() * patterns.length)];
    out.push({ ...base, stripes: next() < 0.45 ? base.stripes : Array.from({ length: 7 }, (_, i) => [set[(i + from) % set.length], 0.6 + next() * 0.8]), trim: trims[Math.floor(next() * trims.length)], at, size: 3.1 + next() * 0.6, yaw: 0.28 + (next() - 0.5) * 0.35, seed: next() });
  }
  return out.sort((a, b) => a.at[1] - b.at[1]);
}

const cover = (paint: Paint, hour: number, sun: number, seed: number): Shot => ({
  hour, sun: (a) => (tall(a) ? -4 : sun), moon: (a) => (tall(a) ? [-3, 3.4] : [sun, 9.5]),
  boats: (a) => tall(a) ? [put(paint, seed, 3.4, 0.50, 0.42, a, 0.36)] : [put(paint, seed, 3.4, Math.min(0.56, 0.42 + a * 0.05), 0.92, a, 0.36)],
  camera: (a, p) => { const c = level([0, 1, 0], tall(a) ? 0.10 : -0.10); return { eye: [c.eye[0] - p * 1.2, c.eye[1] + p * 2.4, c.eye[2] - p * 1.5], target: [c.target[0], c.target[1] + p * 0.8, c.target[2]] }; },
  calm: (a) => (tall(a) ? 0.85 : 0.35), blown: seed * 5000,
});

export const shots: Record<ShotName, Shot> = {
  // The top of the home page. Scrolling flies the camera from the water's edge to high over the fleet.
  home: {
    sun: (a) => (tall(a) ? -2.2 : -2.2), sink: (a) => (tall(a) ? 0.42 : 1), moon: (a) => (tall(a) ? [-5.4, 2.6] : [1.6, 11.6]),
    boats: (a) => tall(a)
      ? [put(paints.morning, 0.3, 3, -0.36, 0.165, a, 0.30), put(paints.garden, 0.11, 3.4, 0.66, 0.44, a, 0.34)]
      : [put(paints.morning, 0.3, 3, -0.08, 0.25, a, 0.30), put(paints.fiesta, 0.62, 3.3, 0.28, 0.68, a, 0.26), put(paints.garden, 0.11, 3.4, 0.76, 1.2, a, 0.32)],
    fleet, crowd: 20000, island: true,
    camera: (a, p) => {
      const c = level([0, 1, 0], tall(a) ? -0.06 : -0.12), k = lift(p), rise = k ** 1.35;
      return { eye: [mix(c.eye[0], OVER.eye[0], k), mix(c.eye[1], OVER.eye[1], rise), mix(c.eye[2], OVER.eye[2], k)], target: mix3([c.target[0], c.target[1], c.target[2]], OVER.target, k ** 1.15) };
    },
    calm: (a) => (tall(a) ? 0.85 : 0.3),
  },
  // The end of the home page: a line of boats coming home.
  harbour: {
    island: true,
    sun: (a) => (tall(a) ? -1.5 : -3), sink: () => 0.6, moon: (a) => (tall(a) ? [5.6, 4.4] : [14, 10]),
    boats: (a) => tall(a)
      ? [put(paints.morning, 0.9, 3, -0.66, 0.21, a, 0.3), put(paints.fiesta, 0.62, 3.2, 0.02, 0.25, a, 0.26), put(paints.garden, 0.31, 3.4, 0.80, 0.31, a, 0.34)]
      : [put(paints.fiesta, 0.62, 3.2, 0.06, 0.36, a, 0.30), put(paints.ember, 0.75, 3.2, 0.42, 0.33, a, 0.24), put(paints.garden, 0.11, 3.4, 0.80, 0.50, a, 0.34)],
    fleet: (a) => tall(a) ? [] : [put(paints.reef, 0.2, 3, -0.58, 0.30, a, 0.32), put(paints.morning, 0.9, 3, -0.88, 0.23, a, 0.26), put(paints.night, 0.55, 3, -0.27, 0.25, a, 0.30), put(paints.ember, 0.4, 3, -0.74, 0.10, a, 0.3), put(paints.fiesta, 0.8, 3, 0.24, 0.12, a, 0.3), put(paints.morning, 0.15, 3, 0.60, 0.14, a, 0.3)],
    camera: (a, p) => { const c = level([0, 1.25, 0], tall(a) ? -0.05 : -0.26); return { eye: [mix(-2.4, 0, smooth(p)), c.eye[1] + (1 - smooth(p)) * 1.4, c.eye[2] + (1 - smooth(p)) * 5], target: c.target }; },
    calm: () => 0.85,
  },
  'drrmo-eams': cover(paints.ember, 17.2, -6, 0.42),
  'personal-password': cover(paints.reef, 20.5, 3, 0.2),
  'lot-selector': cover(paints.night, 8.6, -6, 0.62),
  // Setting out at first light.
  now: {
    hour: 6.35, sun: (a) => (tall(a) ? -3 : -7), sink: (a) => (tall(a) ? 1 : 0.42),
    boats: (a) => tall(a) ? [put(paints.morning, 0.3, 3, 0.30, 0.27, a, 0.42)] : [put(paints.fiesta, 0.62, 3.1, 0.24, 0.24, a, 0.36), put(paints.morning, 0.3, 3.2, 0.62, 0.52, a, 0.42)],
    camera: (a, p) => { const c = level([0, 1.1, 0], tall(a) ? -0.16 : -0.24); return { eye: [0, c.eye[1] + p * 1.6, 0], target: c.target }; },
    calm: () => 0.6, blown: 900,
  },
  // Nobody out here but one lantern.
  missing: {
    hour: 21, sun: () => 0, moon: (a) => (tall(a) ? [-4, 3.1] : [12, 10]),
    boats: (a) => [put(paints.reef, 0.75, 3, tall(a) ? 0.25 : 0.42, tall(a) ? 0.15 : 0.20, a, 0.5)],
    camera: (a, p) => { const c = level([0, 1.2, 0], tall(a) ? 0 : -0.30); return { eye: [0, c.eye[1] + p, 0], target: c.target }; },
    calm: () => 0.4, blown: 3500,
  },
};
