// Two phone screenshots standing in the light. The images already include the phone frame.
import type { CSSProperties } from 'react';
import { srcSet, webp } from '../lib/figures.ts';
import { sceneOf } from '../lib/scenes.ts';
import Light from './Light.tsx';

type Shot = { src: string; alt: string; width?: number; height?: number };

export default function Phones({ shots, caption, figure }: { shots: Shot[]; caption: string; figure?: string }) {
  // The light is traced around the outline of the phones, and there are two shapes of phone.
  const scene = shots[0].width === 1080 ? 'lotpair' : 'pair';
  const place = (i: number) => {
    const vars: Record<string, string> = {};
    for (const view of ['wide', 'tall'] as const) {
      const { size: [W], phones = [] } = sceneOf(scene, view), [x, y, w] = phones[i];
      [x, y, w].forEach((n, k) => { vars[`--${view[0]}${'xyw'[k]}`] = `${((n / W) * 100).toFixed(3)}%`; });
    }
    return vars as CSSProperties;
  };
  return (
    <figure className="phones">
      <div className="phones-stage">
        <Light scene={scene} lazy />
        {shots.map((s, i) => (
          <img key={s.src} style={place(i)} src={webp(s.src, 960)} srcSet={srcSet(s.src)} sizes="(min-width: 48rem) 20rem, 44vw" alt={s.alt} width={s.width ?? 1044} height={s.height ?? 1948} loading="lazy" decoding="async" />
        ))}
      </div>
      <figcaption>{figure && <b>{figure}. </b>}{caption}</figcaption>
    </figure>
  );
}
