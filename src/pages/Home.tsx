import { Fragment, type ReactNode } from 'react';
import Arrow from '../components/Arrow.tsx';
import Crowd from '../components/Crowd.tsx';
import HowIWork from '../components/HowIWork.tsx';
import { Clock } from '../components/Layout.tsx';
import Light from '../components/Light.tsx';
import Panel from '../components/Panel.tsx';
import PillLink, { byKind } from '../components/PillLink.tsx';
import Screenshot from '../components/Screenshot.tsx';
import StackMatrix from '../components/StackMatrix.tsx';
import Txt from '../components/Txt.tsx';
import { award, education, experience, now, office, smaller, type Small } from '../lib/content.ts';
import { figures, srcSet, webp, type Box } from '../lib/figures.ts';
import type { SceneName } from '../lib/scenes.ts';
import { isTodo, site } from '../lib/site.ts';
import { stackGroups } from '../lib/stack.ts';
import { work, type Work } from '../lib/work.ts';

const toolCount = stackGroups.reduce((n, g) => n + g.tools.length, 0);

const [first, rest] = site.fullName.split(' N. ');
// "developer", read from the page title so there is one place to edit it.
const role = site.title.split(', ').slice(1).join(', ');
// "Now: <text>. Updated <date>." split into parts; the words stay exactly as written in content.ts.
const nowMatch = now.match(/^(Now):\s*(.+?)\s*(Updated [^.]+\.)?$/);
const nowParts = nowMatch && { label: nowMatch[1], text: nowMatch[2], updated: nowMatch[3] };
const pad = (n: number) => String(n).padStart(2, '0');

const sections = [
  { id: 'work', title: 'Selected work' },
  { id: 'smaller', title: 'Smaller things' },
  { id: 'how', title: 'How I work' },
  { id: 'stack', title: 'Tech stack' },
  { id: 'experience', title: 'Experience' },
  { id: 'education', title: 'Education' },
  { id: 'contact', title: 'Contact' },
];
const titleOf = (id: string) => sections.find((s) => s.id === id)!.title;

function Section({ id, aside, children, className = '' }: { id: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`section ${className}`} aria-labelledby={`${id}-title`}>
      <header className="sec-head">
        <h2 id={`${id}-title`}>{titleOf(id)}</h2>
        {aside && <span>{aside}</span>}
      </header>
      {children}
    </section>
  );
}

// The four phone screens inside the one Personal Password picture.
const screens: Box[] = [[41, 41, 399, 532], [469, 41, 399, 532], [897, 41, 399, 532], [1325, 41, 399, 532]];

// Each selected project shows its own screenshot, whole. A project without a panel here falls
// back to the plain figure.
function JobPicture({ w }: { w: Work }) {
  const { src, caption } = w.screenshot, scene = ({ 'drrmo-eams': 'eams', 'personal-password': 'password', 'lot-selector': 'lots' } as Record<string, SceneName>)[w.id], fig = src ? figures[src] : undefined;
  if (!src || !scene || !fig) return <Screenshot {...w.screenshot} />;
  const { width, height } = fig;
  return (
    <figure className="job-pic">
      <Panel scene={scene} slide={w.id === 'personal-password'} sizes={w.id === 'personal-password' ? '(min-width: 48rem) 88vw, 50rem' : '(min-width: 64rem) 60vw, 92vw'}
        shots={w.id === 'personal-password' ? screens.map((part, i) => ({ src, width, height, part, alt: i ? '' : caption })) : [{ src, width, height, alt: caption }]}>
        <a className="panel-link" href={`/work/${w.id}`} tabIndex={-1} aria-hidden="true" />
      </Panel>
      <figcaption><Txt text={caption} /></figcaption>
    </figure>
  );
}

function Job({ w }: { w: Work }) {
  return (
    <li className="job" data-project={w.id}>
      <div className="job-text">
        <h3><a href={`/work/${w.id}`}>{w.title}</a></h3>
        <p className="job-sum">{w.summary}</p>
        <dl className="facts-row">
          <div><dt>Role</dt><dd>{w.role}</dd></div>
          <div><dt>Year</dt><dd><Txt text={w.year} /></dd></div>
          <div className="wide"><dt>Stack</dt><dd>{w.stack.map((t, i) => <Fragment key={t}>{i > 0 && ', '}<span>{t}</span></Fragment>)}</dd></div>
        </dl>
        <p className="btns">
          <a className="btn primary" href={`/work/${w.id}`}><span>Read the case study</span> <Arrow /><span className="visually-hidden">: {w.title}</span></a>
          {byKind(w.links ?? []).map((l) => <PillLink key={l.label} href={l.href} name={w.title} />)}
        </p>
      </div>
      <JobPicture w={w} />
    </li>
  );
}

// Text with *stars* around the parts to set bright.
const Bright = ({ text }: { text: string }) => text.split('*').map((t, i) => (i % 2 ? <strong key={i}>{t}</strong> : t));

