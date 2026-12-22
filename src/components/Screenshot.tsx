// A case study screenshot. With a `src` it is a keyed plate; without one, a labelled placeholder.
import Plate from './Plate.tsx';
import Txt from './Txt.tsx';

type Props = { src?: string; caption: string; figure?: string; width?: number; height?: number };

export default function Screenshot({ src, ...rest }: Props) {
  if (src) return <Plate src={src} {...rest} />;
  return (
    <figure className="plate">
      <div className="placeholder" role="img" aria-label="Screenshot placeholder, image not added yet">
        <strong>Screenshot placeholder</strong>
        <mark className="todo">[TODO: add image]</mark>
      </div>
      <figcaption>{rest.figure && <b>{rest.figure}. </b>}<Txt text={rest.caption} /></figcaption>
    </figure>
  );
}
