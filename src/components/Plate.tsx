// A screenshot whose caption is wired to it. Point at an underlined phrase and the light falls on
// that part of the picture; press it and the picture moves in for a closer look.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { figures, keyed, srcSet, webp, type Box } from '../lib/figures.ts';
import Txt from './Txt.tsx';

type Props = {
  src: string; caption: string; alt?: string; figure?: string; width?: number; height?: number;
  /** The part of the picture shown at rest, in original pixels. `cropSm` is for narrow screens. */
  crop?: Box; cropSm?: Box;
  /** A second picture of the same view, wiped in from the right. */
  night?: { src: string; label: string };
  href?: string; sizes?: string; eager?: boolean; className?: string; children?: ReactNode;
};

const SMALL = '(max-width: 47.99rem)';
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export default function Plate({ src, caption, alt, figure, width, height, crop, cropSm, night, href, sizes = '(min-width: 75rem) 64rem, 94vw', eager, className = '', children }: Props) {
  const fig = figures[src];
  const W = fig?.width ?? width ?? 1600, H = fig?.height ?? height ?? 1000;
  const { parts, found } = keyed(caption, fig?.keys ?? []);
  const [hover, setHover] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState<number | null>(null);
  const [view, setView] = useState<CSSProperties>({});
  const [wipe, setWipe] = useState(60);
  const active = hover ?? zoomed;
  const full: Box = [0, 0, W, H];
  const big = crop ?? fig?.crop ?? full, small = cropSm ?? big;

  // Move in on a box: as close as fits with some air around it, never past the picture's edge.
  function zoom(i: number) {
    if (zoomed === i) return reset();
    const [, , cw, ch] = matchMedia(SMALL).matches ? small : big;
    const [x, y, w, h] = found[i].box;
    const vw = clamp(Math.max(w * 1.2, h * 1.2 * (cw / ch)), cw / 3.4, cw);
    const vh = vw * (ch / cw);
    setView({
      '--s': cw / vw,
      '--x': clamp(x + w / 2 - vw / 2, 0, Math.max(0, W - vw)) / W,
      '--y': clamp(y + h / 2 - vh / 2, 0, Math.max(0, H - vh)) / H,
    } as CSSProperties);
    setZoomed(i);
  }
  function reset() { setView({}); setZoomed(null); }

  const vars = { '--iw': W, '--ih': H, ...box('l', big), ...box('m', small) } as CSSProperties;
  const text = alt ?? (caption.replace(/\[TODO[^\]]*\]/g, '').trim() || 'Screenshot');
  const img = (
    <img src={webp(src, 1440)} srcSet={srcSet(src)} sizes={sizes} alt={text} width={W} height={H}
      loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" />
  );

  return (
    <figure className={`plate ${className}`} style={vars} onKeyDown={(e) => e.key === 'Escape' && reset()}>
      <div className="plate-frame" data-zoomed={zoomed !== null || undefined}>
        <div className="plate-view" style={view}>
          {img}
          {night && (
            <img className="plate-night" src={webp(night.src, 1440)} srcSet={srcSet(night.src)} sizes={sizes} alt="" width={W} height={H} loading="lazy" decoding="async" style={{ clipPath: `inset(0 0 0 ${wipe}%)` }} />
          )}
          {found.map((k, i) => (
            <span key={k.words} className="plate-box" data-on={active === i || undefined} aria-hidden="true"
              style={{ left: `${(k.box[0] / W) * 100}%`, top: `${(k.box[1] / H) * 100}%`, width: `${(k.box[2] / W) * 100}%`, height: `${(k.box[3] / H) * 100}%` }} />
          ))}
        </div>
        {href
          ? <a className="plate-link" href={href} tabIndex={-1} aria-hidden="true" />
          : <a className="plate-link" href={src} target="_blank" rel="noopener" title="Open full size"><span className="visually-hidden">Open full size, in a new tab: {figure ?? text}</span></a>}
        {night && (
          <div className="plate-wipe" style={{ '--w': `${wipe}%` } as CSSProperties}>
            <input type="range" min={0} max={100} value={wipe} aria-label={night.label} onChange={(e) => setWipe(+e.target.value)} />
            <span aria-hidden="true" />
          </div>
        )}
        {children}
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

function box(p: string, [x, y, w, h]: Box) {
  return { [`--${p}x`]: x, [`--${p}y`]: y, [`--${p}w`]: w, [`--${p}h`]: h };
}
