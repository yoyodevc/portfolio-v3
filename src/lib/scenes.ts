// Where the light comes from and what it hits, for each picture of light on the site.
// Units: the picture is 2 tall, with 0,0 in the middle. `frame` is where a screenshot sits, in
// pixels of `size`; its outline is in shapes.json, so the light bends around the real picture.
import scenes from './scenes.json';

export type SceneName = keyof typeof scenes;
export type View = 'wide' | 'tall';
export type Scene = {
  size: number[]; shape?: string; scale: number; off: number[]; from: number[]; aim: number[]; width: number;
  /** `band` keeps part of the spectrum: 0 is violet, 1 is red. */
  exposure: number; sat?: number;
  /** A heavier outline, for pictures shown small. */
  edge?: number;
  band?: number[]; frame?: number[]; phone?: number[]; phones?: number[][];
};
export const sceneOf = (name: SceneName, view: View): Scene => scenes[name][view];
