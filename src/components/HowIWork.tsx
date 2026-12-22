// "How I work", keyed like the plates: the four facts point back at the words they come from.
import { useState } from 'react';
import { howFacts, howIWork } from '../lib/content.ts';
import { keyed } from '../lib/figures.ts';

const { parts, found } = keyed(howIWork, howFacts.map((f) => ({ words: f.words, box: [0, 0, 0, 0] })));
const facts = found.map((k) => howFacts.find((f) => f.words === k.words)!).concat(howFacts.filter((f) => !found.some((k) => k.words === f.words)));

export default function HowIWork() {
  const [on, setOn] = useState<number | null>(null);
  const hover = (i: number) => ({ onPointerEnter: () => setOn(i), onPointerLeave: () => setOn(null) });
  return (
    <div className="how-grid">
      <p className="statement">
        {parts.map((p, i) => p.key === undefined ? p.text : <span key={i} className="said" data-on={on === p.key || undefined} {...hover(p.key)}>{p.text}<i aria-hidden="true">{p.key + 1}</i></span>)}
      </p>
      <ul className="facts">
        {facts.map((f, i) => (
          <li key={f.text} data-on={on === i || undefined} {...hover(i)}><i aria-hidden="true">{i + 1}</i><strong>{f.big}</strong><span>{f.text}</span></li>
        ))}
      </ul>
    </div>
  );
}
