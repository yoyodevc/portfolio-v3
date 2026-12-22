// Writes one real HTML file per page, plus sitemap, robots.txt and the Open Graph image.
import { Resvg } from '@resvg/resvg-js';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import satori from 'satori';
import sharp from 'sharp';
import { meta, paths, render } from '../dist-ssr/entry-server.js';

// [TODO: set SITE_URL in Netlify once the real domain exists]
const site = process.env.SITE_URL || process.env.URL || 'https://example.com';
const template = await readFile('dist/index.html', 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// The two text fonts, fetched early so the page does not settle twice.
const fonts = (await readdir('dist/assets')).filter((f) => /^(besley|public-sans)-latin-wght-normal-.*\.woff2$/.test(f));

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
  await writeFile(file, template.replace('<!--head-->', () => head).replace('<!--app-->', () => html));
}

await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${new URL(p, site)}</loc></url>`).join('')}</urlset>\n`);
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', site)}\n`);

const require = createRequire(import.meta.url);
const font = (pkg, weight) => readFile(require.resolve(`@fontsource/${pkg}/files/${pkg}-latin-${weight}-normal.woff`));
const h = (style, children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });
// The share image is the cover: same orange, same type, with the live map on it.
const map = await sharp('public/images/drrmo-eams/live-map.jpg').extract({ left: 0, top: 0, width: 1144, height: 819 }).jpeg({ quality: 88 }).toBuffer();
const svg = await satori(
  h({ width: '100%', height: '100%', position: 'relative', background: '#ff5a1f', color: '#1d0a08', fontFamily: 'Besley' }, [
    h({ position: 'absolute', left: 56, top: 44, flexDirection: 'column', fontWeight: 700, fontSize: 124, lineHeight: 0.98, letterSpacing: -5 }, meta.name.split(' N. ').map((part, i) => h({}, i ? `N. ${part}` : part))),
    { type: 'img', props: { src: `data:image/jpeg;base64,${map.toString('base64')}`, width: 670, height: 480, style: { position: 'absolute', left: 566, top: 196, borderRadius: 8 } } },
    h({ position: 'absolute', left: 60, bottom: 60, width: 450, flexDirection: 'column' }, [
      h({ fontSize: 30, fontWeight: 400, marginBottom: 12 }, 'developer'),
      h({ fontSize: 33, fontWeight: 600, lineHeight: 1.25 }, meta.description),
    ]),
  ]),
  { width: 1200, height: 630, fonts: await Promise.all([400, 600, 700].map(async (weight) => ({ name: 'Besley', data: await font('besley', weight), weight }))) },
);
await writeFile('dist/og.png', new Resvg(svg).render().asPng());
await rm('dist-ssr', { recursive: true, force: true });
console.log(`prerendered ${paths.length + 1} pages`);
