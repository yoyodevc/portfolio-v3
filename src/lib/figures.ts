// The figure keys. Each entry ties words that already appear in a caption to the part of the
// screenshot they describe: [x, y, width, height] in pixels of the original image.
// If you retake a screenshot, check its boxes here. A phrase that is not in the caption is
// skipped, so an edited caption never breaks the page.
export type Box = [x: number, y: number, w: number, h: number];
export type Key = { words: string; box: Box; shape?: 'campus' };
// `crop` is the part shown in the case study; a click still opens the whole screenshot.
export type Figure = { width: number; height: number; crop?: Box; keys: Key[] };

export const figures: Record<string, Figure> = {
  '/images/drrmo-eams/live-map.jpg': {
    width: 1440, height: 819,
    keys: [
      { words: 'the campus border', box: [566, 342, 222, 274], shape: 'campus' },
      { words: 'who is on duty and sharing their location', box: [233, 706, 102, 59] },
    ],
  },
  '/images/drrmo-eams/accomplishments.jpg': {
    width: 1440, height: 819,
    keys: [
      { words: 'duty hours', box: [295, 259, 263, 149] },
      { words: 'events held', box: [576, 259, 263, 149] },
      { words: 'people on duty', box: [857, 259, 263, 149] },
      { words: 'reports filed', box: [1138, 259, 263, 149] },
      { words: 'hours by week', box: [295, 426, 685, 390] },
      { words: 'by duty', box: [998, 426, 403, 390] },
    ],
  },
  '/images/drrmo-eams/reports.jpg': {
    width: 1440, height: 819, crop: [232, 0, 1190, 640],
    keys: [
      { words: 'missed and late site reports', box: [279, 272, 1093, 92] },
      { words: 'on-time, late, overdue and missed counts', box: [715, 432, 624, 160] },
      { words: 'each event', box: [285, 432, 230, 160] },
    ],
  },
  '/images/drrmo-eams/dashboard.jpg': {
    width: 1440, height: 819, crop: [232, 0, 1180, 480],
    keys: [
      { words: 'events today', box: [273, 102, 266, 96] },
      { words: 'who is on duty', box: [549, 102, 266, 96] },
      { words: 'late starts', box: [825, 102, 266, 96] },
      { words: 'duties nobody has acknowledged yet', box: [1101, 102, 266, 96] },
    ],
  },
  '/images/drrmo-eams/permission-matrix.jpg': {
    width: 1440, height: 819, crop: [232, 0, 1180, 660],
    keys: [
      { words: 'which role', box: [540, 190, 826, 45] },
      { words: 'can do what', box: [274, 270, 230, 385] },
    ],
  },
  '/images/personal-password/screens-light.jpg': {
    width: 1764, height: 614,
    keys: [
      { words: 'vault', box: [41, 41, 399, 532] },
      { words: 'an opened login', box: [469, 41, 399, 532] },
      { words: 'the security check', box: [897, 41, 399, 532] },
      { words: 'sync', box: [1325, 41, 399, 532] },
    ],
  },
  '/images/personal-password/screens-dark.jpg': { width: 1764, height: 614, keys: [] },
  '/images/lot-selector/map-v2.jpg': {
    width: 1920, height: 1080,
    keys: [
      { words: 'rolling countryside', box: [330, 90, 1420, 245] },
      { words: 'a sky that follows the time of day', box: [1776, 122, 130, 121] },
      { words: 'every lot coloured by status', box: [470, 335, 1400, 515] },
    ],
  },
  '/images/lot-selector/night-v2.jpg': {
    width: 1920, height: 1080,
    keys: [
      { words: 'lit windows', box: [1040, 625, 185, 125] },
      { words: 'lamps line the avenue', box: [470, 500, 1400, 245] },
      { words: 'every lot keeps its status outline', box: [1270, 690, 590, 160] },
    ],
  },
  '/images/lot-selector/house-v2.jpg': {
    width: 1920, height: 1080,
    keys: [
      { words: 'A selected lot with a house placed on it', box: [800, 480, 285, 175] },
      { words: 'area, frontage, price', box: [1553, 205, 337, 136] },
      { words: 'a monthly estimate', box: [1553, 418, 337, 48] },
      { words: 'the house models for the lot', box: [1553, 518, 337, 224] },
    ],
  },
  '/images/lot-selector/reserve-v2.jpg': {
    width: 1920, height: 1080,
    keys: [
      { words: 'Reserve this lot or Just ask a question', box: [1568, 396, 322, 32] },
      { words: 'name, email, phone and message', box: [1568, 434, 322, 252] },
    ],
  },
};

// Splits a caption at its keyed phrases, in reading order.
export type Part = { text: string; key?: number };
export function keyed(caption: string, keys: Key[]): { parts: Part[]; found: Key[] } {
  const parts: Part[] = [], found: Key[] = [];
  let at = 0;
  for (const k of keys) {
    const i = caption.toLowerCase().indexOf(k.words.toLowerCase(), at);
    if (i < 0) continue;
    if (i > at) parts.push({ text: caption.slice(at, i) });
    parts.push({ text: caption.slice(i, i + k.words.length), key: found.length });
    found.push(k);
    at = i + k.words.length;
  }
  if (at < caption.length) parts.push({ text: caption.slice(at) });
  return { parts, found };
}

// WebP copies made by scripts/images.mjs.
export const webp = (src: string, w: 480 | 960 | 1440) => src.replace('/images/', '/_img/').replace(/\.\w+$/, `-${w}.webp`);
export const srcSet = (src: string) => ([480, 960, 1440] as const).map((w) => `${webp(src, w)} ${w}w`).join(', ');
