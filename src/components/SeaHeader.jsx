import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ExternalLink, FolderOpen } from 'lucide-react';
import { CHAPTER_META } from '../data/chapters';
import { LINKS } from '../data/links';
import { PROFILE } from '../data/profile';
import { useWorldStore } from '../lib/worldStore';

export default function SeaHeader() {
  const chapterIdx = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const locked = useWorldStore((s) => s.locked);
  const prefersReducedMotion = useReducedMotion();

  const chapter = CHAPTER_META[chapterIdx] ?? CHAPTER_META[0];
  const visible = chapter.type === 'sea' && !locked && target === chapterIdx;
  const emailDisplay = LINKS.email.replace(/^mailto:/i, '');

  const initialMotion = prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 };
  const animateMotion = prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 };

  return (
    <div className="pointer-events-none fixed inset-x-4 top-[74px] z-10 flex justify-center sm:top-[82px]">
      <AnimatePresence mode="wait" initial={false}>
        {visible && (
          <motion.header
            key={chapter.id}
            data-testid="sea-header"
            initial={initialMotion}
            animate={animateMotion}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex max-w-md flex-col items-center text-center"
          >
            <p
              className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/80"
              style={{ textShadow: '0 1px 8px rgba(8, 22, 42, 0.55)' }}
            >
              0{chapterIdx + 1} / {chapter.label}
            </p>
            <h2
              className="mt-0.5 text-2xl font-semibold tracking-tight text-white sm:text-3xl"
              style={{ textShadow: '0 2px 12px rgba(8, 22, 42, 0.5)' }}
            >
              {chapter.label}
            </h2>
            {chapter.hint && (
              <p
                data-testid="sea-hint"
                className="mt-1 text-xs text-white/90 sm:text-sm"
                style={{ textShadow: '0 1px 8px rgba(8, 22, 42, 0.55)' }}
              >
                {chapter.hint}
              </p>
            )}
            {chapter.id === 'certificates' && PROFILE.certificatesFolder && (
              <a
                href={PROFILE.certificatesFolder}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open all certificates Drive folder"
                className="no-nav pointer-events-auto mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#111111]/[0.9] px-3 py-1 font-mono text-[11px] text-text transition-colors hover:border-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <FolderOpen className="h-3 w-3 text-accent" aria-hidden="true" />
                <span>All certificates</span>
                <ExternalLink className="h-3 w-3 text-muted" aria-hidden="true" />
              </a>
            )}
            {chapter.id === 'contact' && (
              <a
                href={LINKS.email}
                aria-label={`Email ${emailDisplay}`}
                className="no-nav pointer-events-auto mt-1.5 inline-flex items-center rounded-full border border-white/15 bg-[#111111]/[0.9] px-3 py-1 font-mono text-[11px] text-text transition-colors hover:border-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {emailDisplay}
              </a>
            )}
          </motion.header>
        )}
      </AnimatePresence>
    </div>
  );
}
