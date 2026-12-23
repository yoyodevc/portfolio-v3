// The engine with the lid off. Everything here is read from the running scene, nothing is staged:
// the split shows the same frame drawn twice, the numbers are measured, and the wave code is the
// text the graphics card is running.
import { useEffect, useRef, useState, type KeyboardEvent as Key, type PointerEvent as Press, type RefObject } from 'react';
import { COLS, ROWS } from '../lib/sea/cloth.ts';
import { add, clamp, type V3 } from '../lib/sea/math.ts';
import { CELLS } from '../lib/sea/ripples.ts';
import { KNOT } from '../lib/sea/sailing.ts';
import type { Inset, Sea } from '../lib/sea/scene.ts';
import type { Voyage } from '../lib/sea/voyage.ts';
import { numbers, WAVES } from '../lib/sea/waves.ts';
import { arrow, hold } from './Stage.tsx';

const whole = (n: number) => Math.round(n).toLocaleString('en-US');
const pictures: { kind: Inset['kind']; name: string; about: string }[] = [
  { kind: 'mirror', name: 'Mirror', about: 'The boats upside down, for the water to reflect.' },
  { kind: 'wake', name: 'Wake', about: `${whole(CELLS)} by ${whole(CELLS)} cells of moving water around you.` },
  { kind: 'cloth', name: 'Sail', about: `${COLS} by ${ROWS} points. Each pixel is one of them.` },
];
const forces = ['wind', 'lift', 'drag', 'drive'] as const;

/** Colours for the code: comments, numbers, types and words of the language. */
const paint = (code: string) => code.split(/(\/\/.*|\b(?:const|float|int|vec[23]|for|return)\b|\b\d+\.?\d*\b)/).map((t, i) => (i % 2 ? <span key={i} className={t.startsWith('//') ? 'c' : /^\d/.test(t) ? 'n' : 'k'}>{t}</span> : t));

