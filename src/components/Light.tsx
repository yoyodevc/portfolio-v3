// Glass with light going through it. A still picture first (see styles.css), then, on devices
// with a graphics card, the live version fades in over it and follows the pointer.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { sceneOf, type SceneName } from '../lib/scenes.ts';

const still = (scene: SceneName, view: string, theme: string) => `url(/light/${scene}-${view}-${theme}.webp)`;

export default function Light({ scene, className = '' }: { scene: SceneName; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let stop: (() => void) | null | undefined, gone = false;
    const small = matchMedia('(max-width: 47.99rem)');
    // Everything people read comes first: wait for the page to finish and go quiet.
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300));
    const start = () => idle(async () => {
      if (gone) return;
      const { startLight } = await import('../lib/light.ts');
      if (gone || !canvas.current) return;
      stop = await startLight(canvas.current, scene, small.matches ? 'tall' : 'wide', setLive).catch(() => null);
      if (gone) stop?.();
    });
    // Then for the first sign of a person, or a few seconds, whichever comes first.
    const signs = ['pointermove', 'pointerdown', 'scroll', 'keydown'];
    let timer = 0;
    const go = () => { clearTimeout(timer); signs.forEach((n) => removeEventListener(n, go)); if (!gone) start(); };
    const ready = () => { signs.forEach((n) => addEventListener(n, go, { passive: true })); timer = window.setTimeout(go, 3000); };
    if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true });
    // A box that changes shape, like a phone turned sideways, needs a fresh canvas.
    const el = canvas.current!, first = { w: el.clientWidth, h: el.clientHeight };
    let settle = 0;
    const flip = () => { setLive(false); setRound((r) => r + 1); };
    const resized = new ResizeObserver(() => {
      clearTimeout(settle);
      if (Math.abs(el.clientWidth / first.w - 1) > 0.08 || Math.abs(el.clientHeight / first.h - 1) > 0.08) settle = window.setTimeout(flip, 250);
    });
    resized.observe(el);
    return () => { gone = true; stop?.(); clearTimeout(timer); signs.forEach((n) => removeEventListener(n, go)); resized.disconnect(); clearTimeout(settle); removeEventListener('load', ready); };
  }, [scene, round]);

  // Only the picture for the current theme and shape is downloaded.
  const vars = {
    '--wd': still(scene, 'wide', 'dark'), '--wl': still(scene, 'wide', 'light'), '--td': still(scene, 'tall', 'dark'), '--tl': still(scene, 'tall', 'light'),
    '--wr': sceneOf(scene, 'wide').size.join(' / '), '--tr': sceneOf(scene, 'tall').size.join(' / '),
  } as CSSProperties;
  return (
    <div className={`light ${className}`} style={vars} data-live={live || undefined} aria-hidden="true">
      <canvas key={round} ref={canvas} />
    </div>
  );
}
