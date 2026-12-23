// How a boat sails: the wind on the sail, the water on the hull, and a pilot who can steer it.
// No drawing in here, so all of it can be tested (see test/sailing.test.ts).
//
// Metres, seconds and newtons. A boat points along (-cos yaw, sin yaw) on the water, so a larger yaw
// turns it to port. Its own axes are "ahead" and "side", with side pointing to starboard.
import type { Parts } from './parts.ts';
import { bow, clamp, starboard, type V2 } from './math.ts';

/** Which way the wind blows (a unit vector on the water) and how fast. */
export type Air = { to: V2; speed: number };
export type Vessel = {
  x: number; z: number; yaw: number;
  /** Speed ahead, slip to starboard, and turning speed. */
  ahead: number; slip: number; turn: number;
  /** Angle of the boom: more than 0 is out to port. */
  boom: number;
};
export type Hands = {
  /** From -1, hard to port, to 1, hard to starboard. */
  rudder: number;
  /** How far the sail may swing out, from 0 to 1. Left out, the crew trims it for you. */
  sheet?: number;
};
export type Push = {
  /** Newtons ahead and to starboard, and the same force split along and across the wind. */
  drive: number; side: number; lift: number; drag: number;
  /** The wind as the boat feels it, in the boat's own axes. */
  wind: V2;
  /** How full the sail is, from -1 (to starboard) to 1 (to port). 0 is flapping. */
  belly: number;
  /** Angle between the sail and the wind. */
  attack: number;
};

export const KNOT = 0.514444;
const AREA = 14, AIR = 1.2, MASS = 210, IN = 0.05, OUT = 1.4;
/** A vinta can't point closer to the wind than this. */
export const CLOSE = 0.87;

export const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** The yaw that points a boat along a direction. */
export const heading = (x: number, z: number) => Math.atan2(z, -x);

/** Wind on a flat sail: it lifts like a wing until about 26 degrees, then stalls and only drags. */
export function press(boom: number, ahead: number, side: number): Push {
  const v = Math.hypot(ahead, side);
  if (v < 0.01) return { drive: 0, side: 0, lift: 0, drag: 0, wind: [ahead, side], belly: 0, attack: 0 };
  const a: V2 = [ahead / v, side / v], port: V2 = [Math.sin(boom), -Math.cos(boom)];
  const face = a[0] * port[0] + a[1] * port[1], to = Math.sign(face) || 1, attack = Math.asin(clamp(Math.abs(face)));
  const STALL = 0.45, cl = 1.6 * (attack < STALL ? Math.sin((attack / STALL) * (Math.PI / 2)) : Math.cos(((attack - STALL) / (Math.PI / 2 - STALL)) * (Math.PI / 2)));
  const cd = 0.06 + 0.08 * cl * cl + 1.2 * Math.sin(attack) ** 2, q = 0.5 * AIR * AREA * v * v;
  // Lift is square to the wind, on the side the sail bellies out to.
  let l: V2 = [port[0] * to - a[0] * Math.abs(face), port[1] * to - a[1] * Math.abs(face)];
  const n = Math.hypot(...l) || 1; l = [l[0] / n, l[1] / n];
  return { drive: q * (cl * l[0] + cd * a[0]), side: q * (cl * l[1] + cd * a[1]), lift: q * cl, drag: q * cd, wind: [ahead, side], belly: to * Math.sin(attack), attack };
}

/** The angle that drives the boat hardest: try them all, they are cheap. */
export function trim(ahead: number, side: number, lee = -Math.sign(side) || 1): number {
  let best = IN, most = -Infinity;
  for (let i = 0; i <= 26; i++) { const m = IN + ((OUT - IN) * i) / 26, { drive } = press(lee * m, ahead, side); if (drive > most) { most = drive; best = m; } }
  return most > 0 ? best : IN;
}

const felt = (v: Vessel, air: Air): V2 => {
  const f = bow(v.yaw), s = starboard(v.yaw), w: V2 = [air.to[0] * air.speed, air.to[1] * air.speed];
  return [w[0] * f[0] + w[1] * f[1] - v.ahead, w[0] * s[0] + w[1] * s[1] - v.slip];
};

