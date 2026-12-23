// How sharp and how often the sea can be drawn on this device. A browser doesn't say how fast the graphics
// card is, so watch the time between frames: too slow for a while, fewer pixels; good for a while, try more.
//
// The trap is a phone that saves power. It shows 30 pictures a second however quick it is, which looks
// just like a card that can't keep up. So before giving up any sharpness, stop drawing for a moment and
// listen to the beat of the screen itself. If that is slow too, the drawing was never the problem.
//
// And when a device can't draw 60 a second even with few pixels, an even 30 looks smoother than anything
// that comes and goes in between. So then every other beat is left out on purpose.

/** Pixels in each direction, against the usual number. The first is only for sailing, where the water has to keep up. */
export const RUNGS = [0.5, 0.64, 0.8, 1, 1.25];
const USUAL = 3, SOFTEST = 1;
/** Frames to listen for. The first few still wait for pictures that were on their way. */
const LISTEN = 8, SKIP = 3;

export type Step = 'draw' | 'wait' | 'stop';

export class Pace {
  private rung = USUAL;
  /** How long the screen shows each picture. */
  private beat = 1000 / 60;
  /** One picture for this many beats. */
  private every = 1;
  /** A frame that takes longer than this counts as slow. */
  private limit = 24;
  private slow = 0;
  private good = 0;
  private falls = 0;
  private heard: number[] | null = null;
  /** How long ago the screen was listened to. */
  private since = Infinity;
  /** Starting up is always rough, so don't judge that. */
  private grace = 2500;
  /** The sharpest this screen can show, against the usual. */
  private most: () => number;

  constructor(most: () => number) { this.most = most; }

  get size() { return Math.min(RUNGS[this.rung], Math.max(1, this.most())); }
  /** This device has little to spare. */
  get weak() { return this.every > 1 || this.rung < USUAL; }
  /** Something heavy is going on. Don't judge the next while. */
  spare(ms: number) { this.grace = Math.max(this.grace, ms); this.slow = this.good = 0; this.heard = null; }

  /** Where to begin, from what one picture of the usual size took to draw. False when there is no point in beginning. */
  begin(ms: number) {
    if (ms * RUNGS[SOFTEST] ** 2 > 110) return false;
    const fits = (budget: number) => { for (let r = USUAL; r >= SOFTEST; r--) if (ms * RUNGS[r] ** 2 < budget * 0.8) return r; return -1; };
    let r = fits(Math.max(this.beat, 1000 / 60)); if (r < 0) { this.halve(); r = fits(this.beat * this.every); }
    this.rung = Math.max(r, SOFTEST); if (this.weak) this.falls = 1;
    return true;
  }

  /** Leave this beat out? Then nothing else needs to happen in it. `gap` is the time since the last picture. */
  early(gap: number) { return !this.heard && gap < this.beat * (this.every - 0.5); }

  /**
   * Called for every picture, with the milliseconds since the one before.
   * draw: go on. wait: skip this picture. stop: hopeless, take the still picture.
   */
  next(gap: number, sailing = false): Step {
    if (this.heard) return this.listen(gap);
    this.since += gap;
    if (this.grace > 0 && gap < 250) { this.grace -= gap; return 'draw'; }
    if (gap > this.limit) { this.slow += gap > 120 ? 4 : gap > this.limit * 2 ? 2 : 1; this.good = 0; } else { this.slow = Math.max(0, this.slow - 1); this.good += gap; }
    if (this.slow >= 28) {
      this.slow = 0;
      if (this.since > 20000 && gap < 120) { this.heard = []; return 'wait'; }
      return this.fall(gap, sailing);
    }
    // Each time it went wrong, wait twice as long before trying again.
    if (this.good > 3000 * 2 ** this.falls && RUNGS[this.rung] < this.most() && this.rung < RUNGS.length - 1) { this.rung++; this.good = 0; this.slow = 14; }
    return 'draw';
  }

  private listen(gap: number): Step {
    this.heard!.push(gap);
    if (this.heard!.length < LISTEN) return 'wait';
    this.hear(this.heard!.slice(SKIP), 0.5); this.heard = null; this.since = 0;
    return 'draw';
  }

  /** Takes the beat of the screen from the times between frames in which nothing was drawn. `from` is where to look: 0 at the shortest, 1 at the longest. */
  hear(gaps: number[], from: number) {
    if (gaps.length < 5) return;
    this.beat = Math.min(45, Math.max(4, [...gaps].sort((a, b) => a - b)[Math.floor((gaps.length - 1) * from)]));
    this.judge();
  }

  /** There is no more to get than one picture every so many beats. And some room for a late one. */
  private judge() { this.limit = Math.max(24, this.beat * (this.every + 0.35)); }
  private halve() { this.every = Math.max(2, Math.round(1000 / 30 / this.beat)); this.judge(); }

  private fall(gap: number, sailing: boolean): Step {
    if (!sailing && (gap > 250 || (gap > 120 && this.rung < USUAL))) return 'stop';
    if (this.rung > (sailing ? 0 : SOFTEST)) { this.rung--; this.falls++; return 'draw'; }
    // As soft as it gets. Now fewer pictures, but evenly.
    if (this.every === 1 && this.beat < 25) { this.halve(); return 'draw'; }
    // Water that moves at 17 pictures a second is still better than water that doesn't.
    if (this.limit < 58 || sailing) { this.limit = 58; return 'draw'; }
    return 'stop';
  }
}
