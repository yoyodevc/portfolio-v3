// Two phone screenshots on a panel. The images already include the phone frame.
import Panel from './Panel.tsx';

type Shot = { src: string; alt: string; width?: number; height?: number };

export default function Phones({ shots, caption, figure }: { shots: Shot[]; caption: string; figure?: string }) {
  return (
    <figure className="phones">
      {/* The light is traced around the outline of the phones, and there are two shapes of phone. */}
      <Panel scene={shots[0].width === 1080 ? 'lotpair' : 'pair'} sizes="(min-width: 48rem) 20rem, 44vw" shots={shots.map((s) => ({ width: 1044, height: 1948, ...s }))} />
      <figcaption>{figure && <b>{figure}. </b>}{caption}</figcaption>
    </figure>
  );
}
