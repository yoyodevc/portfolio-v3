// Sailing, and the look inside the engine. Both happen on the sea that is already behind the page:
// this only puts instruments over it and hands your keys, mouse or finger to the boat.
import { useEffect, useRef, useState, type PointerEvent as Press } from 'react';
import { createPortal } from 'react-dom';
import { projects, setOut } from '../lib/sea/kit.ts';
import { add, bow, clamp, point as place, scale, starboard, type V3 } from '../lib/sea/math.ts';
import { gently } from '../lib/sea/parts.ts';
import { heading, KNOT, point as wayOf, polar, wrap } from '../lib/sea/sailing.ts';
import type { Sea } from '../lib/sea/scene.ts';
import { ISLAND, places, seats, type Seat, type Voyage } from '../lib/sea/voyage.ts';
import { Sound } from '../lib/sound.ts';
import { weather } from '../lib/weather.ts';
import { work } from '../lib/work.ts';
import Arrow from './Arrow.tsx';
import Engine from './Engine.tsx';
import './stage.css';

/** Where you can sail to, in the order of `places`: the three projects, and then the island. */
const stops = [...projects.map((id) => work.find((w) => w.id === id)!), { id: 'island', title: 'Great Santa Cruz Island', summary: 'The sand is pink because crushed red coral is mixed into it.' }];
const seatName: Record<Seat, string> = { chase: 'Behind the boat', deck: 'On deck', above: 'From above' };
const deg = (r: number) => (r * 180) / Math.PI;
const keys: Record<string, [side: number, rope: number]> = { ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0], ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1] };

/** The polar as a closed shape around the middle, with the wind coming from the top. */
function shape(speeds: number[], top: number) {
  const at = (i: number, side: number) => { const a = (i * Math.PI) / 36, r = (speeds[i] / top) * 62; return `${(side * Math.sin(a) * r).toFixed(1)},${(-Math.cos(a) * r).toFixed(1)}`; };
  return `M${speeds.map((_, i) => at(i, 1)).join('L')}L${speeds.map((_, i) => at(36 - i, -1)).join('L')}Z`;
}

