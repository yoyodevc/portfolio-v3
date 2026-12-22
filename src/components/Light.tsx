// Glass with light going through it. A still picture first (see styles.css), then, on devices
// with a graphics card, the live version fades in over it and follows the pointer.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { sceneOf, type SceneName } from '../lib/scenes.ts';

const still = (scene: SceneName, view: string, theme: string) => `url(/light/${scene}-${view}-${theme}.webp)`;

export default function Light({ scene, className = '', lazy }: { scene: SceneName; className?: string; /** Start when scrolled to, and only on larger screens. */ lazy?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let stop: (() => void) | null | undefined, gone = false;
    const small = matchMedia('(max-width: 47.99rem)');
    if (lazy && small.matches) return;
    // Everything people read comes first: wait for the page to finish and go quiet.
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300));
    const start = () => idle(async () => {
      if (gone) return;
      const { startLight } = await import('../lib/light.ts');
      if (gone || !canvas.current) return;
      stop = await startLight(canvas.current, scene, small.matches ? 'tall' : 'wide', setLive).catch(() => null);
      if (gone) stop?.();
    });
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); start(); } });
    // Then for the first sign of a person, or a few seconds, whichever comes first.
    const signs = ['pointermove', 'pointerdown', 'scroll', 'keydown'];
    let timer = 0;
    const go = () => { clearTimeout(timer); signs.forEach((n) => removeEventListener(n, go)); if (!gone) { if (lazy) near.observe(canvas.current!); else start(); } };
    const ready = () => { signs.forEach((n) => addEventListener(n, go, { passive: true })); timer = window.setTimeout(go, 3000); };
    if (document.readyState === 'complete') ready(); else addEventListener('load', ready, { once: true });
    // A phone turned sideways needs the other composition, on a fresh canvas.
    const flip = () => { setLive(false); setRound((r) => r + 1); };
    small.addEventListener('change', flip);
    return () => { gone = true; stop?.(); clearTimeout(timer); signs.forEach((n) => removeEventListener(n, go)); near.disconnect(); removeEventListener('load', ready); small.removeEventListener('change', flip); };
  }, [scene, lazy, round]);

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
