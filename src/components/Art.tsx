// One diagram per project, drawn only from facts in the case study. Not screenshots.
// A project without a diagram here just gets none.
import type { ReactNode } from 'react';

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const check = 'M5 12.5l4.5 4.5L19 7.5';
const alert = 'M12 8v5M12 16.5v.01M10.3 4.3 2.9 17.4A2 2 0 0 0 4.6 20.4h14.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z';
const clock = 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z';
const lock = 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z';
const key = 'M8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 12h9M17 12v4M21 12v3';
const bell = 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2ZM10 21h4';

function Duty() {
  const slots = [
    ['Slot 1', 'Report filed', 'ok', check],
    ['Slot 2', 'Report filed', 'ok', check],
    ['Slot 3', 'Overdue, flagged', 'warn', alert],
    ['Slot 4', 'Reminder due', 'wait', clock],
  ] as const;
  return (
    <>
      <p className="art-title">One shift, in fixed 2-hour report slots</p>
      <ul className="slots">
        {slots.map(([name, state, tone, icon]) => (
          <li key={name} data-tone={tone}><Icon d={icon} /><span>{name}</span><strong>{state}</strong></li>
        ))}
      </ul>
      <div className="duty-extra">
        <svg className="map" viewBox="0 0 200 96" role="img" aria-label="Sketch of a campus map with approximate staff positions">
          <path className="road" d="M0 62C40 50 70 78 112 60S170 30 200 40M58 0c4 30 24 40 20 96M140 0c-6 34 10 60 4 96" />
          {[[38, 30], [104, 46], [170, 68]].map(([x, y], i) => (
            <g key={x} style={{ '--i': i } as React.CSSProperties}>
              <circle className="ping" cx={x} cy={y} r="13" />
              <circle className="dot" cx={x} cy={y} r="4.5" />
            </g>
          ))}
        </svg>
        <p className="toast"><Icon d={bell} /><span><strong>Emergency report</strong>Push alert, ignores quiet hours</span></p>
      </div>
    </>
  );
}

function Envelope() {
  const chain = [
    [key, 'Master password', 'never sent by sync'],
    [clock, 'Argon2id', 'derives a wrapping key'],
    [lock, 'Random vault key', 'protected with AES-GCM'],
    [lock, 'Encrypted records', 'synced only as an encrypted envelope'],
  ] as const;
  return (
    <>
      <p className="art-title">How a password unlocks the vault</p>
      <ol className="chain">
        {chain.map(([icon, a, b], i) => <li key={a} style={{ '--i': i } as React.CSSProperties}><Icon d={icon} /><strong>{a}</strong><span>{b}</span></li>)}
      </ol>
      <p className="cipher" aria-hidden="true">9f3a c07e 51bd 88e2 4a1c f6d9 02b7 e35a 7c90 1dfe a248 6b3f d5c1 08ea 93b4 2e7d</p>
    </>
  );
}

function Lots() {
  const lots: ReactNode[] = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 6; c++) {
      const x = 205 + (c - r) * 34, y = 30 + (c + r) * 19;
      const picked = r === 2 && c === 3;
      const dim = (r * 5 + c * 3) % 4 === 0;
      lots.push(
        <g key={`${r}-${c}`} className={picked ? 'lot picked' : dim ? 'lot dim' : 'lot'}>
          <path className="side" d={`M${x - 30} ${y + 17}l30 17 30-17v7l-30 17-30-17z`} />
          <path className="top" d={`M${x} ${y}l30 17-30 17-30-17z`} />
          {picked && (
            <g className="house">
              <path d={`M${x - 14} ${y - 4}v16l14 8v-16z`} />
              <path d={`M${x} ${y + 4}v16l14-8v-16z`} />
              <path className="roof" d={`M${x - 14} ${y - 4}l14-14 14 14-14 8z`} />
            </g>
          )}
        </g>,
      );
    }
  return (
    <>
      <p className="art-title">Pick a lot and the camera flies to it</p>
      <svg className="lots" viewBox="34 10 376 236" role="img" aria-label="Isometric drawing of subdivision lots with one lot selected and a house placed on it">{lots}</svg>
      <p className="chips"><span>Filter by status</span><span>price</span><span>area</span><code>?lot= keeps it shareable</code></p>
    </>
  );
}

const art: Record<string, () => ReactNode> = { 'drrmo-eams': Duty, 'personal-password': Envelope, 'lot-selector': Lots };

export default function Art({ id }: { id: string }) {
  const Diagram = art[id];
  return Diagram ? <div className="art"><Diagram /></div> : null;
}
