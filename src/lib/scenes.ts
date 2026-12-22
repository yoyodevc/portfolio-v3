// Where the light comes from and what it hits, for each picture of light on the site.
// Units: the picture is 2 tall, with 0,0 in the middle. Scenes with letters or shapes take their
// outline from shapes.json. Scenes with screenshots place them in pixels of `size`, and `glass` is
// the slab each one is mounted in: x, y, width, height and corner radius.
import scenes from './scenes.json';

export type SceneName = keyof typeof scenes;
export type View = 'wide' | 'tall';
export type Scene = {
  size: number[]; scale: number; off: number[]; from: number[]; aim: number[]; width: number; exposure: number;
  /** Letters drawn for this view, when it does not use the ones named after the scene. */
  shape?: string;
  /** A heavier outline, for pictures shown small. */
  edge?: number; sat?: number;
  shots?: number[][]; glass?: number[][];
  /** For the still pictures only. `band` keeps part of the spectrum: 0 is violet, 1 is red. */
  band?: number[]; spread?: number;
};
export const sceneOf = (name: SceneName, view: View): Scene => scenes[name][view];
