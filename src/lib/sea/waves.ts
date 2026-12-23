// The waves, twice: once for the graphics card, which draws them, and once for the boats, which
// float on them. Both read their numbers from the same text, so they always agree.

/** Runs for every pixel of water. The engine view lets you edit it while it runs. */
export const WAVES = `// Fifteen waves, each shorter, lower and faster than the last.
// Every wave drags the next ones along, which gathers the crests.
// Change a number: the boats float on the same ones.
const float LENGTH = 0.42;  // how close together the longest waves are
const float HEIGHT = 0.22;  // how high they are
const float ROUGH  = 0.735; // how much height the next wave keeps
const float PULL   = 0.30;  // how sharp the crests are

vec3 waves(vec2 q, float foot, int count) { // gives height and slope
  vec3 sum = vec3(0.0);
  vec2 pull = vec2(0.0);
  float f = LENGTH, a = HEIGHT, w = 1.05, turn = 0.6;
  for (int i = 0; i < count; i++) {
    // smaller than a pixel: leave it out, or it would flicker
    float keep = clamp(3.4 / (f * foot) - 0.6, 0.0, 1.0);
    if (keep <= 0.0) break;
    vec2 way = vec2(cos(turn), sin(turn));
    float at = dot(way, q + pull) * f + t * w + float(i) * 1.7;
    float e = exp(sin(at) - 1.0), c = e * cos(at);
    sum += vec3(a * e, a * f * c * way) * keep;
    pull -= way * c * a * PULL;
    f *= 1.31; a *= ROUGH; w *= 1.13; turn += 2.39996;
  }
  return sum;
}`;

export type Numbers = { LENGTH: number; HEIGHT: number; ROUGH: number; PULL: number };

/** Reads the four numbers back out of the shader text. */
export function numbers(source = WAVES): Numbers {
  const read = (name: string, or: number) => { const v = parseFloat(source.match(new RegExp(`const\\s+float\\s+${name}\\s*=\\s*([-+.\\deE]+)`))?.[1] ?? ''); return Number.isFinite(v) ? v : or; };
  return { LENGTH: read('LENGTH', 0.42), HEIGHT: read('HEIGHT', 0.22), ROUGH: read('ROUGH', 0.735), PULL: read('PULL', 0.3) };
}

/** The long waves are the ones a boat feels, and the only ones with real height in the picture. */
export const LONG = 6;
/** Calm water is not at zero: this is the middle of the waves, taken off again. */
export const MIDDLE = 0.3;
/** How fast the whole pattern drifts, in metres a second. */
export const DRIFT = 0.35;

/** Height of the water at a spot, before the wind makes it more or less. The same steps as above. */
export function height(x: number, z: number, t: number, n: Numbers, count = LONG): number {
  let sum = 0, px = 0, pz = 0, f = n.LENGTH, a = n.HEIGHT, w = 1.05, turn = 0.6;
  const qx = x - t * DRIFT;
  for (let i = 0; i < count; i++) {
    const c = Math.cos(turn), s = Math.sin(turn), at = (c * (qx + px) + s * (z + pz)) * f + t * w + i * 1.7;
    const e = Math.exp(Math.sin(at) - 1), k = e * Math.cos(at) * a * n.PULL;
    sum += a * e; px -= c * k; pz -= s * k;
    f *= 1.31; a *= n.ROUGH; w *= 1.13; turn += 2.39996;
  }
  return sum;
}
