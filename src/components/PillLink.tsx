// The site's outbound link buttons: Live demo, View on GitHub, a release download, or a "coming soon" placeholder.

export type PillKind = 'live' | 'code' | 'release' | 'soon';

// Works out the kind from where a link goes. No href means it is not out yet.
export function pillKind(href?: string): PillKind {
  if (!href) return 'soon';
  if (/github\.com\/[^/]+\/[^/]+\/releases/.test(href)) return 'release';
  if (/github\.com\//.test(href)) return 'code';
  return 'live';
}

// Live first, then downloads, then code, then anything not out yet.
const rank: Record<PillKind, number> = { live: 0, release: 1, code: 2, soon: 3 };
export const byKind = <T extends { href?: string }>(links: T[]) => [...links].sort((a, b) => rank[pillKind(a.href)] - rank[pillKind(b.href)]);

// Short labels for compact rows (home page). Case studies pass their own words instead.
export const shortLabel: Record<PillKind, string> = { live: 'Live demo', code: 'View on GitHub', release: 'Get the APK', soon: 'Demo coming soon' };

// A project with both a real site and a demo keeps its own words everywhere, so the two buttons can be told apart.
const own = ['Live site', 'Try the demo'];
export const homeLabel = (label: string) => (own.includes(label) ? label : undefined);

export function UpRight() {
  return <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>;
}
function GitHubMark() {
  return <svg viewBox="0 0 16 16" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" /></svg>;
}
function Package() {
  return <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 20h14" /></svg>;
}

export default function PillLink({ href, label, name, kind = pillKind(href) }: { href?: string; label?: string; name: string; kind?: PillKind }) {
  const text = label ?? shortLabel[kind];
  if (kind === 'soon' || !href) return <span className="btn is-soon">{text}</span>;
  return (
    <a className={`btn is-${kind}`} href={href} target="_blank" rel="noreferrer">
      {kind === 'code' ? <GitHubMark /> : kind === 'release' ? <Package /> : <i className="on" aria-hidden="true" />}
      <span>{text}</span>
      {kind === 'live' && <UpRight />}
      <span className="visually-hidden"> ({name}, opens in a new tab)</span>
    </a>
  );
}
