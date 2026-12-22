// Sailcloth behind a screenshot, in the colours of its project. A picture first, then real cloth
// that moves in the wind and when the pointer brushes it.
import { useEffect, useRef, useState, type ReactNode } from 'react';

const paintOf: Record<string, 'ember' | 'reef' | 'night'> = { 'drrmo-eams': 'ember', 'personal-password': 'reef', 'lot-selector': 'night' };

export default function Cloth({ project, stitches, className = '', children }: { /** Left out, the cloth takes the project of the page around it. */ project?: string; stitches?: number; className?: string; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const el = canvas.current!;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let stop: (() => void) | undefined, gone = false;
    const near = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      const [{ hang }, { paints }] = await Promise.all([import('../lib/sea/sheet.ts'), import('../lib/sea/boats.ts')]);
      if (gone) return;
      const id = project ?? el.closest<HTMLElement>('[data-project]')?.dataset.project ?? '';
      const force = new URLSearchParams(location.search).get('sea') === 'force';
      try { stop = hang(el, stitches ? paints.garden : paints[paintOf[id] ?? 'ember'], { stitches, force, onStop: () => setLive(false) }); setLive(true); } catch { /* the picture stays */ }
    }, { rootMargin: '300px' });
    near.observe(el);
    return () => { gone = true; near.disconnect(); stop?.(); };
  }, [project, stitches]);
  return <div className={`cloth ${className}`} data-live={live || undefined}><canvas ref={canvas} aria-hidden="true" />{children}</div>;
}
