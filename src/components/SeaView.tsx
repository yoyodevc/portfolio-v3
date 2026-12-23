// The sea behind a page. A still picture first (see styles.css), then, on devices with a graphics
// card, the live scene fades in over it. Scrolling moves the camera; the page slides over the top.
import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from 'react';
import { gate } from '../lib/splash/gate.ts';
import type { Sea } from '../lib/sea/scene.ts';
import type { ShotName } from '../lib/sea/shots.ts';

export type SeaHandle = { setHour(hour: number): void; setWeather(wind: number, clouds: number): void; view(): Sea | null };
type Props = {
  shot: ShotName;
  /** The part of the page the sea shows through. */
  over: string;
  /** A second place, further down the page. */
  end?: { shot: ShotName; over: string };
  /** A heading made of one span per line, to stand on the horizon. */
  heading?: string;
  handle?: Ref<SeaHandle>;
  /** Told when the live scene starts, and when it has to stop. */
  onLive?: (on: boolean) => void;
};

const DPR = () => Math.min(devicePixelRatio || 1, 3);

/** Draws the heading exactly as the browser set it. Null when the browser can't match its letter spacing. */
function letters(h: HTMLElement) {
  const style = getComputedStyle(h), size = parseFloat(style.fontSize), box = h.getBoundingClientRect(), pad = size * 0.2;
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  if (!c || !('letterSpacing' in c)) return null;
  const w = box.width + pad * 2, height = box.height + pad * 2, k = Math.min(DPR(), 2048 / w);
  canvas.width = Math.ceil(w * k); canvas.height = Math.ceil(height * k);
  c.scale(k, k); c.font = `${style.fontWeight} ${size}px ${style.fontFamily}`; c.letterSpacing = style.letterSpacing;
  for (const line of h.children) {
    const r = line.getBoundingClientRect(), text = line.textContent!.trim(), m = c.measureText(text);
    c.fillText(text, r.left - box.left + pad, r.top - box.top + pad + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
  }
  return { canvas, box: { x: box.left - pad, y: box.top + scrollY - pad, w, h: height } };
}

export default function SeaView({ shot, over, end, heading, handle, onLive }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), sea = useRef<Sea | null>(null);
  const want = useRef<{ hour?: number; weather?: [number, number] }>({});
  const [live, setLive] = useState(false);

  useImperativeHandle(handle, () => ({
    setHour(hour) { want.current.hour = hour; sea.current?.setHour(hour); if (sea.current) document.documentElement.style.setProperty('--sky-ink', sea.current.ink); },
    setWeather(...w) { want.current.weather = w; sea.current?.setWeather(...w); },
    view: () => sea.current,
  }), []);
  // Someone who asked for less motion gets still pictures, and those can't sail.
  useEffect(() => onLive?.(live && !matchMedia('(prefers-reduced-motion: reduce)').matches), [live, onLive]);

  useEffect(() => {
    const root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)').matches, off = new AbortController(), on = { signal: off.signal, passive: true };
    const force = new URLSearchParams(location.search).get('sea') === 'force';
    const part = document.querySelector<HTMLElement>(over)!, last = end && document.querySelector<HTMLElement>(end.over);
    const paper = document.querySelector<HTMLElement>('.page');
    let gone = false;

    // The words on the sea stand still while the paper slides over them. Someone moving by keyboard
    // must still see where they are, so slide the paper out of the way of whatever has the focus.
    document.addEventListener('focusin', (e) => {
      const at = e.target as HTMLElement, words = at.closest('.crowd, .cover, .contact');
      if (!paper || !words || !at.matches(':focus-visible')) return;
      // After the browser's own scroll to the focus.
      setTimeout(() => {
        const r = at.getBoundingClientRect(), box = paper.getBoundingClientRect(), from = words.getBoundingClientRect().top;
        if (r.bottom <= box.top || r.top >= box.bottom) return;
        scrollBy({ top: last?.contains(at) ? box.bottom - (r.top - from) + 24 : box.top - (r.bottom - from) - 24, behavior: 'instant' });
      }, 30);
    }, on);

    const start = async () => {
      if (gone || !canvas.current) return;
      const { Sea } = await import('../lib/sea/scene.ts');
      await document.fonts.ready;
      if (gone || !canvas.current) return;
      let view: Sea;
      const stopped = () => { sea.current = null; root.removeAttribute('data-name'); root.style.removeProperty('--sky-ink'); setLive(false); gate.tell({ failed: true }); };
      gate.tell({ progress: 0.15 });
      try { view = await Sea.open(canvas.current, { shot, hour: want.current.hour, still, force, covered: gate.covered, onProgress: (done) => gate.tell({ progress: 0.15 + 0.85 * done, ready: done >= 1 }), onStop: stopped }); } catch { gate.tell({ failed: true }); return; }
      if (gone) { view.dispose(); return; }
      gate.whenOpen(() => view.uncover());
      if (want.current.hour !== undefined) view.setHour(want.current.hour, true);
      sea.current = view;
      if (force) (window as unknown as { __sea: Sea }).__sea = view; // for the tests
      if (want.current.weather) view.setWeather(...want.current.weather);
      if (want.current.hour !== undefined) root.style.setProperty('--sky-ink', view.ink);

      // Where the camera is depends on how much of the sea the paper leaves open, above it and below it.
      const scroll = () => {
        const h = innerHeight, box = paper?.getBoundingClientRect(), top = box ? box.top : part.getBoundingClientRect().bottom;
        if (end && box && box.bottom < h) { view.setShot(end.shot); view.setProgress(still ? 1 : (h - box.bottom) / h); view.setShown(true); return; }
        const first = top + scrollY, p = scrollY / Math.max(first - h, h * 0.9);
        view.setShot(shot); view.setProgress(still ? Math.round(first > h * 1.5 ? p : 0) : p); view.setShown(top > 0);
      };
      scroll();
      addEventListener('scroll', scroll, on);

      let shows = false, named = false;
      const h1 = !still && heading ? document.querySelector<HTMLElement>(heading) : null;
      const name = () => {
        if (!h1) return;
        const drawn = letters(h1);
        // On a very low screen the name would end up under water. Then the page's own heading stays.
        if (!drawn || h1.getBoundingClientRect().bottom + scrollY > view.waterline + 12) { view.clearName(); named = false; root.removeAttribute('data-name'); return; }
        view.setName(drawn.canvas, drawn.box); named = true; if (shows) root.setAttribute('data-name', 'live');
      };
      name();
      let settle = 0;
      addEventListener('resize', () => { clearTimeout(settle); settle = window.setTimeout(() => { name(); scroll(); }, 60); }, on);

      // Hold a sail and pull, or touch the water.
      const at = (e: PointerEvent): [number, number] => [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2];
      let was: [number, number] | null = null, holding = false;
      const inSea = (e: Event) => { if (view.sailingNow) return false; const t = e.target as Element; return (part.contains(t) || !!last?.contains(t)) && !t.closest('a, button, input, label'); };
      if (!still) {
        addEventListener('pointermove', (e) => {
          if (view.sailingNow || (e.pointerType === 'touch' && !holding)) return;
          const p = at(e); view.point(...p, was ? Math.hypot(p[0] - was[0], p[1] - was[1]) : 0); was = p;
          if (e.pointerType === 'mouse') root.style.cursor = holding ? 'grabbing' : inSea(e) && view.over(...p) ? 'grab' : '';
        }, on);
        addEventListener('pointerdown', (e) => { if (e.button || !inSea(e)) return; holding = view.press(...at(e)); if (holding) { root.dataset.holding = ''; if (e.pointerType === 'mouse') e.preventDefault(); } }, { signal: off.signal });
        for (const n of ['pointerup', 'pointercancel', 'blur'] as const) addEventListener(n, () => { if (holding) { view.release(); holding = false; delete root.dataset.holding; root.style.cursor = ''; } }, on);
      }
      // The still picture stays until the first clouds are done, so the sky never blinks.
      const show = () => {
        if (gone || sea.current !== view) return;
        if (!view.complete) { requestAnimationFrame(show); return; }
        setLive(true);
        // The page's own name stays until the scene has faded in, or it would dip out of sight for a moment.
        const hand = () => { if (shows || gone || sea.current !== view) return; shows = true; if (named) root.setAttribute('data-name', 'live'); };
        if (gate.covered) return hand();
        canvas.current?.addEventListener('transitionend', hand, { ...on, once: true }); addEventListener('scroll', hand, { ...on, once: true });
      };
      requestAnimationFrame(show);
      if (end) (window.requestIdleCallback ?? setTimeout)(() => { if (!gone) view.prepare(end.shot); });
    };
    // Everything people read comes first: wait for the page to finish, be on the screen (hence two frames) and go quiet.
    const idle = () => (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200)))(() => void start());
    const soon = () => requestAnimationFrame(() => requestAnimationFrame(idle));
    // Behind the splash there is nothing to disturb, so start as soon as the splash itself is on the screen.
    if (gate.covered) requestAnimationFrame(() => setTimeout(() => void start()));
    else if (document.readyState === 'complete') soon(); else addEventListener('load', soon, { once: true, signal: off.signal });
    return () => { gone = true; off.abort(); sea.current?.dispose(); sea.current = null; root.removeAttribute('data-name'); };
  }, [shot, over, end?.shot, end?.over, heading]);

  const picture = shot === 'home' ? undefined : ({ '--wide': `url(/sea/${shot}-wide.webp)`, '--tall': `url(/sea/${shot}-tall.webp)` } as CSSProperties);
  return <div className="sea" style={picture} data-live={live || undefined} aria-hidden="true"><canvas ref={canvas} /></div>;
}
