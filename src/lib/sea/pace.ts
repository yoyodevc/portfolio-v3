// How sharp and how often the sea can be drawn on this device. A browser doesn't say how fast the graphics
// card is, so watch the time between pictures: too slow for a while, one step down; good for a while, one up.
//
// Motion looks smooth when the pictures come evenly, more than when there are many. So a picture always
// stays for a whole number of beats of the screen, and the steps go like this: first fewer pictures, as
// long as there are 45 a second or more, then a few pixels less, then an even 30 a second with all the
// pixels, and only then fewer of those.
//
// The trap is a phone that saves power. It shows 30 pictures a second however quick it is, which looks
// just like a card that can't keep up. So before the first step down, stop drawing for a moment and
// listen to the beat of the screen itself. If that is slow too, the drawing was never the problem.

/** One picture for so many beats, and so many pixels in each direction against the usual number. */
type Level = { every: number; size: number };
/** Frames to listen for. The first few still wait for pictures that were on their way. */
const LISTEN = 8, SKIP = 3;
const FULL = 20;

export type Step = 'draw' | 'wait' | 'stop';

/** Everything there is to choose from on a screen with this beat, the best first. Small screens can use more pixels than usual. */
function ladder(beat: number, most: number): Level[] {
  const quick = Math.max(1, Math.floor(22.5 / beat)), calm = Math.max(quick, Math.round(1000 / 30 / beat)), all: Level[] = [];
  for (let every = 1; every <= quick; every++) all.push({ every, size: most > 1 ? 1.25 : 1 });
  // Every step asks a little less of the card than the one before, and no step changes the sharpness by much.
  for (const [every, size] of [[quick, 1], [quick, 0.8], [calm, 1], [calm, 0.8], [calm, 0.64]]) if (!all.some((l) => l.every === every && l.size === size)) all.push({ every, size });
  return [...all, { every: calm, size: 0.5 }]; // the last one is only for sailing, where the water has to keep up
}

export class Pace {
  /** How long the screen shows each picture. */
  private beat = 1000 / 60;
  private levels: Level[];
  private at: number;
  private slow = 0;
  private good = 0;
  /** Tries for more that went wrong, and how long ago the last one was. */
  private failed = 0;
  private tried = Infinity;
  private heard: number[] | null = null;
  /** Pictures that came sooner than the screen was thought to show them. */
  private short: number[] = [];
  /** How long ago the screen was listened to. */
  private since = Infinity;
  /** Starting up is always rough, so don't judge that. */
  private grace = 2500;
  /** The sharpest this screen can show, against the usual. */
  private most: () => number;

  constructor(most: () => number) { this.most = most; this.levels = ladder(this.beat, most()); this.at = this.usual; }

  get size() { return Math.min(this.levels[this.at].size, Math.max(1, this.most())); }
  get every() { return this.levels[this.at].every; }
  private get usual() { return this.levels.findIndex((l) => l.size === 1); }
  /** This device has little to spare. */
  get weak() { return this.size < 1; }
  /** Something heavy is going on. Don't judge the next while. */
  spare(ms: number) { this.grace = Math.max(this.grace, ms); this.slow = this.good = 0; this.heard = null; }

  /** Where to begin, from what one picture of the usual size took to draw. False when there is no point in beginning. */
  begin(ms: number) {
    const last = this.levels.length - 2; if (ms * this.levels[last].size ** 2 > 110) return false;
    for (this.at = this.usual; this.at < last && ms * this.size ** 2 > this.beat * this.every * 0.8; this.at++);
    if (this.weak) this.failed = 1;
    return true;
  }

  /** Too early for the next picture? Then nothing else needs to happen in this beat. `gap` is the time since the last one. */
  early(gap: number) { return this.every > 1 && !this.heard && gap < this.beat * (this.every - 0.5); }

  /**
   * Called for every picture, with the milliseconds since the one before.
   * draw: go on. wait: skip this picture. stop: hopeless, take the still picture.
   */
  next(gap: number, sailing = false): Step {
    if (this.heard) return this.listen(gap);
    this.since += gap; this.tried += gap;
    if (gap >= this.beat * 0.8) this.short.pop(); else if (this.short.push(gap) > 20) { this.hear(this.short, 0.5); this.short = []; }
    if (this.grace > 0 && gap < 250) { this.grace -= gap; return 'draw'; }
    const last = this.levels.length - (sailing ? 1 : 2);
    // As soft as it gets, 17 pictures a second are still better than water that stands still.
    if (gap > (this.at >= last ? 58 : this.beat * (this.every + 0.5))) { this.slow += gap > 120 ? 4 : gap > this.beat * (this.every + 1.5) ? 2 : 1; this.good = Math.max(0, this.good - 400); }
    // One late picture in nine is enough to look uneven, so good ones make up for it only slowly.
    else { this.slow = Math.max(0, this.slow - 0.12); this.good += gap; }
    if (this.slow >= FULL) {
      this.slow = this.good = 0;
      if (this.since > 20000 && gap < 120) { this.heard = []; return 'wait'; }
      if (this.at < last && (sailing || gap < 250)) { this.at++; if (this.tried < 9000) this.failed++; this.tried = Infinity; return 'draw'; }
      return sailing ? 'draw' : 'stop';
    }
    // Each time it went wrong, wait twice as long before trying again.
    if (this.good > 3000 * 2 ** this.failed && this.at > 0) { this.at--; this.good = this.tried = 0; this.slow = FULL / 2; }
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
    const { size, every } = this.levels[this.at], time = every * this.beat; this.beat = Math.min(45, Math.max(4, [...gaps].sort((a, b) => a - b)[Math.floor((gaps.length - 1) * from)]));
    this.levels = ladder(this.beat, this.most());
    // Stay with the same size and about the same time for each picture.
    const same = this.levels.flatMap((l, i) => (l.size === size ? [i] : [])); this.at = every === 1 ? same[0] : same.find((i) => this.levels[i].every * this.beat > time * 0.7) ?? same[same.length - 1];
  }
}
