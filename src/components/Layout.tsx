import { useEffect, useState, type ReactNode } from 'react';
import { clockText, hourNow } from '../lib/clock.ts';
import { site } from '../lib/site.ts';

const nav = [
  { href: '/#work', label: 'Work' },
  { href: '/now', label: 'Now' },
  { href: '/#contact', label: 'Contact' },
];

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

// index.html sets the theme before first paint: the saved choice, or the system setting.
function useLight() {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.dataset.theme === 'light'), []);
  function toggle() {
    const value = light ? 'dark' : 'light';
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem('theme', value); } catch { /* private mode */ }
    setLight(!light);
  }
  return [light, toggle] as const;
}

// Local time where John works. Rendered empty on the server so hydration matches.
export function Clock() {
  const [time, setTime] = useState('');
  useEffect(() => {
    const tick = () => setTime(clockText(hourNow()));
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);
  return <span className="clock">{time || '--:--'} {site.timezone.split(' ')[0]}</span>;
}

// The menu steps aside on the way down and comes back on the way up.
function useTucked() {
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let was = scrollY;
    const scroll = () => { const y = scrollY; if (Math.abs(y - was) > 6) { setTucked(y > was && y > 160); was = y; } };
    addEventListener('scroll', scroll, { passive: true });
    return () => removeEventListener('scroll', scroll);
  }, []);
  return tucked;
}

export default function Layout({ path, children }: { path: string; children: ReactNode }) {
  const [light, toggleTheme] = useLight(), tucked = useTucked();
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <a className="brand" href="/" aria-label={`JFL, ${site.name}, home`}>JFL</a>
        <div className="menu" data-tucked={tucked || undefined}>
          <nav aria-label="Main">
            <ul>
              {nav.map((n) => <li key={n.href}><a href={n.href} aria-current={path === n.href ? 'page' : undefined}>{n.label}</a></li>)}
            </ul>
          </nav>
          <button type="button" className="theme" role="switch" aria-checked={light} aria-label="Light theme" title="Light theme" onClick={toggleTheme}>
            <Icon d={light
              ? 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'
              : 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z'} />
          </button>
        </div>
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-footer">
        <p>{site.fullName}</p>
        <Clock />
        <ul>
          <li><a href={site.github}>GitHub</a></li>
          {!site.linkedin.startsWith('[TODO') && <li><a href={site.linkedin}>LinkedIn</a></li>}
          <li><a href="/now">Now</a></li>
          <li><a href="#main">Back to top</a></li>
        </ul>
      </footer>
    </>
  );
}
