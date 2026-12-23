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

// The two fonts of the first screen, fetched early so the page does not settle twice.
const fonts = (await readdir('dist/assets')).filter((f) => /^(familjen|hanken)-grotesk-latin-wght-normal-.*\.woff2$/.test(f));

const chunks = await readdir('dist/assets'), main = chunks.find((f) => /^scene-.*\.js$/.test(f));
const scene = [main, ...[...(await readFile(`dist/assets/${main}`, 'utf8')).matchAll(/from["']\.\/([\w.-]+\.js)["']/g)].map((m) => m[1]), chunks.find((f) => /^print-.*\.js$/.test(f))].filter(Boolean);

const tiny = async (name) => `url(data:image/webp;base64,${(await sharp(`public/sea/${name}.webp`).resize(28).webp({ quality: 40, effort: 6 }).toBuffer()).toString('base64')})`;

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
    `<meta property="og:image" content="${new URL('/og.jpg', site)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n    ');
  const file = path === '/' ? 'dist/index.html' : path === '/404' ? 'dist/404.html' : `dist${path}.html`;
  await mkdir(dirname(file), { recursive: true });
  // The first picture of the sea, fetched early. Which file depends on the screen and, on the home page, the hour.
  const shot = html.match(/url\(\/sea\/([\w-]+)-wide\.webp/)?.[1];
  const sea = `<script>document.head.insertAdjacentHTML('beforeend','<link rel="preload" as="image" fetchpriority="high" href="/sea/'+${shot ? `'${shot}'` : "'home-'+document.documentElement.dataset.sky"}+(matchMedia('(max-aspect-ratio: 4/5)').matches?'-tall':'-wide')+'.webp">')</script>`;
  // The same picture 28 pixels wide sits in the page itself, so the first paint is a sky and a sea instead of one flat colour.
  const looks = shot ? [[':root', shot]] : ['gold', 'dawn', 'day', 'dusk', 'night'].map((sky) => [sky === 'gold' ? ':root' : `[data-sky='${sky}']`, `home-${sky}`]);
  const blurs = await Promise.all(looks.map(async ([where, name]) => `${where}{--wide-first:${await tiny(`${name}-wide`)};--tall-first:${await tiny(`${name}-tall`)}}`));
  // Behind the splash the live scene is wanted at once, so ask for its code before the page's own script does.
  const early = path === '/' ? `<script>if(document.documentElement.dataset.splash!==undefined)document.head.insertAdjacentHTML('beforeend','${scene.map((f) => `<link rel="modulepreload" crossorigin href="/assets/${f}">`).join('')}')</script>` : '';
  await writeFile(file, template.replace('<!--sea-->', () => `<style>${blurs.join('')}</style>${sea}${early}`).replace('<!--head-->', () => head).replace('<!--app-->', () => html));
}

await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${new URL(p, site)}</loc></url>`).join('')}</urlset>\n`);
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', site)}\n`);

const h = (style, children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });
// The share image is the first screen of the site at half past four: the boats, the name and what he builds.
const boats = await sharp('public/sea/home-gold-wide.webp').extract({ left: 0, top: 40, width: 1920, height: 1008 }).resize(1200, 630).jpeg({ quality: 92 }).toBuffer();
const font = (weight) => readFile(`scripts/fonts/familjen-grotesk-latin-${weight}-normal.woff`);
const [first, middle, ...last] = meta.name.split(' ');
const svg = await satori(
  h({ width: '100%', height: '100%', position: 'relative', fontFamily: 'Familjen' }, [
    { type: 'img', props: { src: `data:image/jpeg;base64,${boats.toString('base64')}`, width: 1200, height: 630, style: { position: 'absolute', left: 0, top: 0 } } },
    h({ position: 'absolute', left: 0, bottom: 0, width: 1200, height: 280, background: 'linear-gradient(rgba(3,16,56,0), rgba(3,16,56,0.75))' }),
    h({ position: 'absolute', left: 46, top: 26, flexDirection: 'column', color: '#0a1d52', fontSize: 128, fontWeight: 700, letterSpacing: -7, lineHeight: 0.86 }, [first, middle, last.join(' ')].map((line) => h({}, line))),
    h({ position: 'absolute', left: 52, bottom: 40, width: 640, color: '#fff', fontSize: 38, fontWeight: 600, letterSpacing: -0.8, lineHeight: 1.12 }, meta.description),
  ]),
  { width: 1200, height: 630, fonts: [{ name: 'Familjen', data: await font(600), weight: 600 }, { name: 'Familjen', data: await font(700), weight: 700 }] },
);
await sharp(new Resvg(svg).render().asPng()).jpeg({ quality: 88 }).toFile('dist/og.jpg');
await rm('dist-ssr', { recursive: true, force: true });
console.log(`prerendered ${paths.length + 1} pages`);
