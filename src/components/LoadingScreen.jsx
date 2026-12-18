import { useEffect, useState } from 'react';
import { useProgress } from '@react-three/drei/core/Progress.js';
import { useReducedMotion } from 'framer-motion';
import { CHAPTER_CONTENT } from '../data/content';
import { useWorldStore } from '../lib/worldStore';

export default function LoadingScreen() {
  const ready = useWorldStore((s) => s.ready);
  const { active, progress } = useProgress();
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(true);

  const isDone = ready && (!active || progress >= 100);
  const pct = isDone ? 100 : Math.min(99, Math.max(8, Math.round(progress || 12)));

  useEffect(() => {
    if (!isDone) return undefined;
    const delay = prefersReducedMotion ? 10 : 320;
    const id = window.setTimeout(() => setMounted(false), delay);
    return () => window.clearTimeout(id);
  }, [isDone, prefersReducedMotion]);

  if (!mounted) return null;

  return (
    <div
      data-testid="loading-screen"
      aria-hidden={isDone ? 'true' : undefined}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0A0A0A] px-6 transition-opacity ${
        prefersReducedMotion ? 'duration-0' : 'duration-300'
      } ${isDone ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'}`}
    >
      <div className="flex w-full max-w-xs flex-col items-center text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Portfolio · 3D Ocean
        </p>
        <p className="mt-2 text-lg font-semibold tracking-tight text-text">
          {CHAPTER_CONTENT.hi.name}
        </p>

        <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            style={{ transform: `scaleX(${pct / 100})` }}
            className={`h-full origin-left bg-accent ${
              prefersReducedMotion ? '' : 'transition-transform duration-150 ease-out'
            }`}
          />
        </div>

        <p className="mt-2.5 font-mono text-[11px] text-muted">
          Setting sail · {pct}%
        </p>
      </div>
    </div>
  );
}