function Thing({ s }: { s: Small }) {
  return (
    <li>
      {s.shot && (
        <a className="sm-shot" href={s.live ?? s.repo} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden="true">
          <img src={webp(s.shot, 960)} srcSet={srcSet(s.shot, 1280)} sizes="(min-width: 64rem) 30vw, 80vw" alt="" loading="lazy" decoding="async" width={1280} height={800} />
        </a>
      )}
      <h3>{s.name}</h3>
      <p>{s.text}{isTodo(s.repo) && <> <Txt text={s.repo} /></>}</p>
      <p className="sm-stack">{s.stack.join(', ')}</p>
      {!isTodo(s.repo) && (
        <p className="btns">
          {s.live && <PillLink href={s.live} name={s.name} kind="live" />}
          <PillLink href={s.repo} name={s.name} kind="code" />
        </p>
      )}
    </li>
  );
}

export default function Home() {
  return (
    <>
      <section className="hero" aria-labelledby="name">
        <div className="hero-top">
          {/* The surname is the glass below, so it is spoken but not set twice. */}
          <h1 id="name">{first} N.<span className="visually-hidden"> {rest}</span></h1>
          <p className="role">{role}</p>
          <p className="open"><i className="on" aria-hidden="true" />Looking for full-time remote developer roles</p>
        </div>
        <Light scene="name" />
        <div className="hero-foot">
          <div>
            <p className="hero-line">{site.description.split(/(?<=,) /).map((t, i) => <Fragment key={i}>{i > 0 && ' '}<span>{t}</span></Fragment>)}</p>
            <p className="btns">
              <a className="btn primary" href="#work"><span>See the work</span> <Arrow /></a>
              {isTodo(site.email)
                ? <span className="btn">Email me <Txt text={site.email} /></span>
                : <a className="btn" href={`mailto:${site.email}`}><span>Email me</span></a>}
            </p>
          </div>
          <a className="now-card" href="/now">
            {nowParts
              ? <><b>{nowParts.label}</b> <span>{nowParts.text}</span> {nowParts.updated && <small>{nowParts.updated}</small>}</>
              : <span>{now}</span>}
            <Arrow size={18} />
          </a>
        </div>
      </section>

      <section className="facts" aria-label={`${work.find((w) => w.id === office.project)?.title}, ${award.title}`}>
        <Crowd>
          <div className="crowd-words" data-project={office.project}>
            <h2 data-words><a href={`/work/${office.project}`}>{work.find((w) => w.id === office.project)?.title}</a> <span>{office.heading}</span></h2>
            <p data-words><Bright text={office.text} /></p>
          </div>
        </Crowd>
        <p className="award"><strong>{award.title}</strong> <span>{award.text}</span></p>
      </section>

      <Section id="work" aside={<>{pad(work.length)} projects</>}>
        <ol className="jobs">
          {work.map((w) => <Job key={w.id} w={w} />)}
        </ol>
      </Section>

      <Section id="smaller" aside={<>{pad(smaller.length)} projects</>}>
        <ul className="sm">{smaller.filter((s) => s.shot).map((s) => <Thing key={s.name} s={s} />)}</ul>
        <ul className="sm-rows">{smaller.filter((s) => !s.shot).map((s) => <Thing key={s.name} s={s} />)}</ul>
      </Section>

      <Section id="how"><HowIWork /></Section>

      <Section id="stack" aside={<>{pad(toolCount)} tools</>}><StackMatrix /></Section>

      <div className="record">
        <Section id="experience">
          <ul>
            {experience.map((e) => (
              <li key={e.role}>
                <p className="when">{e.when}<span className="visually-hidden">, </span> <span>{e.place}</span></p>
                <div><h3>{e.role}</h3>{e.where && <p className="where">{e.where}</p>}</div>
                <p><Txt text={e.text} /></p>
              </li>
            ))}
          </ul>
        </Section>
        <Section id="education">
          <ul>
            {education.map((e) => (
              <li key={e.degree}>
                <p className="when">{e.when}</p>
                <div><h3>{e.degree}</h3><p className="where">{e.where}</p></div>
                <p>{e.text}</p>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section id="contact" className="contact">
        <p className="looking">Looking for full&#8209;time remote developer roles</p>
        {!isTodo(site.email) && <a className="mail" href={`mailto:${site.email}`}>{site.email}</a>}
        <dl className="facts-row">
          {isTodo(site.email) && <div><dt>Email</dt><dd><Txt text={site.email} /></dd></div>}
          <div><dt>GitHub</dt><dd><a href={site.github}>github.com/yoyodevc</a></dd></div>
          <div><dt>CV</dt><dd>{isTodo(site.cv) ? <Txt text={site.cv} /> : <a href={site.cv}>CV (PDF)</a>}</dd></div>
          <div className="wide"><dt>LinkedIn</dt><dd>{isTodo(site.linkedin) ? <Txt text={site.linkedin} /> : <a href={site.linkedin}>{site.linkedin.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>}</dd></div>
          <div><dt>Time zone</dt><dd>{site.timezone} <Clock /></dd></div>
          <div><dt>Hours</dt><dd><Txt text={site.hours} /></dd></div>
        </dl>
      </Section>
    </>
  );
}