/** Moves a boat on by a moment. Give it no more than about 1/30 of a second. */
export function sail(v: Vessel, hands: Hands, air: Air, dt: number): Push {
  const [ahead, side] = felt(v, air);
  // The sail swings to the side away from the wind. Right before the wind it stays where it is.
  const lee = Math.abs(side) < 0.12 * Math.hypot(ahead, side) && ahead > 0 && v.boom ? Math.sign(v.boom) : -Math.sign(side) || 1;
  // The rope only sets how far the boom may go. Past that point the sail streams with the wind.
  const most = hands.sheet === undefined ? trim(ahead, side, lee) : IN + (OUT - IN) * clamp(hands.sheet), stream = Math.acos(clamp(-ahead / (Math.hypot(ahead, side) || 1), -1, 1));
  v.boom += clamp(lee * Math.min(most, stream) - v.boom, -2.2 * dt, 2.2 * dt);
  const push = press(v.boom, ahead, side);

  v.ahead += ((push.drive - 9 * v.ahead - 5.5 * v.ahead * Math.abs(v.ahead)) / MASS - Math.abs(hands.rudder) * 0.12 * v.ahead) * dt;
  v.slip += ((push.side - 380 * v.slip - 700 * v.slip * Math.abs(v.slip)) / MASS) * dt;
  // A paddle helps a boat with no way on, so nobody stays stuck facing the wind.
  v.turn += (-hands.rudder * (0.24 + 0.085 * Math.max(v.ahead, 0)) - v.turn) * Math.min(dt * 2.6, 1);
  const by = v.turn * dt, c = Math.cos(by), s = Math.sin(by), was = v.ahead;
  v.yaw = wrap(v.yaw + by); v.ahead = was * c - v.slip * s; v.slip = v.slip * c + was * s;
  const f = bow(v.yaw), r = starboard(v.yaw);
  v.x += (f[0] * v.ahead + r[0] * v.slip) * dt; v.z += (f[1] * v.ahead + r[1] * v.slip) * dt;
  return push;
}

/** Steers to a spot. Against the wind it zigzags, as sailors do. `tack` is its memory: 1, -1 or 0. */
export class Pilot {
  tack = 0;
  steer(v: Vessel, to: V2, air: Air): number {
    const into = heading(-air.to[0], -air.to[1]);
    let want = heading(to[0] - v.x, to[1] - v.z);
    const off = wrap(want - into);
    if (Math.abs(off) < CLOSE) {
      this.tack ||= Math.sign(wrap(v.yaw - into)) || 1;
      if (off * this.tack < -(CLOSE - 0.12)) this.tack = -this.tack;
      want = into + this.tack * CLOSE;
    } else this.tack = 0;
    return clamp(-(wrap(want - v.yaw) * 2.2 - v.turn * 1.3), -1, 1);
  }
}

/** The best speed at each angle from the wind, in steps of 5 degrees: what sailors call a polar. */
export function* polar(speed: number): Parts<number[]> {
  const air: Air = { to: [0, 1], speed }, into = heading(0, -1), all: number[] = [];
  for (let i = 0; i < 37; i++, yield) {
    const v: Vessel = { x: 0, z: 0, yaw: into + (i * Math.PI) / 36, ahead: speed * 0.5, slip: 0, turn: 0, boom: 0 }, yaw = v.yaw;
    for (let k = 0, was = -1; k < 420 && Math.abs(v.ahead - was) > 1e-5; k++) { was = v.ahead; sail(v, { rudder: 0 }, air, 1 / 12); v.yaw = yaw; v.turn = 0; }
    all.push(Math.max(v.ahead, 0));
  }
  return all;
}
/** The name of the way a boat is sailing, for an angle from the wind. */
export function point(angle: number) {
  const d = (Math.abs(wrap(angle)) * 180) / Math.PI;
  return d < 38 ? 'Into the wind' : d < 62 ? 'Close-hauled' : d < 80 ? 'Close reach' : d < 105 ? 'Beam reach' : d < 155 ? 'Broad reach' : 'Running';
}
