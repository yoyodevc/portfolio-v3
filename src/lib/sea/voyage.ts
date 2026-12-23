// A trip around the bay: your boat, the boats that sail along, three moored boats and an island to
// visit, and the camera behind you. It moves everything and draws nothing; scene.ts does the drawing.
import type { Boat } from './boats.ts';
import { ground, inland, LANDING, shoreward } from './island.ts';
import { add, bow, clamp, mix, mix3, model, point, random, scale, smooth, starboard, type Mat, type V2, type V3 } from './math.ts';
import { heading, Pilot, press, sail, wrap, type Air, type Push, type Vessel } from './sailing.ts';
import { height, MIDDLE, numbers, type Numbers } from './waves.ts';

/** How a boat sits on the water, for the drawing. */
export type Pose = { y: number; roll: number; pitch: number; boom: number; belly: number };
export type Ship = Boat & Partial<Pose> & { m: Mat };
type Crew = { ship: Ship; v: Vessel; pilot: Pilot; lane: number; lead: number };
export type View = { eye: V3; target: V3; fov: number };
export type Seat = 'chase' | 'deck' | 'above';
export const seats: Seat[] = ['chase', 'deck', 'above'];

/** Where the wind goes in the scene. It fills the sails the way they hang on the home page. */
export const WIND: V2 = [-0.64, 0.768];
const across: V2 = [-0.768, -0.64];
/** Where the three projects lie, and last the sandbar of the island. They stand across the wind, so every one can be reached from every other without much tacking. */
export const places: V2[] = [[-49, -68], [-116, -104], [-150, -186], LANDING];
export const ISLAND = 3;
/** Close enough to look around. An island can be seen from further off than a boat. */
export const NEAR = 17;
export const near = (place: number) => (place === ISLAND ? 40 : NEAR);

export class Voyage {
  readonly me: Vessel;
  push: Push = press(0, 0, 0);
  air: Air = { to: WIND, speed: 4 };
  /** Held by the person steering: a direction, a rope, or neither. */
  hands: { rudder: number; sheet?: number } = { rudder: 0 };
  /** The place the pilot sails to by itself. Null when a person steers. */
  goal: number | null = 0;
  /** The place you are lying at. */
  at: number | null = null;
  seen = new Set<number>();
  seat: Seat = 'chase';
  waves: Numbers = numbers();
  /** How much of its height the water has: it grows from the flat sea of the home page. */
  swell = 0;
  age = 0;
  /** Metres sailed. */
  log = 0;
  /** The last bump into a wave or a boat, from 0 to 1, for the spray and the sound. */
  splash = 0;
  private pilot = new Pilot();
  private crew: Crew[];
  private rounds: { ship: Ship; home: V2; at: number; wide: number; deep: number; speed: number }[];
  private rudder = 0;
  private gaze: number;
  private lean = 1;
  private float = { y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0 };
  /** Moves you over to the right of the picture, to make room for a panel on the left. */
  aside = 0;
  private over = 0;
  private from: View | null = null;
  private eye: V2 = [0, 0];

  readonly mine: Ship;
  readonly marks: Ship[];
  readonly fleet: Ship[];

  constructor(mine: Ship, along: Ship[], marks: Ship[], fleet: Ship[]) {
    this.mine = mine; this.marks = marks; this.fleet = fleet;
    const vessel = (b: Boat): Vessel => ({ x: b.at[0], z: b.at[1], yaw: b.yaw, ahead: 1.2, slip: 0, turn: 0, boom: 0 });
    this.me = vessel(mine); this.gaze = mine.yaw;
    this.crew = along.map((ship, i) => ({ ship, v: vessel(ship), pilot: new Pilot(), lane: i ? -27 : 34, lead: i ? 16 : 66 }));
    const next = random(8);
    // The rest of the fleet sails back and forth across the wind, each on its own long figure of eight.
    this.rounds = fleet.map((ship, i) => ({
      ship, at: next() * 6.28, wide: 24 + next() * 34, deep: 5 + next() * 6, speed: 1.9 + next() * 1.2,
      home: i % 2 ? ship.at : [-30 - next() * 190, 40 - next() * 250],
    }));
    for (const r of this.rounds) if (Math.min(...[[0, -10] as V2, ...places].map((p) => Math.hypot(p[0] - r.home[0], p[1] - r.home[1]))) < 34) r.home = [r.home[0] + 60, r.home[1] - 90];
    // Nobody sails over the island: a boat that would, gets its water closer to you.
    for (const r of this.rounds) while (dry(r.home, r.wide + 6)) r.home = [r.home[0], r.home[1] + 12];
  }