export default function Stage({ sea, inside, onLeave }: { sea: Sea; inside: boolean; onLeave: () => void }) {
  const [trip, setTrip] = useState<Voyage | null>(null), [open, setOpen] = useState(inside), [seat, setSeat] = useState<Seat>('chase'), [loud, setLoud] = useState(false);
  // What the pilot, the pier and the hint show. Copied from the trip only when it changes.
  const [now, setNow] = useState<{ goal: number | null; at: number | null; own: boolean; loose: boolean }>({ goal: 0, at: null, own: false, loose: false });
  const root = useRef<HTMLDivElement>(null), speed = useRef<HTMLElement>(null), way = useRef<HTMLElement>(null), rose = useRef<SVGGElement>(null), dot = useRef<SVGCircleElement>(null), north = useRef<SVGGElement>(null), curve = useRef<SVGPathElement>(null);
  const flags = useRef<(HTMLButtonElement | null)[]>([]), pins = useRef<(SVGCircleElement | null)[]>([]), sound = useRef<Sound | null>(null), from = useRef<number | null>(null), draw = useRef<((v: Voyage) => void) | null>(null);
  const held = useRef(new Set<string>()), drag = useRef<{ x: number; id: number } | null>(null), leave = useRef(onLeave); leave.current = onLeave;

  useEffect(() => {
    let gone = false, voyage: Voyage | null = null, fastest = 1, wind = 0, busy = false, sheet = 0.5;
    const html = document.documentElement, back = document.activeElement as HTMLElement | null, off = new AbortController();
    const rest = document.querySelectorAll<HTMLElement>('#root > *'); rest.forEach((el) => { el.inert = true; });
    html.dataset.stage = ''; scrollTo({ top: 0, behavior: 'instant' }); root.current?.focus({ preventScroll: true });
    void weather().then((w) => { from.current = w?.from ?? null; });

    const frame = () => {
      const v = voyage!, { me } = v, W = innerWidth, H = innerHeight, k = held.current;
      // Keys: left and right turn the rudder, up and down pull the rope in or let it out.
      const [side, rope] = [...k].reduce(([a, b], key) => [a + keys[key][0], b + keys[key][1]], [0, 0]);
      if (!drag.current && (side || k.size || v.hands.rudder)) v.steer(clamp(side, -1, 1));
      if (rope) { sheet = clamp((v.hands.sheet ?? sheet) + rope * 0.012); v.hands.sheet = sheet; }

      const knots = me.ahead / KNOT, to = v.air.to, f = bow(me.yaw), s = starboard(me.yaw), windward = Math.atan2(-(to[0] * s[0] + to[1] * s[1]), -(to[0] * f[0] + to[1] * f[1]));
      speed.current!.textContent = Math.max(knots, 0).toFixed(1); way.current!.textContent = v.at !== null ? 'Sails eased' : wayOf(windward);
      // The wind changed: work the dial out again, a little at a time.
      if (!busy && Math.abs(v.air.speed - wind) > 0.35) { busy = true; wind = v.air.speed; void gently(polar(wind), 2).then((p) => { busy = false; if (gone) return; fastest = Math.max(...p); curve.current?.setAttribute('d', shape(p, fastest)); }); }
      rose.current!.setAttribute('transform', `rotate(${deg(windward).toFixed(1)})`);
      const r = Math.min(Math.max(me.ahead, 0) / fastest, 1.1) * 62; dot.current!.setAttribute('cy', (-r).toFixed(1));
      if (from.current !== null) { north.current!.style.display = ''; north.current!.setAttribute('transform', `rotate(${(deg(windward) - from.current).toFixed(1)})`); }

      const roof = W < 1200 && v.goal !== null ? 168 : 108, first = root.current?.dataset.open !== undefined && W > 768 ? 360 : 0, set: number[][] = []; // clear of the hint and of the engine's panel
      // The flag of the place you sail to finds its spot first, the others make room for it.
      for (const i of stops.map((_, n) => n).sort((a, b) => Number(b === v.goal) - Number(a === v.goal))) {
        const [x, z] = places[i], turn = wrap(me.yaw - heading(x - me.x, z - me.z)), flag = flags.current[i];
        pins.current[i]?.setAttribute('transform', `rotate(${deg(turn).toFixed(1)})`);
        if (!flag) continue;
        const [px, py, ahead] = sea.project([x, 7.6, z]), wide = flag.offsetWidth, high = flag.offsetHeight, edge = wide / 2 + 12, seen = ahead > 0 && px > -40 && px < W + 40;
        // Out of view, the flag waits at the side you have to turn to.
        const mid = seen ? clamp(px, first + edge, W - edge) : turn > 0 ? W - edge : first + edge, left = mid - wide / 2;
        let top = (seen ? clamp(py, roof, H * 0.55) : H * 0.34) - high;
        for (let n = 0; n < 4; n++) for (const [l, t, w] of set) if (v.at !== i && left < l + w + 6 && left + wide + 6 > l && Math.abs(top - t) < high + 6) top = t + high + 8;
        if (v.at !== i) set.push([left, top, wide]);
        flag.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
        flag.dataset.side = seen ? '' : turn > 0 ? 'right' : 'left'; flag.style.opacity = v.at === i ? '0' : String(clamp(v.age - 2.2));
        flag.style.pointerEvents = v.at === i ? 'none' : ''; flag.lastElementChild!.textContent = `${Math.round(v.gap(i))} m`;
      }
      sound.current?.set(v.air.speed, me.ahead, v.splash);
      setNow((n) => (n.goal === v.goal && n.at === v.at && n.own === (v.goal === null) && n.loose === (v.hands.sheet !== undefined) ? n : { goal: v.goal, at: v.at, own: v.goal === null, loose: v.hands.sheet !== undefined }));
      draw.current?.(v);
    };

    void setOut(sea, () => !gone).then((v) => { if (!v) return; voyage = v; setTrip(v); sea.onFrame = frame; }, () => leave.current());

    const typing = (e: Event) => (e.target as Element).matches?.('input, textarea, [role=slider], select');
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); if ((e.target as Element).matches('textarea')) root.current?.focus(); else leave.current(); return; } // out of the code first
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (keys[key]) { e.preventDefault(); held.current.add(key); }
      if (e.repeat) return;
      if (key === 'c') turnSeat(); if (key === 'x') setOpen((o) => !o); if (key === 'm') setLoud((l) => !l);
    }, { signal: off.signal });
    addEventListener('keyup', (e) => held.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key), { signal: off.signal });
    addEventListener('blur', () => held.current.clear(), { signal: off.signal });
    const turnSeat = () => { if (voyage) { voyage.seat = seats[(seats.indexOf(voyage.seat) + 1) % seats.length]; setSeat(voyage.seat); } };
    seatTurner.current = turnSeat;
    return () => {
      gone = true; off.abort(); sound.current?.stop(); sound.current = null; delete html.dataset.stage; rest.forEach((el) => { el.inert = false; });
      if (voyage) sea.ashore(); back?.focus({ preventScroll: true });
    };
  }, [sea]);
  const seatTurner = useRef(() => {});

  useEffect(() => { if (trip) trip.aside = open && innerWidth > 768 ? 1 : 0; }, [trip, open]);
  useEffect(() => { if (loud) sound.current ??= new Sound(); else { sound.current?.stop(); sound.current = null; } }, [loud]);

  // Hold and drag anywhere on the water: the further from where you started, the more rudder.
  const down = (e: Press) => { if (e.button || e.target !== root.current) return; drag.current = { x: e.clientX, id: e.pointerId }; root.current.setPointerCapture(e.pointerId); };
  const move = (e: Press) => {
    if (drag.current) { if (e.pointerId === drag.current.id) trip?.steer(clamp((e.clientX - drag.current.x) / Math.min(150, innerWidth * 0.3), -1, 1)); return; }
    if (e.pointerType === 'mouse') sea.point((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0);
  };
  const up = () => { if (!drag.current) return; drag.current = null; if (trip) trip.hands.rudder = 0; };

  const arrived = now.at !== null ? stops[now.at] : null;
  return createPortal(
    <div ref={root} className="stage" role="dialog" aria-modal="true" aria-label="Sail to the projects" tabIndex={-1} data-open={open || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {stops.map((w, i) => (
        <button key={w.id} ref={(el) => { flags.current[i] = el; }} type="button" className="flag" data-project={w.id} data-goal={now.goal === i || undefined} style={{ opacity: 0 }} onClick={() => trip?.sailTo(i)}>
          <span className="visually-hidden">Sail to </span><span className="what">{w.title}</span> <span />
        </button>
      ))}

      <div className="stage-top">
        <button type="button" className="pill" onClick={onLeave}><kbd>Esc</kbd> Leave</button>
        <div>
          <button type="button" className="pill" onClick={() => seatTurner.current()} title="Change the view (C)"><span className="visually-hidden">Change the view. Now: </span>{seatName[seat]}</button>
          <button type="button" className="pill" aria-pressed={loud} onClick={() => setLoud(!loud)} title="Sound (M)">Sound</button>
          <button type="button" className="pill" aria-pressed={open} onClick={() => setOpen(!open)} title="Look inside (X)">Look inside</button>
        </div>
      </div>

      <div className="log">
        <p><b ref={speed}>0.0</b> <span>knots</span></p>
        <p ref={way as never} className="way" />
        <p className="who">
          {now.at !== null ? 'Turn to sail on' : now.own ? 'You have the helm' : now.goal !== null ? `The crew sails to ${stops[now.goal].title}` : ''}
          {now.loose && <button type="button" onClick={() => { if (trip) trip.hands.sheet = undefined; }}>Let the crew trim the sail</button>}
        </p>
      </div>

      <svg className="dial" viewBox="-86 -86 172 172" role="img" aria-label="Wind, heading and how fast the boat could go in each direction">
        <circle r="84" className="face" /><circle r="72" className="ring" /><circle r="31" className="ring" /><circle r="62" className="ring" />
        <g ref={rose}><path ref={curve} className="curve" /><path className="gust" d="M0-68l7-15H-7Z" /></g>
        <g ref={north} style={{ display: 'none' }}><text y="-73" textAnchor="middle">N</text></g>
        {stops.map((w, i) => <circle key={w.id} ref={(el) => { pins.current[i] = el; }} data-project={w.id} className="pin" cy="-78" r="4.5" />)}
        <path className="hull" d="M0-17C6-8 6 8 3 15H-3C-6 8-6-8 0-17Z" /><circle ref={dot} className="dot" r="4.5" />
      </svg>

      <p className="hint" data-off={now.own || open || undefined}><span className="keys"><kbd>←</kbd> <kbd>→</kbd> steer, <kbd>↑</kbd> <kbd>↓</kbd> pull or ease the sail. Or hold and drag.</span><span className="touch">Hold and drag to steer</span></p>

      {open && trip && <Engine sea={sea} trip={trip} draw={draw} />}

      <div className="pier" aria-live="polite">
        {arrived && (
          <div key={arrived.id} data-project={arrived.id}>
            <h2>{arrived.title}</h2>
            <p>{arrived.summary}</p>
            {now.at !== ISLAND && <a className="btn primary" href={`/work/${arrived.id}`}><span>Read the case study</span> <Arrow /></a>}
          </div>
        )}
      </div>
    </div>, document.body);
}

/** Middle of the sail, where the wind has its hold on the boat. */
export const hold = (v: Voyage): V3 => place(v.mine.m, [0.08, 0.72, 0]);
/** A push in the boat's own axes as an arrow in the scene. */
export const arrow = (v: Voyage, ahead: number, side: number, k: number): V3 => { const f = bow(v.me.yaw), s = starboard(v.me.yaw); return add(scale([f[0], 0, f[1]], ahead * k), scale([s[0], 0, s[1]], side * k)); };
