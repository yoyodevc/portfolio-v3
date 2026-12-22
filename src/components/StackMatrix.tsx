// The tech stack, set large. A tool carries a bar of colour for each selected project it shipped
// in; picking a project leaves only its tools lit.
import { useState } from 'react';
import { logo, stackGroups } from '../lib/stack.ts';
import { work } from '../lib/work.ts';

const projects = work.map((w) => ({ id: w.id, title: w.title, stack: w.stack }));

// A tool counts as used in a project when the project's stack names it, with or without a
// version number ("React 19" is React, "React Native" is not).
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const usedIn = (name: string) => {
  const re = new RegExp(`^${esc(name)}( \\d[\\w.]*)?$`, 'i');
  return projects.filter((p) => p.stack.some((s) => re.test(s)));
};
const groups = stackGroups.map((g) => ({ ...g, tools: g.tools.map((name) => ({ name, refs: usedIn(name) })) }));

export default function StackMatrix() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="mx" data-picked={picked ?? undefined}>
      <div className="mx-key">
        <span>Shipped in</span>
        <div role="group" aria-label="Highlight the tools behind a project">
          {projects.map((p) => (
            <button key={p.id} type="button" data-project={p.id} aria-pressed={picked === p.id} onClick={() => setPicked(picked === p.id ? null : p.id)}>
              <i aria-hidden="true" />{p.title}
            </button>
          ))}
        </div>
      </div>
      <div className="mx-groups">
        {groups.map((g) => (
          <section key={g.label} className="mx-group">
            <h3>{g.label}</h3>
            <ul>
              {g.tools.map((tool) => (
                <li key={tool.name} data-hit={picked ? tool.refs.some((r) => r.id === picked) : undefined}>
                  {logo(tool.name) && <svg viewBox="0 0 24 24" aria-hidden="true"><use href={`/icons.svg#${logo(tool.name)}`} /></svg>}
                  <span>{tool.name}</span>
                  {tool.refs.length > 0 && (
                    <>
                      <span className="mx-cells" aria-hidden="true">
                        {tool.refs.map((p) => <i key={p.id} data-project={p.id} />)}
                      </span>
                      <span className="visually-hidden">(used in {tool.refs.map((r) => r.title).join(', ')})</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
