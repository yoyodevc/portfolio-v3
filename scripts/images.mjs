// Makes small WebP copies of everything in public/images, so pages never load a full-size
// screenshot by accident. Runs before dev and build; output goes to public/_img (not committed).
// Replace a screenshot in public/images and its copies are remade on the next build.
import { mkdir, readdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

const SRC = 'public/images', OUT = 'public/_img';
const WIDTHS = [480, 960, 1440];

// Rounded boxes [x, y, width, height, radius] to keep. The rest turns transparent, so the
// plain backdrop around these shots does not show on the page.
const phone = [[23, 27, 998, 1894, 100]];
const cut = {
  'drrmo-eams/mobile-duties.png': phone,
  'drrmo-eams/mobile-reports.png': phone,
  'drrmo-eams/mobile-accomplishments.png': phone,
  'drrmo-eams/mobile-accomplishment-report.png': phone,
  'personal-password/screens-light.jpg': [41, 469, 897, 1325].map((x) => [x, 41, 399, 532, 14]),
  'personal-password/screens-dark.jpg': [41, 469, 897, 1325].map((x) => [x, 41, 399, 532, 14]),
};

const mtime = (f) => stat(f).then((s) => s.mtimeMs, () => 0);
const self = await mtime('scripts/images.mjs');
const files = (await readdir(SRC, { recursive: true })).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.(jpe?g|png)$/i.test(f));

let made = 0;
await Promise.all(files.map(async (file) => {
  const src = join(SRC, file);
  const newest = Math.max(await mtime(src), self);
  for (const w of WIDTHS) {
    const out = join(OUT, `${file.replace(/\.\w+$/, '')}-${w}.webp`);
    if ((await mtime(out)) > newest) continue;
    await mkdir(dirname(out), { recursive: true });
    let img = sharp(src);
    if (cut[file]) {
      const { width, height } = await img.metadata();
      const mask = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${cut[file].map(([x, y, cw, ch, r]) => `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="${r}"/>`).join('')}</svg>`;
      img = sharp(await img.ensureAlpha().composite([{ input: Buffer.from(mask), blend: 'dest-in' }]).png().toBuffer());
    }
    await img.resize({ width: w, withoutEnlargement: true }).webp({ quality: 76, alphaQuality: 90 }).toFile(out);
    made++;
  }
}));
console.log(`images: ${files.length} sources, ${made} WebP copies made`);
