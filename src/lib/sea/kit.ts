// Everything a trip needs, put together. Downloaded when someone takes the helm, not before.
import { paints } from './boats.ts';
import { RIPPLE_F, RIPPLE_V, Ripples } from './ripples.ts';
import type { Sea } from './scene.ts';
import { Spray, SPRAY_F, SPRAY_V } from './spray.ts';
import { places, Voyage } from './voyage.ts';

/** The three projects, in the order of `places`, each under its own sail. */
export const sails = { 'drrmo-eams': paints.ember, 'personal-password': paints.reef, 'lot-selector': paints.night } as const;
export const projects = Object.keys(sails) as (keyof typeof sails)[];

/** Null when the visitor left again while the shaders were being made. */
export async function setOut(sea: Sea, wanted: () => boolean): Promise<Voyage | null> {
  await sea.warm('sailing');
  if (!wanted()) return null;
  const { near, far } = sea.boats, gl = sea.context, mine = near[near.length - 1];
  const marks = projects.map((id, i) => sea.rig({ ...sails[id], at: places[i], size: 4.7, yaw: -2.27, seed: 0.2 + i * 0.27 }));
  const voyage = new Voyage(mine, near.slice(0, -1), marks, far);
  sea.board({ voyage, spray: new Spray(gl, sea.program(SPRAY_V, SPRAY_F)), ripples: Ripples.able(gl) ? new Ripples(gl, sea.program(RIPPLE_V, RIPPLE_F)) : undefined });
  return voyage;
}
