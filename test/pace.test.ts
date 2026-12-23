import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pace, type Step } from '../src/lib/sea/pace.ts';

/** A device: `beat` is the time between two pictures of the screen, `cost` what one picture of the usual size takes to draw. */
type Device = { beat: number; cost: number | ((t: number) => number); most?: number; sailing?: boolean; jitter?: number; measured?: boolean };
function run({ beat, cost, most = 1.25, sailing = false, jitter = 0, measured = false }: Device, seconds: number) {
  const pace = new Pace(() => most), sizes: number[] = [], gaps: number[] = [];
  let t = 0, from = -beat, free = 0, waits = 0, seed = 7, late = 0, end: Step = 'draw';
  const shake = () => { seed = (seed * 16807) % 2147483647; const now = (seed / 2147483647) * jitter, d = now - late; late = now; return d; };
  if (measured) { pace.hear(Array(8).fill(beat), 0.25); pace.begin(typeof cost === 'function' ? cost(0) : cost); }
  for (; t < seconds * 1000; t += beat) {
    if (t < free) continue; // still busy with the picture before
    if (pace.early(t - from)) continue;
    const gap = Math.max(1, t - from + shake()); from = t; end = pace.next(gap, sailing);
    if (t > seconds * 500) gaps.push(gap);
    if (end === 'stop') break;
    if (end === 'wait') waits++; else free = t + (typeof cost === 'function' ? cost(t) : cost) * pace.size ** 2;
    if (sizes.at(-1) !== pace.size) sizes.push(pace.size);
  }
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return { size: pace.size, sizes, end, waits, softest: Math.min(...sizes), rate: Math.round(1000 / mean), uneven: gaps.filter((g) => Math.abs(g - mean) > 5).length / gaps.length, t };
}

test('a phone that saves power stays sharp and keeps moving', () => {
  for (const cost of [3, 8, 14, 20, 30]) {
    const r = run({ beat: 1000 / 30, cost }, 120);
    assert.equal(r.end, 'draw'); assert.equal(r.softest, 1, `never softer than usual at ${cost} ms, but saw ${r.sizes}`);
  }
});

test('the same when its frames come a little early or late', () => {
  for (const cost of [3, 14, 24]) for (const measured of [true, false]) { const r = run({ beat: 1000 / 30, cost, jitter: 9, measured }, 120); assert.equal(r.end, 'draw'); assert.equal(r.softest, 1, `${cost} ms: ${r.sizes}`); if (cost < 20) assert.equal(r.size, 1.25); }
});

test('told the beat beforehand, it never has to stop and listen', () => {
  const pace = new Pace(() => 1.25); pace.hear([33, 34, 70, 33, 33, 50, 34], 0.25);
  for (let i = 0; i < 3000; i++) assert.equal(pace.next(33.3), 'draw');
  assert.equal(pace.size, 1.25);
});

test('nobody told it the screen is a quick one: it notices', () => {
  const pace = new Pace(() => 1); for (let i = 0; i < 100; i++) pace.next(6.9);
  assert.equal(pace.every, 1); assert.equal(pace.early(6.9), false); for (let i = 0, quick = false; i < 900; i++) quick = pace.next(quick || i % 2 ? 6.9 : 13.8) === 'wait'; assert.equal(pace.every, 2, 'and an even 72 is better than something between 72 and 144');
});

test('sailing goes softer still, but never stops', () => {
  const r = run({ beat: 1000 / 60, cost: 110, sailing: true }, 120); assert.equal(r.end, 'draw'); assert.equal(r.size, 0.5);
});

test('a quick phone gets every pixel it can show', () => {
  assert.deepEqual(run({ beat: 1000 / 60, cost: 6 }, 60).sizes, [1, 1.25]);
  const r = run({ beat: 1000 / 120, cost: 6 }, 120); assert.deepEqual(r.sizes, [1, 1.25]); assert.ok(r.rate >= 58, `${r.rate}`); // sharp first, then quick
});

test('a big screen never gets more than the usual', () => {
  assert.deepEqual(run({ beat: 1000 / 144, cost: 3, most: 1 }, 60).sizes, [1]);
});

test('a slow phone gets fewer pixels, and as many as it can draw', () => {
  const r = run({ beat: 1000 / 60, cost: 24 }, 120);
  assert.equal(r.end, 'draw'); assert.equal(r.size, 0.8); assert.ok(r.rate >= 55, `${r.rate}`);
});

test('an entry-level phone gets an even 30, not something that comes and goes', () => {
  for (const cost of [48, 60, 75]) for (const measured of [true, false]) {
    const r = run({ beat: 1000 / 60, cost, measured }, 120);
    assert.equal(r.end, 'draw'); assert.ok(r.rate >= 28 && r.rate <= 31, `${cost} ms: ${r.rate} a second`); assert.ok(r.uneven < 0.04, `${cost} ms: ${r.uneven}`);
  }
});

test('the same with a screen of 90 or 120 beats a second', () => {
  for (const hz of [90, 120]) { const r = run({ beat: 1000 / hz, cost: 60, measured: true }, 120); assert.equal(r.end, 'draw'); assert.ok(r.rate >= 28 && r.rate <= 46, `${hz}: ${r.rate}`); assert.ok(r.uneven < 0.04, `${hz}: ${r.uneven}`); }
});

test('a card that is a little too slow for a quick screen: fewer pictures, evenly, and all the pixels', () => {
  for (const [hz, cost, rate] of [[144, 9, 72], [144, 16, 48], [120, 11, 60]] as const) {
    const r = run({ beat: 1000 / hz, cost, most: 1 }, 120); assert.equal(r.softest, 1, `${hz}: ${r.sizes}`); assert.ok(Math.abs(r.rate - rate) <= 3, `${hz}: ${r.rate}`); assert.ok(r.uneven < 0.06, `${hz}: ${r.uneven}`);
  }
});

test('measured beforehand, it begins where it ends up', () => {
  assert.equal(run({ beat: 1000 / 60, cost: 60, measured: true }, 6).sizes[0], 0.64);
  assert.equal(run({ beat: 1000 / 60, cost: 18, measured: true }, 6).sizes[0], 0.8);
  assert.equal(run({ beat: 1000 / 30, cost: 20, measured: true }, 6).sizes[0], 1, 'saving power');
});

test('a very slow phone keeps moving, softer', () => {
  const r = run({ beat: 1000 / 60, cost: 95 }, 120);
  assert.equal(r.end, 'draw'); assert.equal(r.size, 0.64);
});

test('no graphics card to speak of: the still picture', () => {
  const r = run({ beat: 1000 / 60, cost: 400 }, 120); assert.equal(r.end, 'stop'); assert.ok(r.t < 5000, `${r.t}`);
  assert.equal(new Pace(() => 1.25).begin(400), false); assert.equal(new Pace(() => 1.25).begin(150), true);
});

test('a bad start is forgotten', () => {
  const r = run({ beat: 1000 / 60, cost: (t) => (t < 6000 ? 45 : 6) }, 60);
  assert.ok(r.softest < 1); assert.equal(r.size, 1.25);
});

test('more pixels than it can draw: back again, and ever fewer tries', () => {
  const r = run({ beat: 1000 / 60, cost: 14 }, 300);
  assert.equal(r.softest, 1); assert.ok(r.sizes.filter((s) => s === 1.25).length <= 7, `${r.sizes}`);
});

test('listening is short and rare', () => {
  assert.ok(run({ beat: 1000 / 60, cost: 24 }, 120).waits <= 6 * 8);
  assert.equal(run({ beat: 1000 / 60, cost: 10 }, 120).waits, 0);
});
