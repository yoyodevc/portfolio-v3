// The figure keys. Each entry ties words that already appear in a caption to the part of the
// screenshot they describe: [x, y, width, height] in pixels of the original image.
// If you retake a screenshot, check its boxes here. A phrase that is not in the caption is
// skipped, so an edited caption never breaks the page.
export type Box = [x: number, y: number, w: number, h: number];
export type Key = { words: string; box: Box };
export type Figure = { width: number; height: number; keys: Key[] };

export const figures: Record<string, Figure> = {
  '/images/drrmo-eams/live-map.jpg': {
    width: 1920, height: 1092,
    keys: [
      { words: 'the campus border', box: [670, 484, 398, 492] },
      { words: 'who is on duty and sharing their location', box: [1397, 221, 470, 868] },
    ],
  },
  '/images/drrmo-eams/accomplishments.jpg': {
    width: 1920, height: 1092,
    keys: [
      { words: 'duty hours', box: [394, 400, 350, 171] },
      { words: 'events held', box: [768, 400, 349, 171] },
      { words: 'people on duty', box: [1142, 400, 349, 171] },
      { words: 'reports filed', box: [1516, 400, 351, 171] },
      { words: 'hours by week', box: [394, 596, 912, 494] },
      { words: 'by duty', box: [1331, 596, 536, 494] },
    ],
  },
  '/images/drrmo-eams/reports.jpg': {
    width: 1440, height: 819,
    keys: [
      { words: 'missed and late site reports', box: [279, 272, 1093, 92] },
      { words: 'on-time, late, overdue and missed counts', box: [715, 432, 624, 160] },
      { words: 'each event', box: [285, 432, 230, 160] },
    ],
  },
  '/images/drrmo-eams/dashboard.jpg': {
    width: 1920, height: 1092,
    keys: [
      { words: 'events today', box: [394, 259, 354, 168] },
      { words: 'who is on duty', box: [766, 259, 354, 168] },
      { words: 'late starts', box: [1138, 259, 354, 168] },
      { words: 'duties nobody has acknowledged yet', box: [1509, 259, 358, 168] },
    ],
  },
  '/images/drrmo-eams/permission-matrix.jpg': {
    width: 1920, height: 1092,
    keys: [
      { words: 'which role', box: [840, 394, 1027, 82] },
      { words: 'can do what', box: [396, 531, 450, 559] },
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
  '/images/lot-selector/map-v3.jpg': {
    width: 1920, height: 1080,
    keys: [
      { words: 'a full city and a bay behind the lots', box: [780, 78, 1140, 440] },
      { words: 'a sky that follows the time of day', box: [1728, 163, 173, 161] },
      { words: 'every lot coloured by status', box: [555, 585, 1330, 375] },
    ],
  },
  '/images/lot-selector/night-v3.jpg': {
    width: 1920, height: 1080,
    keys: [
      { words: 'lit windows', box: [1105, 798, 130, 88] },
      { words: 'lamps line the avenue', box: [560, 700, 1355, 175] },
      { words: 'every lot keeps its status outline', box: [1322, 858, 565, 102] },
    ],
  },
  '/images/lot-selector/house-v3.jpg': {
    width: 1920, height: 1080,
    keys: [
      { words: 'A selected lot with a house placed on it', box: [715, 430, 440, 380] },
      { words: 'area, frontage, price', box: [1433, 272, 446, 175] },
      { words: 'a monthly estimate', box: [1433, 552, 446, 62] },
      { words: 'the house models for the lot', box: [1433, 720, 446, 258] },
    ],
  },
  '/images/lot-selector/reserve-v3.jpg': {
    width: 1920, height: 1080,
    keys: [
      { words: 'Reserve this lot or Just ask a question', box: [1446, 340, 404, 38] },
      { words: 'name, email, phone and message', box: [1446, 388, 420, 328] },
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
const widths = [480, 960, 1440, 1920] as const;
export const webp = (src: string, w: (typeof widths)[number]) => src.replace('/images/', '/_img/').replace(/\.\w+$/, `-${w}.webp`);
// `width` is the width of the original: a copy is never larger than that.
export const srcSet = (src: string, width: number) => widths.filter((w, i) => !i || widths[i - 1] < width).map((w) => `${webp(src, w)} ${Math.min(w, width)}w`).join(', ');
