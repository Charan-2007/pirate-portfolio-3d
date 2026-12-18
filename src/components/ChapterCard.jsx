import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Download } from 'lucide-react';
import ASSETS from '../data/assets.json';
import { CHAPTER_META } from '../data/chapters';
import { CHAPTER_CONTENT } from '../data/content';
import { useWorldStore } from '../lib/worldStore';

export default function ChapterCard() {
  const chapterIdx = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const locked = useWorldStore((s) => s.locked);
  const next = useWorldStore((s) => s.next);
  const prefersReducedMotion = useReducedMotion();

  const chapter = CHAPTER_META[chapterIdx] ?? CHAPTER_META[0];
  const isIsland = chapter.type === 'island';
  const showCard = isIsland && !locked && target === chapterIdx;
  const hasResume = Boolean(ASSETS.resume);

  const initialMotion = prefersReducedMotion
    ? { opacity: 0 }
    : { opacity: 0, y: 12 };
  const animateMotion = prefersReducedMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0 };
  const exitMotion = { opacity: 0 };

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

  return (
    <>
      {/* Editorial bottom-left title on desktop island stops */}
      <AnimatePresence mode="wait" initial={false}>
        {showCard && (
          <motion.div
            key={`title-${chapter.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            aria-hidden="true"
            className="pointer-events-none fixed bottom-[76px] left-6 z-10 hidden select-none md:block lg:left-10"
          >
            <p
              className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/80"
              style={{ textShadow: '0 1px 8px rgba(8, 22, 42, 0.55)' }}
            >
              0{chapterIdx + 1} / Chapter
            </p>
            <p
              className="text-3xl font-semibold tracking-tight text-white lg:text-4xl"
              style={{ textShadow: '0 2px 16px rgba(8, 22, 42, 0.5)' }}
            >
              {chapter.label}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <aside
        aria-live="polite"
        aria-label={`Chapter: ${chapter.label}`}
        className="pointer-events-none fixed inset-x-4 bottom-[84px] z-10 flex justify-center md:inset-x-auto md:bottom-auto md:right-8 md:top-1/2 md:-translate-y-1/2 lg:right-12"
      >
        <AnimatePresence mode="wait" initial={false}>
          {showCard && (
            <motion.div
              key={chapterIdx}
              data-testid="card"
              initial={initialMotion}
              animate={animateMotion}
              exit={exitMotion}
              transition={{
                duration: locked ? 0.15 : 0.25,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="no-nav pointer-events-auto max-h-[45svh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-border bg-[#111111]/[0.94] p-4 md:max-h-[calc(100svh-164px)] md:p-5"
            >
              <span className="sr-only">{chapter.label}</span>

              {chapter.id === 'hi' && (
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted sm:text-[11px]">
                    {CHAPTER_CONTENT.hi.label}
                  </p>
                  <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
                    <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl md:text-4xl">
                      {CHAPTER_CONTENT.hi.name}
                    </h1>
                    <span className="font-mono text-xs text-accent">
                      ({CHAPTER_CONTENT.hi.nickname})
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-muted/90">
                    {CHAPTER_CONTENT.hi.location}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted sm:text-[15px]">
                    {CHAPTER_CONTENT.hi.line}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={next}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-accent bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90 ${focusRing}`}
                    >
                      <span>{CHAPTER_CONTENT.hi.primaryCta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {hasResume && (
                      <a
                        href={ASSETS.resume}
                        download
                        className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] ${focusRing}`}
                      >
                        <Download
                          className="h-4 w-4 text-muted"
                          aria-hidden="true"
                        />
                        <span>{CHAPTER_CONTENT.hi.secondaryCta}</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {chapter.id === 'about' && (
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                    02 / About
                  </p>
                  <h2 className="mt-1.5 text-lg font-semibold leading-snug tracking-tight text-text sm:text-xl">
                    {CHAPTER_CONTENT.about.education.degree}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {CHAPTER_CONTENT.about.education.institute} ·{' '}
                    {CHAPTER_CONTENT.about.education.years}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-text/90">
                    CGPA {CHAPTER_CONTENT.about.education.cgpa} · 12th{' '}
                    {CHAPTER_CONTENT.about.education.intermediate}
                  </p>

                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {CHAPTER_CONTENT.about.education.coursework.map((course) => (
                      <span
                        key={course}
                        className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted"
                      >
                        {course}
                      </span>
                    ))}
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                    <div className="rounded-lg border border-border bg-surface/90 px-2.5 py-1.5">
                      <p className="font-mono text-sm font-semibold text-text">
                        {CHAPTER_CONTENT.about.competitive.problemsSolved}
                      </p>
                      <p className="text-[10px] text-muted">Problems solved</p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface/90 px-2.5 py-1.5">
                      <p className="font-mono text-sm font-semibold text-text">
                        {CHAPTER_CONTENT.about.competitive.ratedContests}
                      </p>
                      <p className="text-[10px] text-muted">Rated contests</p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface/90 px-2.5 py-1.5">
                      <p className="font-mono text-sm font-semibold text-accent">
                        {CHAPTER_CONTENT.about.competitive.codechefMax}
                      </p>
                      <p className="text-[10px] text-muted">CodeChef max</p>
                    </div>
                    <div className="rounded-lg border border-border bg-surface/90 px-2.5 py-1.5">
                      <p className="font-mono text-xs font-semibold text-text">
                        {CHAPTER_CONTENT.about.competitive.batchRanks}
                      </p>
                      <p className="text-[10px] text-muted">Batch ranks</p>
                    </div>
                  </div>

                  <p className="mt-2.5 text-[11px] leading-snug text-muted">
                    <span className="font-medium text-text/90">Strengths:</span>{' '}
                    {CHAPTER_CONTENT.about.competitive.strengths.join(', ')}.
                  </p>
                  <p className="mt-1.5 text-[11px] leading-snug text-muted">
                    {CHAPTER_CONTENT.about.aiWorkflowsNote}
                  </p>

                  <button
                    type="button"
                    onClick={next}
                    className={`mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] sm:text-sm ${focusRing}`}
                  >
                    <span>{CHAPTER_CONTENT.about.nextLabel}</span>
                    <ArrowRight
                      className="h-4 w-4 text-accent"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </aside>
    </>
  );
}
