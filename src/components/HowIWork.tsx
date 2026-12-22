// "How I work", with the backlog under it: one bar of light for each story.
import { useState } from 'react';
import { backlog, howIWork } from '../lib/content.ts';
import { keyed } from '../lib/figures.ts';

const words = `a ${backlog.stories}-story backlog before the first feature`;
const { parts } = keyed(howIWork, [{ words, box: [0, 0, 0, 0] }]);

export default function HowIWork() {
  const [on, setOn] = useState(false);
  const hover = { onPointerEnter: () => setOn(true), onPointerLeave: () => setOn(false) };
  return (
    <>
      <p className="statement">
        {parts.map((p, i) => p.key === undefined ? p.text : <span key={i} className="said" data-on={on || undefined} {...hover}>{p.text}</span>)}
      </p>
      <div className="backlog" data-on={on || undefined} {...hover}>
        <div className="bars" style={{ '--n': backlog.stories } as React.CSSProperties} aria-hidden="true" />
        <p><strong>{backlog.stories}</strong> <span>{backlog.text}</span></p>
      </div>
    </>
  );
}
