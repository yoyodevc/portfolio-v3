// Thumb tabs down the right edge of the home page, like the cut index of a manual.
import { useActive } from '../lib/useActive.ts';

export default function Tabs({ sections }: { sections: { id: string; title: string }[] }) {
  const active = useActive(sections.map((s) => s.id));
  return (
    <nav className="tabs" aria-label="Sections">
      <ul>
        {sections.map((s) => <li key={s.id}><a href={`#${s.id}`} aria-current={active === s.id ? 'location' : undefined}>{s.title}</a></li>)}
      </ul>
    </nav>
  );
}
