import { renderToString } from 'react-dom/server';
import App from './App.tsx';
import { route } from './lib/route.ts';
import { site } from './lib/site.ts';
import { loadBody, work } from './lib/work.ts';

export const paths = ['/', '/now', ...work.map((w) => `/work/${w.id}`)];
export const meta = { name: site.fullName, description: site.description };

export async function render(path: string) {
  const { title, description, study } = route(path);
  await loadBody(study?.id);
  return { html: renderToString(<App pathname={path} />), title, description };
}