  /** Takes the tiller, or lets go. */
  steer(rudder: number) { this.hands.rudder = clamp(rudder, -1, 1); if (rudder) { this.goal = null; } }
  sailTo(mark: number) { this.goal = mark; this.hands = { rudder: 0 }; if (this.at !== mark) this.at = null; this.pilot.tack = 0; }

  step(dt: number, t: number, wind: number) {
    this.age += dt;
    this.swell = mix(this.swell, 0.62 + 0.8 * wind, 1 - Math.exp(-dt * 0.55));
    // Gusts: a little more and less wind, and a little from the side.
    const gust = Math.sin(t * 0.23) * 0.5 + Math.sin(t * 0.61 + 1) * 0.3 + Math.sin(t * 1.37 + 2) * 0.2, veer = 0.09 * Math.sin(t * 0.17 + 0.6);
    this.air = { to: [WIND[0] * Math.cos(veer) - WIND[1] * Math.sin(veer), WIND[0] * Math.sin(veer) + WIND[1] * Math.cos(veer)], speed: clamp((wind * 30) / 3.6, 3.4, 11) * (1 + 0.16 * gust) };
    const { me } = this, slow = this.goal !== null && this.gap(this.goal) < near(this.goal) + me.ahead * 2.2;

    // Your boat. The rudder takes a moment to move, whoever holds it.
    const want = this.goal !== null && this.at === null ? this.pilot.steer(me, places[this.goal], this.air) : this.hands.rudder;
    this.rudder = mix(this.rudder, want, 1 - Math.exp(-dt * 7));
    const before = [me.x, me.z];
    const lying = this.at !== null && !this.hands.rudder; // alongside a project the wind is let out of the sail
    this.push = sail(me, { rudder: this.rudder, sheet: lying ? 1 : this.hands.sheet }, lying ? { ...this.air, speed: this.air.speed * 0.3 } : this.air, dt);
    if (slow || lying) { const k = Math.exp(-dt * (this.at !== null ? 1.3 : 0.5)); me.ahead *= k; }
    this.log += Math.hypot(me.x - before[0], me.z - before[1]);
    const reached = places.findIndex((_, i) => this.gap(i) < near(i));
    if (reached >= 0 && (this.goal === reached || this.goal === null) && this.at !== reached) { this.at = reached; this.seen.add(reached); if (this.goal === reached) this.goal = null; }
    if (this.at !== null && this.gap(this.at) > near(this.at) * 1.5 + 4) this.at = null;

    // The boats that keep you company have a place beside you. They wait for you, and hurry when they are late.
    for (const c of this.crew) {
      const f = bow(me.yaw), s = starboard(me.yaw), beside = (lane: number): V2 => [me.x + f[0] * c.lead + s[0] * lane, me.z + f[1] * c.lead + s[1] * lane];
      const own = beside(c.lane), spot = inland(...own) > -16 ? beside(-c.lane * 0.5) : own, late = (spot[0] - c.v.x) * f[0] + (spot[1] - c.v.z) * f[1];
      const aim: V2 = [spot[0] + f[0] * 22, spot[1] + f[1] * 22];
      const push = sail(c.v, { rudder: c.pilot.steer(c.v, aim, this.air) }, { ...this.air, speed: this.air.speed * clamp(0.9 + late * 0.02, 0.4, 1.6) }, dt);
      if (this.at !== null) c.v.ahead *= Math.exp(-dt * 0.5);
      this.set(c.ship, c.v, push.belly, t, dt);
    }
    // The fleet follows its figures.
    for (const r of this.rounds) {
      const dx = Math.cos(r.at) * r.wide, dy = -Math.cos(2 * r.at) * r.deep; r.at += (r.speed * dt) / Math.hypot(dx, dy);
      const vx = across[0] * dx + WIND[0] * dy, vz = across[1] * dx + WIND[1] * dy, yaw = heading(vx, vz), s = starboard(yaw), lee = -Math.sign(WIND[0] * s[0] + WIND[1] * s[1]);
      const x = r.home[0] + across[0] * Math.sin(r.at) * r.wide - WIND[0] * Math.sin(2 * r.at) * r.deep * 0.5, z = r.home[1] + across[1] * Math.sin(r.at) * r.wide - WIND[1] * Math.sin(2 * r.at) * r.deep * 0.5;
      const k = 1 - Math.exp(-dt * 1.6), boom = mix(r.ship.boom ?? 0.5 * lee, 0.62 * lee, k);
      Object.assign(r.ship, { at: [x, z], yaw, boom, belly: clamp(boom * 2, -0.9, 0.9), y: this.water(x, z, t), roll: 0.05 * lee, pitch: 0.03 * Math.sin(t * 0.9 + x) });
    }
    this.marks.forEach((m, i) => Object.assign(m, { at: places[i], y: this.water(...places[i], t), roll: 0.05 * Math.sin(t * 0.7 + i), pitch: 0.035 * Math.sin(t * 0.9 + i * 2), boom: 0.12 + 0.05 * Math.sin(t * 0.5 + i), belly: 0.62 + 0.14 * Math.sin(t * 0.37 + i) }));

    this.bump(dt);
    this.rideWaves(t, dt);
    this.set(this.mine, me, this.push.belly);
    Object.assign(this.mine, { y: this.float.y, pitch: this.float.pitch, roll: this.float.roll });
    this.mine.m = model([me.x, this.float.y, me.z], this.mine.size, me.yaw, this.float.roll, this.float.pitch);
  }

