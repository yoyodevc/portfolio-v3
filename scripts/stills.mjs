// Takes the still pictures of the sea and of the sailcloth, from the same code that draws them live.
// They are what everyone sees first, and all that some devices ever see. Run it after changing
// anything in src/lib/sea: `npm run stills`. It needs Chrome (set CHROME to its path if it isn't found).
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';

const OUT = 'public/sea';
const hours = { dawn: 6.2, day: 10.5, gold: 16.75, dusk: 17.75, night: 20.5 };
const jobs = [
  ...Object.entries(hours).map(([name, hour]) => ({ file: `home-${name}`, shot: 'home', hour })),
  ...['drrmo-eams', 'personal-password', 'lot-selector', 'now', 'missing'].map((shot) => ({ file: shot, shot })),
];
const sizes = { wide: [1920, 1160], tall: [860, 1760] };
const only = process.argv.slice(2);

const server = await createServer({ server: { port: 5199, hmr: false }, logLevel: 'error' });
await server.listen();
const chrome = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };
const browser = await chromium.launch({ ...chrome, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await mkdir(OUT, { recursive: true });
if (!only.length) { await rm(OUT, { recursive: true }); await mkdir(OUT); }

async function take(file, [width, height], draw, arg, quality) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => { console.error(file, e.message); process.exitCode = 1; });
  await page.route('**/stills', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0;height:100vh;overflow:hidden"><canvas style="display:block;width:100%;height:100%"></canvas>' }));
  await page.goto('http://localhost:5199/stills');
  const data = await page.evaluate(draw, arg);
  const { size } = await sharp(Buffer.from(data.split(',')[1], 'base64')).webp({ quality, effort: 6 }).toFile(`${OUT}/${file}.webp`);
  console.log(file, Math.round(size / 1024), 'KB');
  await page.close();
}

const sea = async ({ shot, hour }) => {
  const { Sea } = await import('/src/lib/sea/scene.ts'), canvas = document.querySelector('canvas');
  const view = new Sea(canvas, { shot, hour, still: true, force: true });
  await view.settled; view.setProgress(0); view.draw();
  return canvas.toDataURL('image/png');
};
const cloth = async (name) => {
  const [{ hang }, { paints }] = await Promise.all([import('/src/lib/sea/sheet.ts'), import('/src/lib/sea/boats.ts')]), canvas = document.querySelector('canvas');
  hang(canvas, paints[name], { still: true, force: true });
  return canvas.toDataURL('image/png');
};

const list = [
  ...jobs.flatMap((j) => Object.entries(sizes).map(([s, size]) => [`${j.file}-${s}`, size, sea, j, s === 'wide' ? 74 : 70])),
  ...['ember', 'reef', 'night'].map((name) => [`cloth-${name}`, [1280, 860], cloth, name, 62]),
].filter(([file]) => !only.length || only.some((o) => file.includes(o)));
for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map((args) => take(...args)));
await browser.close(); await server.close();
