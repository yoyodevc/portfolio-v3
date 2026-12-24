import { Fragment, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import Arrow from '../components/Arrow.tsx';
import Cloth from '../components/Cloth.tsx';
import HowIWork from '../components/HowIWork.tsx';
import { Clock } from '../components/Layout.tsx';
import PillLink, { byKind, homeLabel, UpRight } from '../components/PillLink.tsx';
import Screenshot from '../components/Screenshot.tsx';
import SeaView, { type SeaHandle } from '../components/SeaView.tsx';
import SkyCard from '../components/SkyCard.tsx';
import Splash from '../components/Splash.tsx';
import StackMatrix from '../components/StackMatrix.tsx';
import Txt from '../components/Txt.tsx';
import { award, education, experience, now, office, smaller, type Small } from '../lib/content.ts';
import { figures, srcSet, webp } from '../lib/figures.ts';
import { isTodo, site } from '../lib/site.ts';
import { stackGroups } from '../lib/stack.ts';
import { work, type Work } from '../lib/work.ts';

const toolCount = stackGroups.reduce((n, g) => n + g.tools.length, 0);

// "John Fredrick N. Lim" on three lines, one span each.
const lines = site.fullName.replace(/ (?=N\.)/, '\n').replace(' ', '\n').split('\n');
// "developer", read from the page title so there is one place to edit it.
const role = site.title.split(', ').slice(1).join(', ');
// "Now: <text>. Updated <date>." split into parts; the words stay exactly as written in content.ts.
const nowMatch = now.match(/^(Now):\s*(.+?)\s*(Updated [^.]+\.)?$/);
const nowParts = nowMatch && { label: nowMatch[1], text: nowMatch[2], updated: nowMatch[3] };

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

// Each selected project shows its own screenshot, whole, on a piece of its own sail.
function JobPicture({ w }: { w: Work }) {
  const { src, caption } = w.screenshot, fig = src ? figures[src] : undefined;
  if (!src || !fig) return <Screenshot {...w.screenshot} />;
  const { width, height } = fig, wide = width / height > 2;
  return (
    <figure className="job-pic">
      <Cloth project={w.id} className={wide ? 'is-wide' : ''}>
        <a className="shot" href={`/work/${w.id}`} tabIndex={-1} aria-hidden="true">
          <img src={webp(src, 960)} srcSet={srcSet(src, width)} sizes={wide ? '(min-width: 56rem) 62vw, 50rem' : '(min-width: 56rem) 62vw, 92vw'} alt="" loading="lazy" decoding="async" width={width} height={height} />
        </a>
      </Cloth>
      <figcaption><Txt text={caption} /></figcaption>
    </figure>
  );
}

function Job({ w }: { w: Work }) {
  return (
    <li className="job" data-project={w.id}>
      <JobPicture w={w} />
      <div className="job-text">
        <h3><a href={`/work/${w.id}`} style={{ viewTransitionName: w.id }}>{w.title}</a></h3>
        <p className="job-sum">{w.summary}</p>
        <dl>
          <div><dt>Role</dt><dd>{w.role}</dd></div>
          <div><dt>Year</dt><dd><Txt text={w.year} /></dd></div>
          <div><dt>Stack</dt><dd>{w.stack.map((t, i) => <Fragment key={t}>{i > 0 && ', '}<span>{t}</span></Fragment>)}</dd></div>
        </dl>
        <p className="btns">
          <a className="btn primary" href={`/work/${w.id}`}><span>Read the case study</span> <Arrow /><span className="visually-hidden">: {w.title}</span></a>
          {byKind(w.links ?? []).map((l) => <PillLink key={l.label} href={l.href} name={w.title} label={homeLabel(l.label)} />)}
        </p>
      </div>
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

const end = { shot: 'harbour', over: '#contact' } as const;
// Sailing is its own download, for those who want it.
const load = () => import('../components/Stage.tsx');
const Stage = lazy(load);
const Vinta = () => (
  <svg viewBox="0 0 26 24" width="26" height="24" aria-hidden="true"><path d="M5 3l4.3-.7V17H5z" fill="#e3122d" /><path d="M9.3 2.3l4.2-.6V17H9.3z" fill="#ffc20e" /><path d="M13.5 1.7l4-.6V17h-4z" fill="#009a5b" /><path d="M17.5 1.1L22 .5V17h-4.5z" fill="#0b4fc4" /><path d="M1 17.5c3 1.300 21 1.300 24 0-1 3.600-3.500 5.500-7 5.500H8c-3.500 0-6-1.900-7-5.500z" fill="currentColor" /></svg>
);

export default function Home() {
  const sea = useRef<SeaHandle>(null), [live, setLive] = useState(false), [stage, setStage] = useState<'sail' | 'engine' | null>(null);
  // "/#sail" and "/#engine" go straight there, so the trip can be shared as a link.
  useEffect(() => {
    if (!live) { setStage(null); return; }
    const ask = () => { const h = location.hash.slice(1); setStage(h === 'sail' || h === 'engine' ? h : null); };
    ask(); addEventListener('hashchange', ask); return () => removeEventListener('hashchange', ask);
  }, [live]);
  const leave = () => { history.replaceState(null, '', location.pathname + location.search); setStage(null); };
  return (
    <>
      <Splash />
      <SeaView shot="home" over=".voyage" end={end} heading="#name" handle={sea} onLive={setLive} />
      {stage && sea.current?.view() && <Suspense><Stage sea={sea.current.view()!} inside={stage === 'engine'} onLeave={leave} /></Suspense>}

      {/* Two screens over the same water: the name, then the fleet from above. */}
      <div className="voyage">
        <section className="hero" aria-labelledby="name">
          <h1 id="name">{lines.map((l, i) => <Fragment key={l}>{i > 0 && ' '}<span>{l}</span></Fragment>)}</h1>
          <div className="say">
            <p className="hero-line">{site.description}</p>
            <p className="role"><span>{role}.</span> Looking for full-time remote developer roles.</p>
            <p className="btns">
              <a className="btn sun" href="#work"><span>See the work</span> <Arrow /></a>
              {isTodo(site.email)
                ? <span className="btn">Email me <Txt text={site.email} /></span>
                : <a className="btn" href={`mailto:${site.email}`}><span>Email me</span></a>}
              <a className="btn helm" href="#sail" data-on={live || undefined} onPointerEnter={() => { void load(); void sea.current?.view()?.warm('sailing'); }}><Vinta /> <span>Sail<span className="more"> this boat</span></span></a>
            </p>
          </div>
          <SkyCard sea={sea} />
        </section>
        <section className="crowd" aria-labelledby="crowd-title">
          <div>
            <h2 id="crowd-title"><a href={`/work/${office.project}`}>{work.find((w) => w.id === office.project)?.title}</a> <span>{office.heading}</span></h2>
            <p><Bright text={office.text} /></p>
          </div>
        </section>
      </div>

      <div className="page">
        <div className="ribbon" aria-hidden="true" />
        <div className="notes">
          <p className="award"><strong>{award.title}<span className="visually-hidden">, </span><a href={award.proof} target="_blank" rel="noreferrer">{award.event}<UpRight /><span className="visually-hidden"> (post by The Venom Publication on Facebook, opens in a new tab)</span></a></strong> <span className="for">{award.text}</span></p>
          <a className="now-card" href="/now">
            {nowParts
              ? <><b>{nowParts.label}</b> <span>{nowParts.text}</span> {nowParts.updated && <small>{nowParts.updated}</small>}</>
              : <span>{now}</span>}
            <Arrow size={20} />
          </a>
        </div>

        <Section id="work" aside={<>{work.length} projects</>}>
          <ol className="jobs">{work.map((w) => <Job key={w.id} w={w} />)}</ol>
        </Section>

        <Section id="smaller" aside={<>{smaller.length} projects</>}>
          <ul className="sm">{smaller.filter((s) => s.shot).map((s) => <Thing key={s.name} s={s} />)}</ul>
          <ul className="sm-rows">{smaller.filter((s) => !s.shot).map((s) => <Thing key={s.name} s={s} />)}</ul>
        </Section>

        <Section id="how"><HowIWork /></Section>

        <Section id="stack" aside={<>{toolCount} tools</>}><StackMatrix /></Section>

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
        <div className="ribbon" aria-hidden="true" />
      </div>

      {/* The page slides away and the boats come home. */}
      <div className="harbour">
        <Section id="contact" className="contact">
          <p className="looking">Looking for full&#8209;time remote developer roles</p>
          {!isTodo(site.email) && <a className="mail" href={`mailto:${site.email}`}>{site.email}</a>}
          <dl>
            {isTodo(site.email) && <div><dt>Email</dt><dd><Txt text={site.email} /></dd></div>}
            <div><dt>GitHub</dt><dd><a href={site.github}>github.com/yoyodevc</a></dd></div>
            <div><dt>LinkedIn</dt><dd>{isTodo(site.linkedin) ? <Txt text={site.linkedin} /> : <a href={site.linkedin}>{site.linkedin.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>}</dd></div>
            <div><dt>CV</dt><dd>{isTodo(site.cv) ? <Txt text={site.cv} /> : <a href={site.cv}>CV (PDF)</a>}</dd></div>
            <div><dt>Time zone</dt><dd>{site.timezone} <Clock /></dd></div>
            <div><dt>Hours</dt><dd><Txt text={site.hours} /></dd></div>
          </dl>
        </Section>
      </div>
    </>
  );
}
