import GithubSlugger from 'github-slugger';
import { Fragment, useMemo, type ComponentProps } from 'react';
import Arrow from '../components/Arrow.tsx';
import Art from '../components/Art.tsx';
import Cloth from '../components/Cloth.tsx';
import PillLink, { byKind, pillKind } from '../components/PillLink.tsx';
import Screenshot from '../components/Screenshot.tsx';
import SeaView from '../components/SeaView.tsx';
import Txt from '../components/Txt.tsx';
import type { ShotName } from '../lib/sea/shots.ts';
import { useActive } from '../lib/useActive.ts';
import { bodies, work, type Work } from '../lib/work.ts';

// Each case study opens on its own boat. A new project borrows the one from the Now page.
const boats: ShotName[] = ['drrmo-eams', 'personal-password', 'lot-selector'];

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
      <SeaView shot={boats.find((b) => b === study.id) ?? 'now'} over=".cover" />
      <header className="cover">
        <a className="back" href="/#work"><Arrow size={18} /> <span>Back to selected work</span></a>
        <h1 style={{ viewTransitionName: study.id }}>{study.title}</h1>
        <div className="say">
          <p className="hero-line">{study.summary}</p>
          {!!study.links?.length && (
            <p className="btns">
              {byKind(study.links).map((l) => <PillLink key={l.label} href={l.href} name={study.title} label={pillKind(l.href) === 'code' ? undefined : l.label.replace(/^Demo: /, 'Demo ')} />)}
            </p>
          )}
        </div>
      </header>

      <div className="page">
        <div className="ribbon" aria-hidden="true" />
        <div className="case-top wrap">
          <dl>
            <div>
              <dt>Role</dt>
              <dd>{study.role}{study.roleNote && <small> <Txt text={study.roleNote} /></small>}</dd>
            </div>
            <div><dt>Timeline</dt><dd><Txt text={study.timeline} /></dd></div>
            <div><dt>Stack</dt><dd>{study.stack.map((t, i) => <Fragment key={t}>{i > 0 && ', '}<span>{t}</span></Fragment>)}</dd></div>
          </dl>
          <Art id={study.id} />
        </div>

        <div className="case-body wrap">
          {study.headings.length > 1 && <Contents headings={study.headings} />}
          <div className="prose">
            {!study.showsLead && <Screenshot {...study.screenshot} figure={study.hasFig1 ? undefined : 'Fig. 1'} />}
            <Body components={components} />
          </div>
        </div>

        <a className="next" data-project={next.id} href={`/work/${next.id}`}>
          <span className="next-text">
            <small>Next case study</small>
            <strong><span style={{ viewTransitionName: next.id }}>{next.title}</span> <Arrow size={56} /></strong>
            <span>{next.summary}</span>
          </span>
          <Cloth project={next.id} />
        </a>
      </div>
    </article>
  );
}
