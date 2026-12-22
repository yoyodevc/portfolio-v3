import GithubSlugger from 'github-slugger';
import { Fragment, useMemo, type ComponentProps } from 'react';
import Arrow from '../components/Arrow.tsx';
import Art from '../components/Art.tsx';
import Light from '../components/Light.tsx';
import PillLink, { byKind, pillKind } from '../components/PillLink.tsx';
import Screenshot from '../components/Screenshot.tsx';
import Txt from '../components/Txt.tsx';
import type { SceneName } from '../lib/scenes.ts';
import { useActive } from '../lib/useActive.ts';
import { bodies, work, type Work } from '../lib/work.ts';

// The glass at the top of each case study.
const glass: Record<string, SceneName> = { 'drrmo-eams': 'orbs', 'personal-password': 'ring', 'lot-selector': 'blocks' };

function Contents({ headings }: { headings: string[] }) {
  const items = useMemo(() => {
    const slugger = new GithubSlugger();
    return headings.map((text) => ({ text, id: slugger.slug(text) }));
  }, [headings]);
  const active = useActive(items.map((h) => h.id));
  return (
    <nav className="toc" aria-labelledby="toc-title">
      <h2 id="toc-title">Contents</h2>
      <ol>
        {items.map((h) => <li key={h.id}><a href={`#${h.id}`} aria-current={active === h.id ? 'location' : undefined}>{h.text}</a></li>)}
      </ol>
    </nav>
  );
}

// The CSS lays tables out as grids, which would drop their meaning for screen readers, so the
// roles are written out.
const components = {
  table: (p: ComponentProps<'table'>) => <table role="table" {...p} />,
  tr: (p: ComponentProps<'tr'>) => <tr role="row" {...p} />,
  th: (p: ComponentProps<'th'>) => <th role="columnheader" {...p} />,
  td: (p: ComponentProps<'td'>) => <td role="cell" {...p} />,
};

export default function CaseStudy({ study }: { study: Work }) {
  const next = work[(work.indexOf(study) + 1) % work.length];
  const Body = bodies[study.id];
  return (
    <article className="case" data-project={study.id}>
      <header className="case-cover">
        <Light scene={glass[study.id] ?? 'orbs'} className="band" />
        <div className="wrap">
          <div className="case-title">
            <a className="back" href="/#work"><Arrow size={16} /> <span>Back to selected work</span></a>
            <h1>{study.title}</h1>
            <p className="case-sum">{study.summary}</p>
            {!!study.links?.length && (
              <p className="btns">
                {byKind(study.links).map((l) => <PillLink key={l.label} href={l.href} name={study.title} label={pillKind(l.href) === 'code' ? undefined : l.label.replace(/^Demo: /, 'Demo ')} />)}
              </p>
            )}
          </div>
          <Art id={study.id} />
          <dl className="facts-row case-meta">
            <div>
              <dt>Role</dt>
              <dd>{study.role}{study.roleNote && <small> <Txt text={study.roleNote} /></small>}</dd>
            </div>
            <div><dt>Timeline</dt><dd><Txt text={study.timeline} /></dd></div>
            <div><dt>Stack</dt><dd>{study.stack.map((t, i) => <Fragment key={t}>{i > 0 && ', '}<span>{t}</span></Fragment>)}</dd></div>
          </dl>
        </div>
      </header>

      <div className="case-body wrap">
        {study.headings.length > 1 && <Contents headings={study.headings} />}
        <div className="prose">
          {!study.showsLead && <Screenshot {...study.screenshot} figure={study.hasFig1 ? undefined : 'Fig. 1'} />}
          <Body components={components} />
        </div>
      </div>

      <a className="next" data-project={next.id} href={`/work/${next.id}`}>
        <span className="wrap">
          <small>Next case study</small>
          <strong>{next.title} <Arrow size={56} /></strong>
          <span>{next.summary}</span>
        </span>
      </a>
    </article>
  );
}
