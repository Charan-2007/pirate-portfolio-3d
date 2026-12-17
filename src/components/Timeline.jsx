import { motion, useReducedMotion } from 'framer-motion';
import { CHAPTERS } from '../data/world';
import { useChapter } from '../lib/ChapterContext';

export default function Timeline() {
  const { target, goTo } = useChapter();
  const prefersReducedMotion = useReducedMotion();

  const progressRatio = CHAPTERS.length > 1 ? target / (CHAPTERS.length - 1) : 0;

  return (
    <nav
      data-testid="timeline"
      aria-label="Chapter timeline"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-10 px-4 pt-2 sm:px-10 md:px-16"
    >
      <div className="pointer-events-auto relative mx-auto max-w-3xl">
        <div className="relative flex items-center justify-between">
          {/* Base 1px track */}
          <div
            aria-hidden="true"
            className="absolute left-3 right-3 top-[9px] h-px bg-white/15"
          />
          {/* Accent progress fill */}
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

          {CHAPTERS.map((chapter, index) => {
            const isActive = target === index;
            const isPast = index < target;

            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => goTo(index)}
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
                        : 'border-white/35 bg-[#0B1F3A] group-hover:border-white/70'
                  }`}
                />
                <span
                  className={`font-mono text-[10px] tracking-wide transition-colors sm:text-[11px] ${
                    isActive
                      ? 'block text-text'
                      : 'hidden text-muted group-hover:text-text sm:block'
                  }`}
                >
                  <span className="sm:hidden">{chapter.shortLabel}</span>
                  <span className="hidden sm:inline">{chapter.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
