import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Github,
  Linkedin,
  Mail,
} from 'lucide-react';
import { CHAPTER_CONTENT } from '../data/content';
import { ISLANDS } from '../data/world';
import { LINKS } from '../data/links';
import { useChapter } from '../lib/ChapterContext';

export default function ChapterCard() {
  const { settled, next } = useChapter();
  const prefersReducedMotion = useReducedMotion();

  const island = ISLANDS[settled] ?? ISLANDS[0];
  const chapterId = island.id;

  const initialMotion = prefersReducedMotion
    ? { opacity: 0 }
    : { opacity: 0, y: 16 };
  const animateMotion = prefersReducedMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0 };
  const exitMotion = prefersReducedMotion
    ? { opacity: 0 }
    : { opacity: 0, y: -12 };

  return (
    <aside
      aria-live="polite"
      aria-label={`Chapter: ${island.label}`}
      className="pointer-events-none fixed inset-x-4 bottom-[86px] z-10 flex justify-center md:inset-x-auto md:bottom-auto md:right-8 md:top-1/2 md:-translate-y-1/2 lg:right-14"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={settled}
          initial={initialMotion}
          animate={animateMotion}
          exit={exitMotion}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="no-nav pointer-events-auto max-h-[45svh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-border bg-[#111111]/85 p-6 backdrop-blur-xl md:max-h-[calc(100svh-180px)] md:p-7"
        >
          <span className="sr-only">{island.label}</span>

          {chapterId === 'hero' && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                {CHAPTER_CONTENT.hero.label}
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-text sm:text-4xl">
                {CHAPTER_CONTENT.hero.name.split('').map((char, idx) => (
                  <span
                    key={idx}
                    data-i={idx}
                    className="letter inline-block"
                  >
                    {char === ' ' ? '\u00A0' : char}
                  </span>
                ))}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                {CHAPTER_CONTENT.hero.line}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={next}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-accent bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <span>{CHAPTER_CONTENT.hero.primaryCta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a
                  href={LINKS.resume}
                  download
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <Download className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>{CHAPTER_CONTENT.hero.secondaryCta}</span>
                </a>
              </div>
            </div>
          )}

          {chapterId === 'about' && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                02 / About
              </p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                {CHAPTER_CONTENT.about.heading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                {CHAPTER_CONTENT.about.body}
              </p>
              <button
                type="button"
                onClick={next}
                className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                <span>{CHAPTER_CONTENT.about.nextLabel}</span>
                <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
              </button>
            </div>
          )}

          {chapterId === 'stack' && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                03 / Stack
              </p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                {CHAPTER_CONTENT.stack.heading}
              </h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {CHAPTER_CONTENT.stack.chips.map((chip) => (
                  <span
                    key={chip}
                    className="rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-xs text-text"
                  >
                    {chip}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={next}
                className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                <span>{CHAPTER_CONTENT.stack.nextLabel}</span>
                <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
              </button>
            </div>
          )}

          {chapterId === 'projects' && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                04 / Projects
              </p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                {CHAPTER_CONTENT.projects.heading}
              </h2>
              <ul className="mt-4 divide-y divide-border border-y border-border">
                {CHAPTER_CONTENT.projects.items.map((item) => (
                  <li
                    key={item.num}
                    className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
                  >
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-xs text-muted">
                        {item.num}
                      </span>
                      <span className="font-medium text-text">{item.title}</span>
                    </div>
                    {item.note && (
                      <span className="font-mono text-xs text-muted">
                        {item.note}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={next}
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                <span>{CHAPTER_CONTENT.projects.nextLabel}</span>
                <ArrowRight className="h-4 w-4 text-accent" aria-hidden="true" />
              </button>
            </div>
          )}

          {chapterId === 'contact' && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                05 / Contact
              </p>
              <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
                {CHAPTER_CONTENT.contact.heading}
              </h2>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <a
                  href={LINKS.email}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <Mail className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>{CHAPTER_CONTENT.contact.emailLabel}</span>
                </a>
                <a
                  href={LINKS.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <Github className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>{CHAPTER_CONTENT.contact.githubLabel}</span>
                  <ExternalLink className="h-3 w-3 text-muted" aria-hidden="true" />
                </a>
                <a
                  href={LINKS.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <Linkedin className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>{CHAPTER_CONTENT.contact.linkedinLabel}</span>
                  <ExternalLink className="h-3 w-3 text-muted" aria-hidden="true" />
                </a>
                <a
                  href={LINKS.resume}
                  download
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-accent bg-accent px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{CHAPTER_CONTENT.contact.resumeLabel}</span>
                </a>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </aside>
  );
}
