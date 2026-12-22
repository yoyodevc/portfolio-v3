// A whole screenshot whose caption is wired to it. Point at an underlined phrase and the light
// falls on that part of the picture; press it and the picture moves in for a closer look.
import { useRef, useState, type CSSProperties } from 'react';
import { figures, keyed, srcSet, webp } from '../lib/figures.ts';
import Txt from './Txt.tsx';

type Props = { src: string; caption: string; figure?: string; width?: number; height?: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export default function Plate({ src, caption, figure, width, height }: Props) {
  const fig = figures[src];
  const W = fig?.width ?? width ?? 1600, H = fig?.height ?? height ?? 1000;
  const { parts, found } = keyed(caption, fig?.keys ?? []);
  const [hover, setHover] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState<number | null>(null);
  const [view, setView] = useState<CSSProperties>({});
  const active = hover ?? zoomed;
  // A row of phone screens is too wide to read on a phone, so there it swipes sideways instead of shrinking.
  const row = useRef<HTMLDivElement>(null);
  const wide = W / H > 2;

  // Move in on a box: as close as fits with some air around it, never past the picture's edge.
  function zoom(i: number) {
    if (zoomed === i) return reset();
    const [x, y, w, h] = found[i].box;
    const el = row.current;
    if (el && el.scrollWidth > el.clientWidth + 1) {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollTo({ left: ((x + w / 2) / W) * el.scrollWidth - el.clientWidth / 2, behavior: calm ? 'auto' : 'smooth' });
      return setZoomed(i);
    }
    const vw = clamp(Math.max(w * 1.2, h * 1.2 * (W / H)), W / 3.4, W), vh = vw * (H / W);
    setView({
      '--s': W / vw,
      '--x': clamp(x + w / 2 - vw / 2, 0, W - vw) / W,
      '--y': clamp(y + h / 2 - vh / 2, 0, H - vh) / H,
    } as CSSProperties);
    setZoomed(i);
  }
  function reset() { setView({}); setZoomed(null); }

  const text = caption.replace(/\[TODO[^\]]*\]/g, '').trim() || 'Screenshot';
  return (
    <figure className="plate" style={{ '--r': `${W} / ${H}` } as CSSProperties} onKeyDown={(e) => e.key === 'Escape' && reset()}>
      <div ref={row} className={wide ? 'slide' : undefined}>
        <div className="plate-frame">
          <div className="plate-view" style={view}>
            <img src={webp(src, 1440)} srcSet={srcSet(src, W)} sizes={wide ? '(min-width: 75rem) 64rem, (min-width: 48rem) 94vw, 50rem' : '(min-width: 75rem) 64rem, 94vw'} alt={text} width={W} height={H} loading="lazy" decoding="async" />
            {found.map((k, i) => (
              <span key={k.words} className="plate-box" data-on={active === i || undefined} aria-hidden="true"
                style={{ left: `${(k.box[0] / W) * 100}%`, top: `${(k.box[1] / H) * 100}%`, width: `${(k.box[2] / W) * 100}%`, height: `${(k.box[3] / H) * 100}%` }} />
            ))}
          </div>
          <a className="plate-link" href={src} target="_blank" rel="noopener" title="Open full size"><span className="visually-hidden">Open full size, in a new tab: {figure ?? text}</span></a>
        </div>
      </div>
      <figcaption>
        {figure && <b>{figure}. </b>}
        {parts.map((p, i) => p.key === undefined
          ? <Txt key={i} text={p.text} />
          : (
            // A real button can't wrap across lines in a sentence, so this is a span that acts like one.
            <span key={i} role="button" tabIndex={0} className="key" aria-pressed={zoomed === p.key} data-on={active === p.key || undefined}
              onClick={() => { setHover(null); zoom(p.key!); }}
              onPointerEnter={(e) => e.pointerType === 'mouse' && zoomed === null && setHover(p.key!)}
              onPointerLeave={() => setHover(null)}
              onFocus={(e) => e.target.matches(':focus-visible') && zoomed === null && setHover(p.key!)}
              onBlur={() => setHover(null)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setHover(null); zoom(p.key!); } }}>
              {p.text}
            </span>
          ))}
      </figcaption>
    </figure>
  );
}
