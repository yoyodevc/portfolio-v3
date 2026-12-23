// How the sail of the splash is woven: its stripes in order, and the pattern on the wide ones.
import { BLUE, CYAN, GREEN, ORANGE, PINK, RED, WHITE, YELLOW } from '../sea/boats.ts';

/** From x0 to x1 across the screen, both from 0 to 1. The threads are the two colours of its pattern. */
export type Stripe = { x0: number; x1: number; colour: string; pattern: number; threads: [string, string] };

/** Patterns: 0 none, 1 diamonds, 2 chevrons, 3 a row of points on each side, 4 diamonds inside each other. */
const plan: [colour: string, width: number, pattern?: number, ...threads: string[]][] = [
  [RED, 5.2, 1, YELLOW, WHITE], [YELLOW, 1.5], [GREEN, 5.2, 2, WHITE, YELLOW], [WHITE, 1.1], [BLUE, 5.2, 3, WHITE, YELLOW], [ORANGE, 1.7], [PINK, 5.2, 4, WHITE, ORANGE], [CYAN, 1.2],
];
const whole = plan.reduce((n, [, w]) => n + w, 0);
let at = 0;
export const stripes: Stripe[] = plan.map(([colour, w, pattern = 0, a = colour, b = colour]) => ({ colour, pattern, threads: [a, b], x0: at / whole, x1: (at += w) / whole }));
