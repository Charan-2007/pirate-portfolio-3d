import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Download, ExternalLink, Github } from 'lucide-react';
import { CHAPTER_CONTENT } from '../data/content';
import { CHAPTERS } from '../data/world';
import { LINKS } from '../data/links';
import { useChapter } from '../lib/ChapterContext';

export default function ChapterCard() {
  const { settled, target, locked, next } = useChapter();
  const prefersReducedMotion = useReducedMotion();

  const chapter = CHAPTERS[settled] ?? CHAPTERS[0];
  const isIsland = chapter.type === 'island';
  const showCard = isIsland && !locked && target === settled;
  const chapterId = chapter.id;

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
    <aside
      aria-live="polite"
      aria-label={`Chapter: ${chapter.label}`}
      className="pointer-events-none fixed inset-x-4 bottom-[86px] z-10 flex justify-center md:inset-x-auto md:bottom-auto md:right-8 md:top-1/2 md:-translate-y-1/2 lg:right-14"
    >
      <AnimatePresence mode="wait" initial={false}>
        {showCard && (
          <motion.div
            key={settled}
            data-testid="card"
            initial={initialMotion}
            animate={animateMotion}
            exit={exitMotion}
            transition={{
              duration: locked ? 0.15 : 0.25,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="no-nav pointer-events-auto max-h-[45svh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-border bg-[#111111]/[0.94] p-5 md:max-h-[calc(100svh-180px)] md:p-6"
          >
            <span className="sr-only">{chapter.label}</span>

            {chapterId === 'hi' && (
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted sm:text-[11px]">
                  {CHAPTER_CONTENT.hi.label}
                </p>
                <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5">
                  <h1 className="text-3xl font-semibold tracking-tight text-text sm:text-4xl">
                    {CHAPTER_CONTENT.hi.name.split('').map((char, idx) => (
                      <span
                        key={idx}
                        data-i={idx}
                        className="letter inline-block"
                      >
                        {char === ' ' ? '\u00A0' : char}
                      </span>
                    ))}
                  </h1>
                  <span className="font-mono text-xs text-accent">
                    ({CHAPTER_CONTENT.hi.nickname})
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] text-muted/80">
                  {CHAPTER_CONTENT.hi.location}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                  {CHAPTER_CONTENT.hi.line}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={next}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-accent bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90 ${focusRing}`}
                  >
                    <span>{CHAPTER_CONTENT.hi.primaryCta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <a
                    href={LINKS.resume}
                    download
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] ${focusRing}`}
                  >
                    <Download
                      className="h-4 w-4 text-muted"
                      aria-hidden="true"
                    />
                    <span>{CHAPTER_CONTENT.hi.secondaryCta}</span>
                  </a>
                </div>
              </div>
            )}

            {chapterId === 'about' && (
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                  02 / About
                </p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-text sm:text-2xl">
                  {CHAPTER_CONTENT.about.education.degree}
                </h2>
                <p className="mt-1 text-xs text-muted sm:text-sm">
                  {CHAPTER_CONTENT.about.education.institute} ·{' '}
                  {CHAPTER_CONTENT.about.education.years}
                </p>
                <p className="mt-1 font-mono text-xs text-text/90">
                  CGPA {CHAPTER_CONTENT.about.education.cgpa} · 12th{' '}
                  {CHAPTER_CONTENT.about.education.intermediate}
                </p>

                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {CHAPTER_CONTENT.about.education.coursework.map((course) => (
                    <span
                      key={course}
                      className="rounded-md border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-muted"
                    >
                      {course}
                    </span>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-border bg-surface/80 p-2.5">
                    <p className="font-mono text-base font-semibold text-text">
                      {CHAPTER_CONTENT.about.competitive.problemsSolved}
                    </p>
                    <p className="text-[11px] text-muted">Problems solved</p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface/80 p-2.5">
                    <p className="font-mono text-base font-semibold text-text">
                      {CHAPTER_CONTENT.about.competitive.ratedContests}
                    </p>
                    <p className="text-[11px] text-muted">Rated contests</p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface/80 p-2.5">
                    <p className="font-mono text-base font-semibold text-accent">
                      {CHAPTER_CONTENT.about.competitive.codechefMax}
                    </p>
                    <p className="text-[11px] text-muted">CodeChef max</p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface/80 p-2.5">
                    <p className="font-mono text-xs font-semibold text-text">
                      {CHAPTER_CONTENT.about.competitive.batchRanks}
                    </p>
                    <p className="text-[11px] text-muted">Batch ranks</p>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-muted">
                  <span className="font-medium text-text/90">Strengths:</span>{' '}
                  {CHAPTER_CONTENT.about.competitive.strengths.join(', ')}.
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {CHAPTER_CONTENT.about.aiWorkflowsNote}
                </p>

                <button
                  type="button"
                  onClick={next}
                  className={`mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] ${focusRing}`}
                >
                  <span>{CHAPTER_CONTENT.about.nextLabel}</span>
                  <ArrowRight
                    className="h-4 w-4 text-accent"
                    aria-hidden="true"
                  />
                </button>
              </div>
            )}

            {chapterId === 'projects' && (
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                  04 / Projects
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                  {CHAPTER_CONTENT.projects.heading}
                </h2>
                <ul className="mt-3 divide-y divide-border border-y border-border">
                  {CHAPTER_CONTENT.projects.items.map((item) => (
                    <li key={item.id} className="py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-mono text-[11px] text-muted">
                              {item.id}
                            </span>
                            <span className="text-sm font-semibold text-text">
                              {item.title}
                            </span>
                            {item.status && (
                              <span className="rounded border border-accent/40 bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] text-accent">
                                {item.status}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {item.tagline}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {item.stack.map((tech) => (
                              <span
                                key={tech}
                                className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted"
                              >
                                {tech}
                              </span>
                            ))}
                          </div>
                        </div>

                        {(item.github || item.live) && (
                          <div className="flex shrink-0 items-center gap-1">
                            {item.github && (
                              <a
                                href={item.github}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${item.title} GitHub`}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-muted transition-colors hover:border-white/25 hover:text-text ${focusRing}`}
                              >
                                <Github className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            )}
                            {item.live && (
                              <a
                                href={item.live}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${item.title} Live`}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-accent/50 bg-accent/20 text-text transition-colors hover:bg-accent/35 ${focusRing}`}
                              >
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={next}
                  className={`mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] ${focusRing}`}
                >
                  <span>{CHAPTER_CONTENT.projects.nextLabel}</span>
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
  );
}
