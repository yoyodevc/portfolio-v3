import type { CSSProperties, ReactNode } from 'react';
import Arrow from '../components/Arrow.tsx';
import HowIWork from '../components/HowIWork.tsx';
import { Clock } from '../components/Layout.tsx';
import Light from '../components/Light.tsx';
import PillLink, { byKind } from '../components/PillLink.tsx';
import Plate from '../components/Plate.tsx';
import Screenshot from '../components/Screenshot.tsx';
import StackMatrix from '../components/StackMatrix.tsx';
import Txt from '../components/Txt.tsx';
import { education, experience, now, smaller, teaching } from '../lib/content.ts';
import { srcSet, webp } from '../lib/figures.ts';
import { sceneOf, type SceneName } from '../lib/scenes.ts';
import { isTodo, site } from '../lib/site.ts';
import { stackGroups } from '../lib/stack.ts';
import { work, type Work } from '../lib/work.ts';

const toolCount = stackGroups.reduce((n, g) => n + g.tools.length, 0);

const [first, rest] = site.fullName.split(' N. ');
// "developer", read from the page title so there is one place to edit it.
const role = site.title.split(', ').slice(1).join(', ');
// The subject list is read out of the teaching paragraph, so there is one place to edit it.
const subjects = teaching.match(/^I taught (.+?) at /)?.[1].split(/, | and /) ?? [];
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
  { id: 'teaching', title: 'Past teaching' },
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

function Info({ w }: { w: Work }) {
  return (
    <div className="job-info">
      <h3><a href={`/work/${w.id}`}>{w.title}</a></h3>
      <p className="job-sum">{w.summary}</p>
      <p className="btns">
        <a className="btn primary" href={`/work/${w.id}`}><span>Read the case study</span> <Arrow /><span className="visually-hidden">: {w.title}</span></a>
        {byKind(w.links ?? []).map((l) => <PillLink key={l.label} href={l.href} name={w.title} />)}
      </p>
    </div>
  );
}
function Meta({ w }: { w: Work }) {
  return (
    <dl className="facts-row job-meta">
      <div><dt>Role</dt><dd>{w.role}</dd></div>
      <div><dt>Year</dt><dd><Txt text={w.year} /></dd></div>
      <div className="wide"><dt>Stack</dt><dd>{w.stack.join(', ')}</dd></div>
    </dl>
  );
}

// A screenshot standing in its own light. The light is traced around the screenshot's real
// outline, so both are placed from the same numbers in scenes.json.
function Stage({ scene, children }: { scene: SceneName; children: ReactNode }) {
  const vars: Record<string, string> = {};
  for (const view of ['wide', 'tall'] as const) {
    const { size: [W, H], frame = [0, 0, W, H], phone } = sceneOf(scene, view), [x, y, w, h] = frame, v = view[0], pc = (n: number) => `${(n * 100).toFixed(3)}%`;
    Object.assign(vars, { [`--s${v}x`]: pc(x / W), [`--s${v}y`]: pc(y / W), [`--s${v}w`]: pc(w / W), [`--s${v}b`]: pc((H - y - h) / w), [`--s${v}l`]: `${((x / W) * 100).toFixed(3)}vw` });
    if (phone) Object.assign(vars, { '--px': pc(phone[0] / W), '--py': pc(phone[1] / W), '--pw': pc(phone[2] / W) });
  }
  return <div className="stage" style={vars as CSSProperties}><Light scene={scene} lazy />{children}</div>;
}

// Each selected project gets the picture its screenshots ask for. A project without one here
// falls back to its first screenshot and caption.
function JobFigure({ w }: { w: Work }) {
  if (w.id === 'drrmo-eams') return (
    <Stage scene="eams">
      <Plate src="/images/drrmo-eams/accomplishments.jpg" href={`/work/${w.id}`} cropSm={[276, 236, 1145, 583]} sizes="(min-width: 48rem) 75vw, 115vw"
        caption="Accomplishments for the office: duty hours, events held, people on duty and reports filed for the month, with hours by week and by duty." />
      <img className="stage-phone" src={webp('/images/drrmo-eams/mobile-reports.png', 480)} srcSet={srcSet('/images/drrmo-eams/mobile-reports.png')} sizes="19vw" width={1044} height={1948} loading="lazy" decoding="async"
        alt="DRRMO EAMS on a phone, Reports screen with an emergency section and a site reports section" />
    </Stage>
  );
  if (w.id === 'personal-password' && w.screenshot.src) return (
    <Stage scene="password">
      <Plate className="cutout" src={w.screenshot.src} caption={w.screenshot.caption} href={`/work/${w.id}`} crop={[12, 8, 1740, 565]} cropSm={[12, 6, 560, 567]} sizes="(min-width: 48rem) 84vw, 280vw" />
    </Stage>
  );
  if (w.id === 'lot-selector' && w.screenshot.src) return (
    <Stage scene="lots">
      <Plate src={w.screenshot.src} caption={w.screenshot.caption} href={`/work/${w.id}`} crop={[0, 56, 1920, 880]} cropSm={[640, 240, 900, 700]}
        night={{ src: '/images/lot-selector/night-v2.jpg', label: 'Golden hour to Night' }} sizes="(min-width: 48rem) 86vw, 195vw" />
    </Stage>
  );
  return <Screenshot {...w.screenshot} />;
}

