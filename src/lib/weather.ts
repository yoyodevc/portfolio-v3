// The wind and the clouds over Zamboanga City right now, from Open-Meteo (free, no key, CC BY 4.0).
// If it can't be reached the sea keeps its own mild weather and the reading is not shown.
export type Weather = { wind: number; from: number; clouds: number };
const URL = 'https://api.open-meteo.com/v1/forecast?latitude=6.91&longitude=122.07&current=wind_speed_10m,wind_direction_10m,cloud_cover';
const KEEP = 15 * 60_000;

export async function weather(): Promise<Weather | null> {
  try {
    const kept = JSON.parse(sessionStorage.getItem('weather') ?? 'null') as { at: number; now: Weather } | null;
    if (kept && Date.now() - kept.at < KEEP) return kept.now;
  } catch { /* private mode */ }
  try {
    const answer = await fetch(URL, { signal: AbortSignal.timeout(6000), referrerPolicy: 'no-referrer' });
    if (!answer.ok) return null;
    const { current } = await answer.json(), now = { wind: current.wind_speed_10m, from: current.wind_direction_10m, clouds: current.cloud_cover / 100 };
    if (![now.wind, now.from, now.clouds].every(Number.isFinite)) return null;
    try { sessionStorage.setItem('weather', JSON.stringify({ at: Date.now(), now })); } catch { /* private mode */ }
    return now;
  } catch { return null; }
}
