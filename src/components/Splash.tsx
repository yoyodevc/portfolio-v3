// The first thing on the home page: a sail that comes down while the sea behind it gets ready, printed
// with what there is to see here. When the water moves, the wind takes the sail away. The page underneath
// is there all along, so nobody has to wait: Skip, a key or a scroll opens it at once.
import { useEffect, useRef, useState } from 'react';
import { award } from '../lib/content.ts';
import { gate } from '../lib/splash/gate.ts';
import type { News, Order, Start } from '../lib/splash/sail.ts';
import { work } from '../lib/work.ts';
import './splash.css';

/** What you can do on the first screen. The first one matters most: many people will only see that one. */
const hints = [
  'Press Sail to visit my projects by boat.',
  'Hold a sail and pull it.',
  'Drag the sun to change the hour.',
  'The wind is the real wind in Zamboanga City.',
];
const words = [...work.map((w) => ({ title: w.title, text: w.summary })), award];
/** Nobody waits longer than this, in milliseconds since the page was asked for. */
const PATIENCE = 9000;
/** The light on the cloth at each hour. */
const lights: Record<string, [number, number, number]> = { dawn: [1, 0.86, 0.84], day: [1, 0.97, 0.9], gold: [1.04, 0.9, 0.7], dusk: [1, 0.74, 0.62], night: [0.62, 0.7, 0.98] };

export default function Splash() {
  const canvas = useRef<HTMLCanvasElement>(null), spare = useRef<HTMLCanvasElement>(null), hem = useRef<HTMLDivElement>(null), skip = useRef<() => void>(undefined);
  const [there, setThere] = useState(true), [hint, setHint] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    if (!gate.covered) { setThere(false); return; }
    let give: ((o: Order) => void) | undefined, stop = () => {}, down = false, going = false, ready = false, over = false;
    const off = new AbortController(), on = { signal: off.signal, passive: true };

    const finish = () => { if (over) return; over = true; off.abort(); quiet(); clearInterval(turn); clearTimeout(late); stop(); delete root.dataset.splash; setThere(false); };
    const go = () => {
      if (going) return;
      going = true; root.dataset.splash = 'open'; gate.open();
      if (give) give({ go: true });
      setTimeout(finish, give ? 2600 : 450); // in case the sail never says that it is gone
    };
    skip.current = go;
    const hear = (news: News) => {
      if (news === 'up') canvas.current?.parentElement?.setAttribute('data-up', '');
      if (news === 'down') { down = true; if (ready) go(); }
      if (news === 'gone') finish();
    };

    const quiet = gate.listen((told) => {
      root.style.setProperty('--sewn', String(told.progress));
      give?.({ progress: told.progress });
      if (told.failed) go();
      if (told.ready) { ready = true; if (down || !give) go(); }
    });

    // The cloth is drawn away from the page's own work, so it doesn't stop while the sea is being built.
    void (async () => {
      const [{ print, stripes }] = await Promise.all([import('../lib/splash/print.ts'), document.fonts.load("700 80px 'Familjen Grotesk Variable'"), document.fonts.load("620 20px 'Hanken Grotesk Variable'")]);
      if (going || over || !canvas.current || !spare.current) return;
      const { clientWidth: width, clientHeight: height } = canvas.current, force = new URLSearchParams(location.search).get('sea') === 'force';
      const start = async (): Promise<Omit<Start, 'canvas'>> => ({ print: await createImageBitmap(print(words, width, height, hem.current!.offsetHeight)), stripes, width, height, ratio: Math.min(devicePixelRatio || 1, 2), light: lights[root.dataset.sky ?? ''] ?? lights.day, force });
      const now = { progress: Number(root.style.getPropertyValue('--sewn')) };
      const here = async () => {
        try {
          const { hang } = await import('../lib/splash/sail.ts'), first = await start(); if (going) return;
          const sail = hang({ ...first, canvas: spare.current! }, hear); give = sail.order; stop = sail.stop; give(now);
        } catch { /* the hem and its line of stitches are enough */ }
      };
      if (!('transferControlToOffscreen' in canvas.current) || typeof Worker === 'undefined') return here();
      const worker = new Worker(new URL('../lib/splash/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<News>) => { if (data === 'no') { give = undefined; worker.terminate(); void here(); } else hear(data); };
      worker.onerror = () => hear('gone');
      const first = await start(); if (going) { worker.terminate(); return; }
      const away = canvas.current.transferControlToOffscreen();
      worker.postMessage({ ...first, canvas: away } satisfies Start, [away, first.print]);
      give = (o) => worker.postMessage(o); stop = () => worker.terminate(); give({ progress: Number(root.style.getPropertyValue('--sewn')) });
    })();

    const turn = setInterval(() => setHint((n) => (n + 1) % hints.length), 2600);
    const late = setTimeout(go, Math.max(0, PATIENCE - performance.now()));
    if (scrollY > innerHeight * 0.4) go();
    for (const kind of ['wheel', 'keydown'] as const) addEventListener(kind, go, on);
    let from = 0; const wide = innerWidth;
    addEventListener('resize', () => { if (Math.abs(innerWidth - wide) > 40) go(); }, on); // a phone being turned
    addEventListener('touchstart', (e) => { from = e.touches[0].clientY; }, on);
    addEventListener('touchmove', (e) => { if (Math.abs(e.touches[0].clientY - from) > 24) go(); }, on);
    return () => { over = true; off.abort(); quiet(); clearInterval(turn); clearTimeout(late); stop(); };
  }, []);

  if (!there) return null;
  return (
    <div className="splash">
      <canvas ref={canvas} aria-hidden="true" />
      <canvas ref={spare} aria-hidden="true" />
      <div className="hem" ref={hem}>
        <p key={hint}>{hints[hint]}</p>
        <button type="button" onClick={() => skip.current?.()}>Skip</button>
      </div>
    </div>
  );
}
