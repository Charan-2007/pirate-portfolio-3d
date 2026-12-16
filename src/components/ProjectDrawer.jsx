import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Github,
  X,
} from 'lucide-react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export default function ProjectDrawer({ project, onClose, onPrev, onNext }) {
  const prefersReducedMotion = useReducedMotion();
  const [isDesktop, setIsDesktop] = useState(false);
  const panelRef = useRef(null);
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!project) return undefined;

    previousFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.dataset.drawer = 'open';

    const rafFocus = requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(rafFocus);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      delete document.body.dataset.drawer;
      const toRestore = previousFocusRef.current;
      if (toRestore && typeof toRestore.focus === 'function') {
        toRestore.focus();
      }
    };
  }, [project, onClose]);

  const hasGithub = project && project.github && project.github !== '#';
  const hasLive = project && project.live && project.live !== '#';

  const panelInitial = prefersReducedMotion
    ? { opacity: 0 }
    : isDesktop
      ? { x: '100%', opacity: 0.6 }
      : { y: '100%', opacity: 0.6 };

  const panelAnimate = prefersReducedMotion
    ? { opacity: 1 }
    : { x: 0, y: 0, opacity: 1 };

  const panelExit = prefersReducedMotion
    ? { opacity: 0 }
    : isDesktop
      ? { x: '100%', opacity: 0 }
      : { y: '100%', opacity: 0 };

  const panelTransition = prefersReducedMotion
    ? { duration: 0.15 }
    : { type: 'spring', stiffness: 320, damping: 32 };

  return (
    <AnimatePresence>
      {project && (
        <div className="fixed inset-0 z-50 flex items-end justify-end md:items-stretch">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.12 : 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-project-title"
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            transition={panelTransition}
            className="relative z-10 flex max-h-[85svh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-white/5 backdrop-blur-xl md:h-full md:max-h-none md:w-[480px] md:rounded-none md:border-y-0 md:border-l md:border-r-0"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <span className="font-mono text-xs tracking-widest text-muted">
                PROJECT {project.id}
              </span>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close project details"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface/80 text-muted transition-colors hover:border-white/20 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6">
              <div
                aria-hidden="true"
                className="mb-6 h-36 w-full rounded-xl border border-border"
                style={{ background: project.gradient }}
              />

              <h3
                id="drawer-project-title"
                className="text-2xl font-semibold tracking-tight text-text sm:text-3xl"
              >
                {project.title}
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">
                {project.tagline}
              </p>

              <div className="mt-6 border-t border-border pt-6">
                <h4 className="font-mono text-xs uppercase tracking-[0.16em] text-muted">
                  Problem
                </h4>
                <p className="mt-2.5 text-sm leading-relaxed text-text/90">
                  {project.problem}
                </p>
              </div>

              <div className="mt-6 border-t border-border pt-6">
                <h4 className="font-mono text-xs uppercase tracking-[0.16em] text-muted">
                  Architecture highlights
                </h4>
                <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-text/90">
                  {project.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 border-t border-border pt-6">
                <h4 className="font-mono text-xs uppercase tracking-[0.16em] text-muted">
                  Stack
                </h4>
                <div className="mt-3 flex flex-wrap gap-2">
                  {project.stack.map((tech) => (
                    <span
                      key={tech}
                      className="rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-xs text-text"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>

              {(hasGithub || hasLive) && (
                <div className="mt-6 flex flex-wrap gap-3 border-t border-border pt-6">
                  {hasGithub && (
                    <a
                      href={project.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5 text-xs font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                    >
                      <Github className="h-4 w-4" aria-hidden="true" />
                      <span>GitHub</span>
                    </a>
                  )}
                  {hasLive && (
                    <a
                      href={project.live}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg border border-accent bg-accent px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>Live</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-border px-6 py-4">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous project"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next project"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
