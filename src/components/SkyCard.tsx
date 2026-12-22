// The clock in Zamboanga, the wind there, and a slider to move the sun yourself.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { clockText, hourNow, skyName } from '../lib/clock.ts';
import { site } from '../lib/site.ts';
import { weather, type Weather } from '../lib/weather.ts';
import type { SeaHandle } from './SeaView.tsx';

export default function SkyCard({ sea }: { sea: RefObject<SeaHandle | null> }) {
  // Rendered without a time on the server so hydration matches.
  const [hour, setHour] = useState<number | null>(null), [air, setAir] = useState<Weather | null>(null), [moved, setMoved] = useState(false);
  const held = useRef(false);
  const show = (h: number) => { setHour(h); document.documentElement.dataset.sky = skyName(h); sea.current?.setHour(h); };
  useEffect(() => {
    show(hourNow());
    const t = setInterval(() => { if (!held.current) show(hourNow()); }, 15_000);
    const ask = () => void weather().then((w) => { if (w) { setAir(w); sea.current?.setWeather(w.wind, w.clouds); } });
    const soon = setTimeout(ask, 1200);
    return () => { clearInterval(t); clearTimeout(soon); };
  }, []);
  const zone = site.timezone.split(' ')[0], text = hour === null ? '--:--' : clockText(hour);
  return (
    <div className="sky-card">
      <p>
        <span>{text} {zone}</span>
        {air && !moved && (
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" title="Weather data by Open-Meteo.com">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ rotate: `${air.from + 180}deg` }}><path d="M12 20V4M6 10l6-6 6 6" /></svg>
            <span className="visually-hidden">Wind in Zamboanga City now: </span>{Math.round(air.wind)} km/h<span className="visually-hidden">. Weather data by Open-Meteo.com, opens in a new tab</span>
          </a>
        )}
        {moved && (
          <button type="button" onClick={() => { held.current = false; setMoved(false); show(hourNow()); }} aria-label="Back to the time now" title="Back to the time now">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5M12 8v4.5l3 1.7" /></svg>
          </button>
        )}
      </p>
      <input type="range" min="0" max="23.95" step="0.05" value={hour ?? 16.4} aria-label="Time of day" aria-valuetext={`${text} ${zone}`} onChange={(e) => { held.current = true; setMoved(true); show(+e.target.value); }} />
    </div>
  );
}