export default function Home() {
  return (
    <>
      <section className="hero" aria-labelledby="name">
        {/* The surname is the glass below, so it is spoken but not set twice. */}
        <h1 id="name">{first} N.<span className="visually-hidden"> {rest}</span></h1>
        <p className="role">{role}</p>
        <Light scene="name" />
        <div className="hero-copy">
          <p className="hero-line">I build the software a state university's offices need.</p>
          <div className="hero-act">
            <p className="open">Looking for full-time remote developer roles</p>
            <p className="btns">
              <a className="btn primary" href="#work"><span>See the work</span> <Arrow /></a>
              {isTodo(site.email)
                ? <span className="btn">Email me <Txt text={site.email} /></span>
                : <a className="btn" href={`mailto:${site.email}`}><span>Email me</span></a>}
            </p>
          </div>
          <a className="now-line" href="/now">
            {nowParts
              ? <><b>{nowParts.label}</b> <span>{nowParts.text}</span> {nowParts.updated && <small>{nowParts.updated}</small>}</>
              : <span>{now}</span>}
          </a>
        </div>
      </section>

      <div className="leaves">
        <Section id="work" aside={<>{pad(work.length)} projects</>}>
          <ol className="jobs">
            {work.map((w) => (
              <li key={w.id} className="job" data-project={w.id}>
                <Info w={w} />
                <JobFigure w={w} />
                <Meta w={w} />
              </li>
            ))}
          </ol>
        </Section>

        <Section id="smaller" aside={<>{pad(smaller.length)} projects</>}>
          <ul className="sm">
            {smaller.map((s) => (
              <li key={s.name} data-shot={!!s.shot || undefined}>
                {s.shot && (
                  <a className="sm-shot" href={s.live ?? s.repo} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden="true">
                    <img src={webp(s.shot, 960)} srcSet={srcSet(s.shot)} sizes="(min-width: 60rem) 42rem, 92vw" alt="" loading="lazy" decoding="async" width={1280} height={800} />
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
            ))}
          </ul>
        </Section>

        <Section id="how"><HowIWork /></Section>

        <Section id="stack" aside={<>{pad(toolCount)} tools</>}><StackMatrix /></Section>

        <div className="record">
          <Section id="experience">
            <ul>
              {experience.map((e) => (
                <li key={e.role}>
                  <p className="when">{e.when}, {e.place}</p>
                  <h3>{e.role}</h3>
                  {e.where && <p className="where">{e.where}</p>}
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
                  <h3>{e.degree}</h3>
                  <p className="where">{e.where}</p>
                  <p>{e.text}</p>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      <Section id="teaching" className="taught">
        <ul className="subjects" aria-label="Subjects">{subjects.map((s) => <li key={s}>{s}</li>)}</ul>
        <p>{teaching}</p>
      </Section>

      <Section id="contact" className="contact">
        <p className="looking">Looking for full&#8209;time remote developer roles</p>
        {!isTodo(site.email) && <a className="mail" href={`mailto:${site.email}`}>{site.email}</a>}
        <dl className="facts-row">
          <div><dt>Email</dt><dd>{isTodo(site.email) ? <Txt text={site.email} /> : <a href={`mailto:${site.email}`}>{site.email}</a>}</dd></div>
          <div><dt>GitHub</dt><dd><a href={site.github}>github.com/yoyodevc</a></dd></div>
          <div><dt>LinkedIn</dt><dd>{isTodo(site.linkedin) ? <Txt text={site.linkedin} /> : <a href={site.linkedin}>{site.linkedin.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>}</dd></div>
          <div><dt>Time zone</dt><dd>{site.timezone} <Clock /></dd></div>
          <div><dt>Hours</dt><dd><Txt text={site.hours} /></dd></div>
          <div><dt>CV</dt><dd>{isTodo(site.cv) ? <Txt text={site.cv} /> : <a href={site.cv}>CV (PDF)</a>}</dd></div>
        </dl>
      </Section>
    </>
  );
}