  gap(mark: number) { return Math.hypot(places[mark][0] - this.me.x, places[mark][1] - this.me.z); }
  private water(x: number, z: number, t: number) { return (height(x, z, t, this.waves) - MIDDLE) * this.swell * fade(Math.hypot(x - this.eye[0], z - this.eye[1])); }

  private set(ship: Ship, v: Vessel, belly: number, t?: number, dt = 0) {
    ship.at = [v.x, v.z]; ship.yaw = v.yaw; ship.boom = v.boom; ship.belly = belly;
    if (t === undefined) return;
    const k = 1 - Math.exp(-dt * 5), f = bow(v.yaw), half = ship.size * 0.7, a = this.water(v.x + f[0] * half, v.z + f[1] * half, t), b = this.water(v.x - f[0] * half, v.z - f[1] * half, t);
    ship.y = mix(ship.y ?? 0, (a + b) / 2, k); ship.pitch = mix(ship.pitch ?? 0, (b - a) / (2 * half), k); ship.roll = mix(ship.roll ?? 0, belly * 0.09, k);
  }

  /** Five places under the hull feel the water, and springs carry the boat over it. */
  private rideWaves(t: number, dt: number) {
    const { me, mine, float: o } = this, f = bow(me.yaw), s = starboard(me.yaw), long = mine.size * 0.75, wide = mine.size * 0.6, at = (a: number, b: number) => this.water(me.x + f[0] * a + s[0] * b, me.z + f[1] * a + s[1] * b, t);
    const front = at(long, 0), back = at(-long, 0), left = at(0, -wide), right = at(0, wide), mid = at(0, 0);
    const spring = (x: number, v: number, to: number, stiff: number): V2 => { const n = v + ((to - x) * stiff * stiff - v * 1.5 * stiff) * dt; return [x + n * dt, n]; };
    const y = (front + back + left + right + mid * 2) / 6, dive = o.vp;
    [o.y, o.vy] = spring(o.y, o.vy, y, 6);
    [o.pitch, o.vp] = spring(o.pitch, o.vp, (back - front) / (2 * long) - me.ahead * 0.006, 5);
    [o.roll, o.vr] = spring(o.roll, o.vr, (right - left) / (2 * wide) * 0.8 - clamp(this.push.side * 0.00045, -0.3, 0.3), 4);
    // The bow coming down on a wave throws water.
    this.splash = Math.max(this.splash * Math.exp(-dt * 3), clamp((o.vp - 0.02) * 2.4 + (dive < 0 && o.vp > 0 ? 0.2 : 0)) * clamp(me.ahead / 4));
  }

