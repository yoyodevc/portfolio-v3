import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bow } from '../src/lib/sea/math.ts';
import { atOnce } from '../src/lib/sea/parts.ts';
import { CLOSE, heading, Pilot, polar, press, sail, wrap, type Air, type Vessel } from '../src/lib/sea/sailing.ts';
import { DRIFT, height, LONG, numbers, WAVES } from '../src/lib/sea/waves.ts';

const boat = (yaw = 0): Vessel => ({ x: 0, z: 0, yaw, ahead: 0, slip: 0, turn: 0, boom: 0 });
const near = (a: number, b: number, by: number, what?: string) => assert.ok(Math.abs(a - b) < by, `${what ?? ''} ${a} should be within ${by} of ${b}`);

test('a boat can not sail straight into the wind', () => {
  const p = atOnce(polar(5));
  assert.equal(p[0], 0);
  assert.ok(p[3] < 0.5, `at 15 degrees it makes ${p[3]} m/s`);
});

test('it is fastest across the wind, and slower running before it', () => {
  const p = atOnce(polar(5)), best = p.indexOf(Math.max(...p)) * 5;
  assert.ok(best >= 70 && best <= 130, `fastest at ${best} degrees`);
  assert.ok(p[36] < p[18] * 0.8, `running ${p[36]}, reaching ${p[18]}`);
  assert.ok(p[18] > 3.5 && p[18] < 8, `reaching at ${p[18]} m/s in 5 m/s of wind`);
});

test('both sides of the wind are the same', () => {
  for (const [ahead, side, boom] of [[-3, 4, -0.4], [2, 3, -1], [-5, 1, -0.1]]) {
    const a = press(boom, ahead, side), b = press(-boom, ahead, -side);
    near(a.drive, b.drive, 1e-9); near(a.side, -b.side, 1e-9); near(a.belly, -b.belly, 1e-9);
  }
});

test('a sail never gives energy the wind did not have', () => {
  // The force can't point against the wind.
  for (let boom = -1.4; boom <= 1.4; boom += 0.1) for (let a = 0; a < 6.28; a += 0.2) {
    const w = [Math.cos(a) * 6, Math.sin(a) * 6], p = press(boom, w[0], w[1]);
    assert.ok(p.drive * w[0] + p.side * w[1] >= 0);
  }
});

test('the rudder turns the boat to the side you push it', () => {
  const v = boat(); v.ahead = 3;
  for (let i = 0; i < 60; i++) sail(v, { rudder: 1 }, { to: [-1, 0], speed: 5 }, 1 / 60);
  // Pointing along -x, starboard is -z.
  assert.ok(bow(v.yaw)[1] < -0.2, `the bow points to ${bow(v.yaw)}`);
});

test('the pilot reaches a mark in every direction, in light and in strong wind', () => {
  for (const speed of [3.4, 6, 11]) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, air: Air = { to: [Math.cos(a), Math.sin(a)], speed }, mark: [number, number] = [-90, -60], v = boat(1), pilot = new Pilot();
    let t = 0;
    while (Math.hypot(mark[0] - v.x, mark[1] - v.z) > 15 && t < 240) { sail(v, { rudder: pilot.steer(v, mark, air) }, air, 1 / 60); t += 1 / 60; }
    assert.ok(t < 120, `wind ${speed} m/s from ${k * 22.5} degrees took ${t.toFixed(0)} s`);
  }
});

test('against the wind the pilot tacks instead of pointing at the mark', () => {
  const air: Air = { to: [0, 1], speed: 6 }, v = boat(heading(-1, -1)), pilot = new Pilot(), tacks = new Set<number>();
  for (let i = 0; i < 60 * 60; i++) { sail(v, { rudder: pilot.steer(v, [0, -300], air) }, air, 1 / 60); tacks.add(pilot.tack); }
  assert.ok(v.z < -60, `made ${-v.z} m against the wind in a minute`);
  assert.ok(tacks.has(-1) || tacks.has(1));
  assert.ok(Math.abs(wrap(v.yaw - heading(0, -1))) > CLOSE - 0.25);
});

test('the boats and the graphics card read the same waves', () => {
  assert.deepEqual(numbers(), { LENGTH: 0.42, HEIGHT: 0.22, ROUGH: 0.735, PULL: 0.3 });
  assert.equal(numbers(WAVES.replace('HEIGHT = 0.22', 'HEIGHT = .5')).HEIGHT, 0.5);
  assert.equal(numbers('nonsense').ROUGH, 0.735);
});

test('the height for the boats is the height the shader works out', () => {
  // Runs the shader's own text as JavaScript. It has to be changed a little: vectors become numbers.
  const body = WAVES.slice(WAVES.indexOf('for (int')).slice(0, -'  return sum;\n}'.length)
    .replace(/\/\/.*$/gm, '').replace('int i', 'let i')
    .replace('vec2 way = vec2(cos(turn), sin(turn));', 'let wx = cos(turn), wy = sin(turn);')
    .replace('float at = dot(way, q + pull)', 'let at = (wx * (qx + px) + wy * (qy + py))').replace('float(i)', 'i')
    .replace('float e =', 'let e =').replace(/float keep = .*$/m, 'let keep = 1;')
    .replace('sum += vec3(a * e, a * f * c * way) * keep;', 'sum += a * e * keep;')
    .replace('pull -= way * c * a * PULL;', 'px -= wx * c * a * PULL; py -= wy * c * a * PULL;');
  const shader = new Function('qx', 'qy', 't', 'count', 'LENGTH', 'HEIGHT', 'ROUGH', 'PULL', `const { sin, cos, exp } = Math; let sum = 0, px = 0, py = 0, f = LENGTH, a = HEIGHT, w = 1.05, turn = 0.6; ${body} return sum;`);
  const n = numbers();
  for (const [x, z, t] of [[0, 0, 4], [12.5, -31, 60.2], [-70, -70, 133.7]]) near(height(x, z, t, n), shader(x - t * DRIFT, z, t, LONG, n.LENGTH, n.HEIGHT, n.ROUGH, n.PULL), 1e-9);
});
