// The splash and the sea don't know each other. They meet here: the sea says how far it is,
// the splash says when it stops covering the page.
type Told = { progress: number; ready: boolean; failed: boolean };

const now: Told = { progress: 0, ready: false, failed: false };
const ears = new Set<(told: Told) => void>(), waiting: (() => void)[] = [];
let covered = typeof document !== 'undefined' && document.documentElement.dataset.splash !== undefined;

export const gate = {
  /** True while the splash covers the page. */
  get covered() { return covered; },
  tell(news: Partial<Told>) { Object.assign(now, news, { progress: Math.max(now.progress, news.progress ?? 0) }); ears.forEach((ear) => ear(now)); },
  listen(ear: (told: Told) => void) { ears.add(ear); ear(now); return () => { ears.delete(ear); }; },
  /** Runs once the splash gives way, or right away when there is none. */
  whenOpen(run: () => void) { if (covered) waiting.push(run); else run(); },
  open() { if (!covered) return; covered = false; waiting.splice(0).forEach((run) => run()); },
};
