// What is printed on the sail: which stripe says what, and the picture of the words.
import { BLUE, CYAN, GREEN, ORANGE, PINK, RED, WHITE, YELLOW } from '../sea/boats.ts';

export type Words = { title: string; text: string };
/** From x0 to x1 across the screen, both from 0 to 1. */
export type Stripe = { x0: number; x1: number; colour: string; words?: number };

const plan: [colour: string, width: number, words?: number][] = [[RED, 5.2, 0], [YELLOW, 1.5], [GREEN, 5.2, 1], [WHITE, 1.1], [BLUE, 5.2, 2], [ORANGE, 1.7], [PINK, 5.2, 3], [CYAN, 1.2]];
const whole = plan.reduce((n, [, w]) => n + w, 0);
let at = 0;
export const stripes: Stripe[] = plan.map(([colour, w, words]) => ({ colour, words, x0: at / whole, x1: (at += w) / whole }));

const DISPLAY = "'Familjen Grotesk Variable', 'Familjen Fallback', system-ui, sans-serif", SANS = "'Hanken Grotesk Variable', 'Hanken Fallback', system-ui, sans-serif";

/** The words run up the wide stripes, like the name on a sail. White on nothing: the colour comes from the cloth. */
export function print(words: Words[], w: number, h: number, below: number) {
  const canvas = document.createElement('canvas'), k = Math.min(devicePixelRatio || 1, 2, 2400 / Math.max(w, h)), c = canvas.getContext('2d')!;
  canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
  const wide = stripes.filter((s) => s.words !== undefined), across = (wide[0].x1 - wide[0].x0) * w, room = h - below - 2 * Math.max(20, h * 0.03);
  const face = (size: number, tight = 0.05) => { c.font = `700 ${size}px ${DISPLAY}`; if ('letterSpacing' in c) c.letterSpacing = `${-size * tight}px`; };
  face(100); const longest = Math.max(...words.map((t) => c.measureText(t.title).width)) / 100;
  // As large as the stripe is wide, unless the longest title would run off the top.
  const size = Math.min(across * 0.92, room / longest), small = Math.min(across * 0.085, size * 0.25, 26), more = small >= 13 && across > size * 0.78 + small * 4;
  c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
  for (const s of wide) {
    const { title, text } = words[s.words!], middle = ((s.x0 + s.x1) / 2) * w, tall = size * 0.7;
    c.setTransform(0, -k, k, 0, 0, canvas.height); // from here on x runs up the sail and y runs across it
    const from = below + Math.max(20, h * 0.03);
    face(size);
    if (!more) { c.fillText(title, from, middle + tall / 2); continue; }
    c.font = `620 ${small}px ${SANS}`; if ('letterSpacing' in c) c.letterSpacing = '0px';
    const fold = (limit: number) => { const lines = ['']; for (const word of text.split(' ')) { const line = `${lines.at(-1)} ${word}`.trim(); if (c.measureText(line).width > limit) lines.push(word); else lines[lines.length - 1] = line; } return lines; };
    // As few lines as fit, and then as even as they get.
    let limit = Math.min(room, small * 34), lines = fold(limit);
    for (const many = lines.length; many > 1; lines = fold(limit)) { limit -= small / 2; if (fold(limit).length > many) break; }
    const block = tall + small * (0.75 + lines.length * 1.3), top = middle - block / 2;
    lines.forEach((line, i) => c.fillText(line, from + size * 0.03, top + tall + small * (1.55 + i * 1.3)));
    face(size); c.fillText(title, from, top + tall);
  }
  return canvas;
}
