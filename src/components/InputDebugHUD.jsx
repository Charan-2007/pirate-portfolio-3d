import { useEffect, useState } from 'react';
import { worldMotion } from '../lib/worldStore';

export default function InputDebugHUD() {
  const [enabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('debug') === 'input';
  });
  const [events, setEvents] = useState([]);

  useEffect(() => {
    if (!enabled) return undefined;
    const sync = () => {
      setEvents([...(worldMotion.debugWheelLog || [])]);
    };
    sync();
    const id = setInterval(sync, 120);
    return () => clearInterval(id);
  }, [enabled]);

  if (!enabled) return null;

  return (
    <aside
      data-testid="input-debug-hud"
      aria-label="Input debug HUD"
      className="pointer-events-none fixed left-3 top-[66px] z-50 w-[340px] max-w-[calc(100vw-24px)] rounded-lg border border-white/20 bg-[#0A0D12]/[0.92] p-2.5 font-mono text-[10px] leading-snug text-white shadow-lg"
    >
      <div className="mb-1.5 flex items-center justify-between border-b border-white/15 pb-1 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
        <span>Wheel Input Log (last 8)</span>
        <span className="text-white/60">?debug=input</span>
      </div>
      {events.length === 0 ? (
        <p className="text-white/50">No wheel events yet.</p>
      ) : (
        <ul className="space-y-1">
          {events.map((ev, i) => (
            <li
              key={`${ev.time}-${i}`}
              className={`rounded px-1.5 py-0.5 ${
                ev.handled ? 'bg-emerald-500/15 text-emerald-200' : 'bg-amber-500/15 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span>
                  {ev.time}ms · dy={ev.deltaY}
                </span>
                <span className="font-semibold uppercase">
                  {ev.handled ? 'handled' : 'ignored'}
                </span>
              </div>
              <div className="truncate text-[9px] text-white/75">
                {ev.target} — {ev.reason}
              </div>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
