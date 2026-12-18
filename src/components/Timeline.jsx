import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { CHAPTER_META } from '../data/chapters';
import { useWorldStore } from '../lib/worldStore';

export default function Timeline() {
  const target = useWorldStore((s) => s.target);
  const goTo = useWorldStore((s) => s.goTo);
  const next = useWorldStore((s) => s.next);
  const prev = useWorldStore((s) => s.prev);
  const prefersReducedMotion = useReducedMotion();

  const progressRatio =
    CHAPTER_META.length > 1 ? target / (CHAPTER_META.length - 1) : 0;

  return (
    <nav
      data-testid="timeline"
      aria-label="Chapter timeline"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pt-2 sm:px-10 md:px-16"
    >
      <div className="pointer-events-auto relative mx-auto flex max-w-3xl items-center gap-2">
        <button
          type="button"
          onClick={prev}
          disabled={target <= 0}
          aria-label="Previous chapter"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-[#111111]/[0.9] text-text disabled:opacity-35 sm:hidden"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="relative flex flex-1 items-center justify-between">
          <div
            aria-hidden="true"
            className="absolute left-3 right-3 top-[9px] h-px bg-white/25"
          />
          <motion.div
            aria-hidden="true"
            initial={false}
            animate={{ scaleX: progressRatio }}
            transition={
              prefersReducedMotion
                ? { duration: 0.01 }
                : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
            }
            className="absolute left-3 right-3 top-[9px] h-px origin-left bg-accent"
          />

          {CHAPTER_META.map((chapter, index) => {
            const isActive = target === index;
            const isPast = index < target;

            return (
              <button
                key={chapter.id}
                type="button"
                data-stop={index}
                onClick={() => goTo(index, { force: true })}
                aria-label={`Go to ${chapter.label}`}
                aria-current={isActive ? 'step' : undefined}
                className="group relative z-10 flex flex-col items-center gap-1.5 rounded-md px-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                <span
                  aria-hidden="true"
                  className={`block h-2.5 w-2.5 rounded-full border transition-transform duration-200 ${
                    isActive
                      ? 'scale-125 border-accent bg-accent'
                      : isPast
                        ? 'border-accent bg-accent/60'
                        : 'border-white/40 bg-[#0E4C7A] group-hover:border-white/80'
                  }`}
                />
                <span
                  className={`font-mono text-[10px] tracking-wide transition-colors sm:text-[11px] ${
                    isActive
                      ? 'block text-white'
                      : 'hidden text-white/70 group-hover:text-white sm:block'
                  }`}
                >
                  <span className="sm:hidden">{chapter.shortLabel}</span>
                  <span className="hidden sm:inline">{chapter.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={next}
          disabled={target >= CHAPTER_META.length - 1}
          aria-label="Next chapter"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-[#111111]/[0.9] text-text disabled:opacity-35 sm:hidden"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
