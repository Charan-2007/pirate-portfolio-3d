import { useEffect, useState } from 'react';
import {
  TUNE_FIELDS,
  getTune,
  getTuneJson,
  getTuneValue,
  resetTune,
  setTuneValue,
  subscribeTune,
} from '../data/tuneConfig';

export default function TunePanel() {
  const [open, setOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('tune') === '1';
  });
  const [tune, setTune] = useState(() => getTune());
  const [copied, setCopied] = useState(false);

  useEffect(() => subscribeTune((next) => setTune(next)), []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.shiftKey && (e.key === 'T' || e.key === 't')) {
        const tag = e.target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getTuneJson());
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <aside
      data-testid="tune-panel"
      aria-label="DEV tuning panel"
      className="no-nav fixed right-3 top-16 z-50 max-h-[calc(100svh-140px)] w-[290px] overflow-y-auto rounded-xl border border-white/15 bg-[#101116]/[0.96] p-3 text-xs text-[#EDEDED]"
    >
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/10 pb-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">
          Tune (DEV)
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded border border-white/15 px-2 py-0.5 font-mono text-[10px] text-muted hover:text-white"
        >
          Close
        </button>
      </div>

      <div className="space-y-2.5">
        {TUNE_FIELDS.map((f) => {
          const val = getTuneValue(tune, f.path);
          return (
            <label key={f.path} className="block">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-muted">{f.label}</span>
                <input
                  type="number"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={val}
                  onChange={(e) => setTuneValue(f.path, e.target.value)}
                  className="w-16 rounded border border-white/15 bg-black/50 px-1.5 py-0.5 text-right font-mono text-[10px] text-white"
                />
              </div>
              <input
                type="range"
                min={f.min}
                max={f.max}
                step={f.step}
                value={val}
                onChange={(e) => setTuneValue(f.path, e.target.value)}
                className="h-1.5 w-full cursor-pointer accent-[#7C5CFF]"
              />
            </label>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-2">
        <button
          type="button"
          onClick={resetTune}
          className="flex-1 rounded border border-white/15 bg-white/5 px-2 py-1 font-mono text-[10px] hover:bg-white/10"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="flex-1 rounded border border-accent/60 bg-accent/20 px-2 py-1 font-mono text-[10px] text-white hover:bg-accent/35"
        >
          {copied ? 'Copied!' : 'Copy JSON'}
        </button>
      </div>
    </aside>
  );
}
