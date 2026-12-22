// The time where John works. Philippine time is always UTC+8, so no time zone data is needed.
export const hourNow = () => (((Date.now() / 36e5 + 8) % 24) + 24) % 24;
export const clockText = (hour: number) => { const m = Math.floor(hour * 60 + 0.001) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

/** Which still picture of the sea fits an hour. The same steps are in index.html, for the first paint. */
export type SkyName = 'dawn' | 'day' | 'gold' | 'dusk' | 'night';
export const skyName = (hour: number): SkyName => (hour < 5.4 ? 'night' : hour < 7 ? 'dawn' : hour < 15.4 ? 'day' : hour < 17.35 ? 'gold' : hour < 18.15 ? 'dusk' : 'night');
