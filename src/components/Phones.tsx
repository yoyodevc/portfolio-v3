// Phone screenshots side by side. The images already include the phone frame.
import { srcSet, webp } from '../lib/figures.ts';

type Shot = { src: string; alt: string; width?: number; height?: number };

export default function Phones({ shots, caption, figure }: { shots: Shot[]; caption: string; figure?: string }) {
  return (
    <figure className="phones">
      <div className="phones-stage">
        {shots.map((s) => (
          <img key={s.src} src={webp(s.src, 960)} srcSet={srcSet(s.src)} sizes="(min-width: 48rem) 20rem, 44vw" alt={s.alt} width={s.width ?? 1044} height={s.height ?? 1948} loading="lazy" decoding="async" />
        ))}
      </div>
      <figcaption>{figure && <b>{figure}. </b>}{caption}</figcaption>
    </figure>
  );
}
