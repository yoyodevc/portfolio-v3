// Writes one real HTML file per page, plus sitemap, robots.txt and the Open Graph image.
import { Resvg } from '@resvg/resvg-js';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import satori from 'satori';
import sharp from 'sharp';
import { meta, paths, render } from '../dist-ssr/entry-server.js';

// [TODO: set SITE_URL in Netlify once the real domain exists]
const site = process.env.SITE_URL || process.env.URL || 'https://example.com';
const template = await readFile('dist/index.html', 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// The text font, fetched early so the page does not settle twice.
const fonts = (await readdir('dist/assets')).filter((f) => /^archivo-latin-standard-normal-.*\.woff2$/.test(f));

for (const path of [...paths, '/404']) {
  const { html, title, description } = await render(path);
  const url = new URL(path, site).href;
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    path === '/404' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`,
    ...fonts.map((f) => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin>`),
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${new URL('/og.png', site)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n    ');
  const file = path === '/' ? 'dist/index.html' : path === '/404' ? 'dist/404.html' : `dist${path}.html`;
  await mkdir(dirname(file), { recursive: true });
  // The first picture of light, fetched early. Which file depends on the theme and the screen.
  const scene = html.match(/url\(\/light\/(\w+)-wide-dark/)?.[1];
  const light = `<script>document.head.insertAdjacentHTML('beforeend','<link rel="preload" as="image" fetchpriority="high" href="/light/${scene}-'+(matchMedia('(min-width: 48rem)').matches?'wide':'tall')+'-'+document.documentElement.dataset.theme+'.webp">')</script>`;
  await writeFile(file, template.replace('<!--light-->', () => (scene ? light : '')).replace('<!--head-->', () => head).replace('<!--app-->', () => html));
}

await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${new URL(p, site)}</loc></url>`).join('')}</urlset>\n`);
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', site)}\n`);

const h = (style, children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });
// The share image is the first screen of the site: the name, the glass and what he builds.
const glass = await sharp('public/light/name-wide-dark.webp').extract({ left: 400, top: 0, width: 1600, height: 680 }).resize(1200).png().toBuffer();
const font = (name) => readFile(`scripts/fonts/archivo-${name}.woff`);
const svg = await satori(
  h({ width: '100%', height: '100%', position: 'relative', background: '#050507', color: '#f7f7fa' }, [
    { type: 'img', props: { src: `data:image/png;base64,${glass.toString('base64')}`, width: 1200, height: 510, style: { position: 'absolute', left: 0, top: 72 } } },
    h({ position: 'absolute', left: 0, top: 72, width: 1200, height: 60, background: 'linear-gradient(#050507, rgba(5,5,7,0))' }),
    h({ position: 'absolute', left: 0, top: 480, width: 1200, height: 110, background: 'linear-gradient(rgba(5,5,7,0), #050507)' }),
    h({ position: 'absolute', left: 44, top: 34, fontFamily: 'Expanded', fontSize: 66, letterSpacing: -3, lineHeight: 1 }, meta.name.replace(/ \S+$/, '')),
    h({ position: 'absolute', left: 46, bottom: 38, fontFamily: 'Text', fontSize: 32, letterSpacing: -0.5, lineHeight: 1.1 }, meta.description),
  ]),
  { width: 1200, height: 630, fonts: [{ name: 'Expanded', data: await font('expanded'), weight: 400 }, { name: 'Text', data: await font('text'), weight: 400 }] },
);
await writeFile('dist/og.png', new Resvg(svg).render().asPng());
await rm('dist-ssr', { recursive: true, force: true });
console.log(`prerendered ${paths.length + 1} pages`);