  /** Boats push each other aside instead of sailing through each other. */
  private bump(dt: number) {
    const all = [{ v: this.me, size: this.mine.size }, ...this.crew.map((c) => ({ v: c.v, size: c.ship.size }))];
    const away = (v: Vessel, x: number, z: number, room: number, yields = true) => {
      const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz) || 1; if (d > room) return;
      const k = Math.min((room - d) * 2.4 * dt, 0.2) * (yields ? 1 : 0.15); v.x += (dx / d) * k; v.z += (dz / d) * k; if (yields) v.ahead *= Math.exp(-dt * 0.8);
      if (v === this.me) this.splash = Math.max(this.splash, clamp((room - d) * 0.4) * clamp(v.ahead / 3));
    };
    for (const a of all) {
      // Shallow water slows a boat down, and the sand stops it before the land does.
      const deep = -inland(a.v.x, a.v.z), hold = clamp((9 - deep) / 6);
      if (hold) { const [x, z] = shoreward(a.v.x, a.v.z), k = hold * 3.2 * dt; a.v.x -= x * k; a.v.z -= z * k; a.v.ahead *= Math.exp(-dt * hold * 2.2); }
      for (const b of all) if (a !== b) away(a.v, b.v.x, b.v.z, b.v === this.me ? 13 : 6.2, a.v !== this.me); // the others give way to you
      for (const m of this.marks) away(a.v, m.at[0], m.at[1], 8.6);
      for (const r of this.rounds) away(a.v, r.ship.at[0], r.ship.at[1], 6.4);
    }
  }

  // ---------- The camera ----------

  /** Remembers where the camera was, to fly from there. */
  leaveFrom(view: View) { this.from = view; }
  /** 0 while the camera is still where the page had it, 1 when it is behind you. */
  get aboard() { return smooth(clamp(this.age / 3.2)); }

  camera(aspect: number, look: V2, dt: number): View {
    const view = this.stand(aspect, look, dt), land = ground(view.eye[0], view.eye[2]) + 1.4; if (view.eye[1] < land) view.eye[1] = land; this.eye = [view.eye[0], view.eye[2]]; return view;
  }
  private stand(aspect: number, look: V2, dt: number): View {
    const { me, mine } = this, narrow = aspect < 0.8;
    this.gaze = wrap(this.gaze + wrap(me.yaw - me.turn * -0.35 - this.gaze) * (1 - Math.exp(-dt * 1.7)));
    this.over = mix(this.over, this.aside * clamp(this.lean), 1 - Math.exp(-dt * 2.5));
    // Stand to windward, so the sail does not hide where you are going.
    this.lean = mix(this.lean, me.boom > 0 ? 1 : -1, 1 - Math.exp(-dt * 0.8));
    const y = this.float.y, spot: V3 = [me.x, 0, me.z], along = (angle: number, far: number, up: number): V3 => { const [a, b] = bow(this.gaze + angle); return add(spot, [a * far, up, b * far]); };
    const turn = -look[0] * 0.42; let to: View;
    if (this.seat === 'deck') {
      const f = bow(me.yaw), s = starboard(me.yaw), eye = point(mine.m, [0.80, 0.50 + look[1] * 0.05, -0.16 * this.lean]);
      const head = turn - this.lean * 0.10, c = Math.cos(head), k = Math.sin(head), dir = [f[0] * c - s[0] * k, f[1] * c - s[1] * k];
      to = { eye, target: add(eye, [dir[0] * 10, -0.9 + look[1] * 2 - this.float.pitch * 4, dir[1] * 10]), fov: narrow ? 76 : 62 };
    } else if (this.seat === 'above') to = { eye: along(turn, -21, 24 + look[1] * 5), target: along(turn * 0.4, 14, 0), fov: narrow ? 64 : 52 };
    else {
      const far = narrow ? 16.5 : 12.6, side = this.lean * (narrow ? 0.30 : 0.40);
      to = { eye: along(side + turn, -far, 3.5 + y * 0.5 - look[1] * 0.9), target: add(along(side * 0.1 + turn * 0.6, narrow ? 7 : 9, 1.5 + y * 0.3 + look[1] * 0.5), scale([starboard(this.gaze)[0], 0, starboard(this.gaze)[1]], -9.5 * this.over)), fov: narrow ? 58 : 44 };
    }
    const k = this.aboard;
    if (!this.from || k >= 1) return to;
    // On the way there, keep an eye on the boat.
    return { eye: add(mix3(this.from.eye, to.eye, k), scale([0, 1, 0], Math.sin(k * Math.PI) * 1.6)), target: mix3(mix3(this.from.target, to.target, smooth(k)), [me.x, 1.6, me.z], Math.sin(k * Math.PI) * 0.8), fov: mix(this.from.fov, to.fov, k) };
  }
}

/** Is there land within `far` metres, along the wind or across it? */
const dry = ([x, z]: V2, far: number) => { for (let i = 0; i < 24; i++) { const a = (i / 12) * Math.PI; for (const k of [0.5, 1]) if (inland(x + Math.cos(a) * far * k, z + Math.sin(a) * far * k) > -9) return true; } return inland(x, z) > -9; };

/** Far waves lie flat: from there you would not see their height, and the picture stays calm. */
export const fade = (far: number) => Math.exp(-far * 0.012);
