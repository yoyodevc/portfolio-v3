// Whole screenshots, mounted in glass on a dark panel, with one colour of light behind them.
// The light is a still picture traced around the glass by scripts/light.mjs, so the pictures and
// the light are both placed from the numbers in scenes.json. Dark in both themes.
import type { CSSProperties, ReactNode } from 'react';
import { srcSet, webp, type Box } from '../lib/figures.ts';
import { sceneOf, type SceneName, type View } from '../lib/scenes.ts';

export type Shot = { src: string; alt: string; width: number; height: number; /** Show only this part of the picture, in its own pixels. */ part?: Box };

const views: View[] = ['wide', 'tall'];
const pc = (n: number) => `${(n * 100).toFixed(3)}%`;
const at = (view: View, name: string, n: number) => ({ [`--${view[0]}${name}`]: pc(n) });

export default function Panel({ scene, shots, sizes, children }: { scene: SceneName; shots: Shot[]; sizes: string; children?: ReactNode }) {
  const place = (i: number) => Object.assign({}, ...views.map((v) => {
    const { size: [W, H], shots: spots = [] } = sceneOf(scene, v), [x, y, w, h] = spots[i];
    return { ...at(v, 'x', x / W), ...at(v, 'y', y / H), ...at(v, 'w', w / W), ...at(v, 'h', h / H) };
  })) as CSSProperties;
  const [wide, tall] = views.map((v) => sceneOf(scene, v).size);
  return (
    <div className="panel" style={{ '--wr': wide.join(' / '), '--tr': tall.join(' / ') } as CSSProperties}>
      <picture>
        <source media="(min-width: 48rem)" srcSet={`/light/${scene}-wide.webp`} width={wide[0]} height={wide[1]} />
        <img className="panel-light" src={`/light/${scene}-tall.webp`} alt="" loading="lazy" decoding="async" width={tall[0]} height={tall[1]} />
      </picture>
      {shots.map(({ src, alt, width, height, part: [x, y, w, h] = [0, 0, width, height] }, i) => (
        <span key={i} className="shot" style={place(i)}>
          <img src={webp(src, 960)} srcSet={srcSet(src, width)} sizes={sizes} alt={alt} loading="lazy" decoding="async" width={width} height={height}
            style={{ left: pc(-x / w), top: pc(-y / h), width: pc(width / w), height: pc(height / h) }} />
        </span>
      ))}
      {children}
    </div>
  );
}
