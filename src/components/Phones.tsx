// Two phone screenshots on a piece of the project's sail. The images already include the phone frame.
import { srcSet, webp } from '../lib/figures.ts';
import Cloth from './Cloth.tsx';

type Shot = { src: string; alt: string; width?: number; height?: number };

export default function Phones({ shots, caption, figure }: { shots: Shot[]; caption: string; figure?: string }) {
  return (
    <figure className="phones">
      <Cloth>
        {shots.map(({ src, alt, width = 1044, height = 1948 }) => (
          <img key={src} src={webp(src, 960)} srcSet={srcSet(src, width)} sizes="(min-width: 48rem) 20rem, 44vw" alt={alt} loading="lazy" decoding="async" width={width} height={height} />
        ))}
      </Cloth>
      <figcaption>{figure && <b>{figure}. </b>}{caption}</figcaption>
    </figure>
  );
}
