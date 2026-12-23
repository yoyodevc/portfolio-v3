import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paints } from '../src/lib/sea/boats.ts';
import { inland } from '../src/lib/sea/island.ts';
import { ISLAND, near, Voyage, places, type Ship } from '../src/lib/sea/voyage.ts';

const ship = (x: number, z: number, i = 0): Ship => ({ ...paints.garden, at: [x, z], size: 3.3, yaw: 0.32, seed: i * 0.1, m: new Float32Array(16) });
const setOut = () => new Voyage(ship(3.4, -9.3), [ship(-1.5, -39, 1), ship(2.2, -15.9, 2)], places.slice(0, ISLAND).map((p, i) => ship(...p, 3 + i)), Array.from({ length: 30 }, (_, i) => ship(20 + i * 9, -60 - i * 11, 6 + i)));
/** Sails for a while, or until something happens. Gives back the seconds it took. */
function run(v: Voyage, clock: { t: number }, wind: number, until: () => boolean, most: number) {
  const from = clock.t;
  while (!until() && clock.t - from < most) { clock.t += 1 / 60; v.step(1 / 60, clock.t, wind); v.camera(1.6, [0, 0], 1 / 60); }
  return clock.t - from;
}

test('left alone, the crew takes you to the first project', () => {
  const v = setOut(), took = run(v, { t: 0 }, 0.45, () => v.at === 0, 60);
  assert.ok(took < 40, `took ${took.toFixed(0)} s`);
});

test('every project and the island can be reached from every other, in light and in strong wind', () => {
  for (const wind of [0.2, 0.55, 1.1]) for (const order of [[0, 1, 2, ISLAND, 0], [ISLAND, 2, 1, 0, ISLAND]]) {
    const v = setOut(), clock = { t: 0 };
    for (const goal of order) {
      v.sailTo(goal); const took = run(v, clock, wind, () => v.at === goal, 150);
      assert.equal(v.at, goal, `project ${goal} was not reached in 150 s with wind ${wind}`);
      // It lies there quietly until someone steers away.
      run(v, clock, wind, () => false, 8); assert.equal(v.at, goal); assert.ok(v.gap(goal) < near(goal) * 1.2); assert.ok(v.me.ahead < 1.2, `still doing ${v.me.ahead}`); assert.ok(took > 0);
    }
    assert.equal(v.seen.size, 4);
  }
});

test('taking the tiller stops the crew, and a hand on it moves the boat away again', () => {
  const v = setOut(), clock = { t: 0 };
  v.steer(0.5); assert.equal(v.goal, null);
  v.sailTo(0); run(v, clock, 0.6, () => v.at === 0, 90);
  v.steer(1); run(v, clock, 0.6, () => v.at === null, 60);
  assert.equal(v.at, null);
});

test('nothing on the water ever loses its place', () => {
  const v = setOut(), clock = { t: 0 }; v.steer(0.3); run(v, clock, 1.1, () => false, 120);
  for (const b of [v.mine, ...v.marks]) for (const n of [...b.at, b.yaw, b.y!, b.roll!, b.pitch!]) assert.ok(Number.isFinite(n));
  assert.ok(Math.abs(v.mine.roll!) < 0.6 && Math.abs(v.mine.pitch!) < 0.5, 'it does not capsize');
});

test('no boat sails over the island, not even one that is steered straight at it', () => {
  for (const x of [-20, 60, 240]) {
    const v = setOut(), clock = { t: 0 }; Object.assign(v.me, { x, z: -130, yaw: Math.PI / 2 }); v.steer(0.0001);
    run(v, clock, 1.1, () => { v.me.yaw = -Math.PI / 2; assert.ok(inland(v.me.x, v.me.z) < -1, `aground at ${v.me.x.toFixed(0)}, ${v.me.z.toFixed(0)}`); return false; }, 60);
    for (const b of v.fleet) assert.ok(inland(...b.at) < -4, 'a boat of the fleet is on the beach');
  }
});