export default function Engine({ sea, trip, draw }: { sea: Sea; trip: Voyage; draw: RefObject<((v: Voyage) => void) | null> }) {
  const [split, setSplit] = useState(1), [tab, setTab] = useState<'numbers' | 'code'>('numbers'), [text, setText] = useState(WAVES), [wrong, setWrong] = useState<string | null>(null);
  const boxes = useRef<(HTMLDivElement | null)[]>([]), cells = useRef<Record<string, HTMLElement | null>>({}), graph = useRef<HTMLCanvasElement>(null), lines = useRef<Record<string, SVGGElement | null>>({}), edited = useRef(false);

  // The working wipes in from the right once its shaders are ready.
  useEffect(() => {
    let frame = 0, gone = false; const to = innerWidth < 768 ? 0.5 : 0.4;
    void sea.warm('xray').then(() => { const began = performance.now(), go = (t: number) => { const k = clamp((t - began) / 900); setSplit(1 - (1 - to) * (1 - (1 - k) ** 3)); if (k < 1 && !gone) frame = requestAnimationFrame(go); }; if (!gone) frame = requestAnimationFrame(go); }, (e) => console.warn('The engine view could not start.', e));
    return () => { gone = true; cancelAnimationFrame(frame); sea.split = 1; sea.insets = []; };
  }, [sea]);
  useEffect(() => { sea.split = split; }, [sea, split]);

  useEffect(() => {
    const times: number[] = []; let n = 0;
    draw.current = (v) => {
      const { stats } = sea; times.push(stats.frame); if (times.length > 120) times.shift();
      sea.insets = boxes.current.flatMap((el, i) => { const r = el?.getBoundingClientRect(); return r?.width ? [{ kind: pictures[i].kind, x: r.left, y: r.top, w: r.width, h: r.height }] : []; });
      // The forces on the sail, drawn where they act.
      const p = v.push, wind = Math.hypot(...p.wind) || 1, across = [p.drive - (p.drag * p.wind[0]) / wind, p.side - (p.drag * p.wind[1]) / wind], at = hold(v);
      const all: Record<(typeof forces)[number], [V3, string]> = {
        wind: [arrow(v, p.wind[0], p.wind[1], 0.42), `Wind on the sail ${(wind / KNOT).toFixed(0)} kn`], lift: [arrow(v, across[0], across[1], 0.013), `Lift ${whole(p.lift)} N`],
        drag: [arrow(v, p.wind[0] / wind, p.wind[1] / wind, p.drag * 0.013), `Drag ${whole(p.drag)} N`], drive: [arrow(v, p.drive, 0, 0.02), `Drive ${whole(p.drive)} N`],
      };
      for (const name of forces) {
        const g = lines.current[name]; if (!g) continue; const [d, label] = all[name], a = name === 'wind' ? add(at, [-d[0], 0, -d[2]]) : at, b = name === 'wind' ? at : add(at, d), [x1, y1, w1] = sea.project(a), [x2, y2, w2] = sea.project(b), far = Math.hypot(x2 - x1, y2 - y1);
        g.style.display = w1 > 0.5 && w2 > 0.5 && far > 12 ? '' : 'none';
        const angle = Math.atan2(y2 - y1, x2 - x1), [line, tip, words] = g.children; for (const [k, val] of [['x1', x1], ['y1', y1], ['x2', x2 - Math.cos(angle) * 9], ['y2', y2 - Math.sin(angle) * 9]] as const) line.setAttribute(k, val.toFixed(1));
        tip.setAttribute('transform', `translate(${x2.toFixed(1)} ${y2.toFixed(1)}) rotate(${((angle * 180) / Math.PI).toFixed(1)})`);
        // The label stands past the point of its arrow, or before the tail of the wind.
        const way = name === 'wind' ? -1 : 1, [ex, ey] = name === 'wind' ? [x1, y1] : [x2, y2], c = Math.cos(angle) * way;
        words.setAttribute('x', (ex + c * 14).toFixed(1)); words.setAttribute('y', (ey + Math.sin(angle) * way * 20 + 5).toFixed(1)); words.setAttribute('text-anchor', c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle'); words.textContent = label;
      }
      if (n++ % 12) return;
      const { facts } = sea, put = (k: string, s: string) => { const el = cells.current[k]; if (el) el.textContent = s; }, usual = times.slice().sort((a, b) => a - b)[times.length >> 1];
      put('frame', `${(1000 / usual).toFixed(0)} a second`); put('script', `${stats.script.toFixed(1)} ms`); put('card', facts.timed && stats.card ? `${stats.card.toFixed(1)} ms` : 'Not told by this browser');
      put('calls', whole(stats.calls)); put('triangles', whole(stats.triangles)); put('size', `${facts.width} by ${facts.height}`); put('boats', `${facts.boats}, ${facts.cloths} with simulated sails`); put('drops', whole(stats.points));
      const c = graph.current?.getContext('2d'); if (!c) return; const { width: w, height: h } = c.canvas; c.clearRect(0, 0, w, h);
      c.fillStyle = 'rgb(255 255 255 / .22)'; c.fillRect(0, h - (16.7 / 40) * h, w, 1);
      times.forEach((t, i) => { const y = Math.min(t / 40, 1) * h; c.fillStyle = t > 24 ? '#ff8277' : '#7fd8ff'; c.fillRect((i / 120) * w, h - y, w / 120 - 1, y); });
    };
    return () => { draw.current = null; };
  }, [sea, draw]);

  // Type, and the sea changes. Wrong code leaves the last good sea running.
  useEffect(() => {
    if (!edited.current) return;
    const t = setTimeout(() => { const bad = sea.setWaves(text); setWrong(bad); if (!bad) trip.waves = numbers(text); }, 350);
    return () => clearTimeout(t);
  }, [text, sea, trip]);
  useEffect(() => () => { if (edited.current) sea.setWaves(WAVES); }, [sea]);
  const write = (s: string) => { edited.current = true; setText(s); };

  const slide = (e: Press<HTMLDivElement>) => { if (e.buttons & 1) setSplit(clamp(e.clientX / innerWidth, 0.03, 0.97)); };
  const nudge = (e: Key) => { const by = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key]; if (by) { e.preventDefault(); setSplit((s) => clamp(s + by, 0.03, 0.97)); } };
  const row = (k: string, name: string) => <div key={k}><dt>{name}</dt><dd ref={(el) => { cells.current[k] = el; }}>...</dd></div>;
  return (
    <>
      <div className="split" style={{ left: `${split * 100}%` }} role="slider" tabIndex={0} aria-label="Where the working starts to show" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={slide} onKeyDown={nudge}><i /></div>
      <svg className="forces" aria-hidden="true" style={{ clipPath: `inset(0 0 0 ${split * 100}%)` }}>
        {forces.map((f) => <g key={f} ref={(el) => { lines.current[f] = el; }} className={f}><line /><path d="M0 0L-13-6V6Z" /><text /></g>)}
      </svg>
      <section className="engine" aria-label="Inside the engine" data-tab={tab}>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'numbers'} onClick={() => setTab('numbers')}>What it does</button>
          <button type="button" role="tab" aria-selected={tab === 'code'} onClick={() => setTab('code')}>Edit the waves</button>
        </div>
        {tab === 'numbers' ? (
          <div role="tabpanel">
            <canvas ref={graph} width="280" height="44" aria-hidden="true" />
            <dl>{row('frame', 'Frames')}{row('script', 'Script, each frame')}{row('card', 'Graphics card')}{row('size', 'Pixels')}{row('calls', 'Draw calls')}{row('triangles', 'Triangles')}{row('boats', 'Boats')}{row('drops', 'Drops of spray')}</dl>
          </div>
        ) : (
          <div role="tabpanel" className="code">
            <div><pre aria-hidden="true">{paint(text)}{'\n'}</pre><textarea value={text} onChange={(e) => write(e.target.value)} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-label="The wave shader. Changes run as you type." wrap="off" /></div>
            <p role="status">{wrong ?? 'Running on your graphics card.'}{text !== WAVES && <button type="button" onClick={() => write(WAVES)}>Put it back</button>}</p>
          </div>
        )}
      </section>
      <ul className="insets">{pictures.map((p, i) => <li key={p.kind}><div ref={(el) => { boxes.current[i] = el; }} className={p.kind} /><p><b>{p.name}</b> {p.about}</p></li>)}</ul>
    </>
  );
}
