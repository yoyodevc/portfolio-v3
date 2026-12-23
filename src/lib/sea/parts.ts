// Long sums, written as generators that stop for a moment between their parts. Whoever starts one decides:
// all at once, or a few milliseconds at a time, so the page keeps answering to scrolling and typing.
export type Parts<T> = Generator<void, T>;

export function atOnce<T>(sum: Parts<T>): T {
  for (;;) { const step = sum.next(); if (step.done) return step.value; }
}

export async function gently<T>(sum: Parts<T>, part = 8): Promise<T> {
  for (let since = performance.now(); ; ) {
    const step = sum.next(); if (step.done) return step.value;
    if (performance.now() - since > part) { await new Promise((r) => setTimeout(r)); since = performance.now(); }
  }
}
