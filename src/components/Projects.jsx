import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { PROJECTS } from '../data/projects';
import { useReveal } from '../lib/useReveal';
import ProjectDrawer from './ProjectDrawer';

const PREVIEW_WIDTH = 280;
const PREVIEW_HEIGHT = 180;
const POINTER_OFFSET = 24;
const LERP_FACTOR = 0.12;
const VIEWPORT_PADDING = 16;

function clampPosition(x, y) {
  const maxX = Math.max(VIEWPORT_PADDING, window.innerWidth - PREVIEW_WIDTH - VIEWPORT_PADDING);
  const maxY = Math.max(VIEWPORT_PADDING, window.innerHeight - PREVIEW_HEIGHT - VIEWPORT_PADDING);
  return {
    x: Math.min(Math.max(VIEWPORT_PADDING, x), maxX),
    y: Math.min(Math.max(VIEWPORT_PADDING, y), maxY),
  };
}

export default function Projects() {
  const sectionRef = useRef(null);
  const previewRef = useRef(null);
  const targetPosRef = useRef({ x: 0, y: 0 });
  const currentPosRef = useRef({ x: 0, y: 0 });
  const rafIdRef = useRef(null);

  const [canHover, setCanHover] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(null);

  const prefersReducedMotion = useReducedMotion();

  useReveal(sectionRef, '.projects-reveal');

  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => {
      const matches = mq.matches;
      setCanHover(matches);
      if (!matches) {
        setHoveredId(null);
      }
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!canHover || hoveredId === null) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return undefined;
    }

    if (prefersReducedMotion) {
      if (previewRef.current) {
        const { x, y } = targetPosRef.current;
        previewRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }
      return undefined;
    }

    const tick = () => {
      const target = targetPosRef.current;
      const current = currentPosRef.current;

      current.x += (target.x - current.x) * LERP_FACTOR;
      current.y += (target.y - current.y) * LERP_FACTOR;

      if (previewRef.current) {
        previewRef.current.style.transform = `translate3d(${current.x}px, ${current.y}px, 0)`;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [canHover, hoveredId, prefersReducedMotion]);

  const handleRowPointerEnter = (projectId, event) => {
    if (!canHover) return;
    const clamped = clampPosition(
      event.clientX + POINTER_OFFSET,
      event.clientY + POINTER_OFFSET
    );
    targetPosRef.current = clamped;
    if (hoveredId === null) {
      currentPosRef.current = { ...clamped };
    }
    setHoveredId(projectId);
  };

  const handleListPointerMove = (event) => {
    if (!canHover || hoveredId === null) return;
    const clamped = clampPosition(
      event.clientX + POINTER_OFFSET,
      event.clientY + POINTER_OFFSET
    );
    targetPosRef.current = clamped;
    if (prefersReducedMotion && previewRef.current) {
      previewRef.current.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
    }
  };

  const handleListPointerLeave = () => {
    setHoveredId(null);
  };

  const handleCloseDrawer = useCallback(() => {
    setSelectedIndex(null);
  }, []);

  const handlePrevProject = useCallback(() => {
    setSelectedIndex((prev) =>
      prev === null ? 0 : (prev - 1 + PROJECTS.length) % PROJECTS.length
    );
  }, []);

  const handleNextProject = useCallback(() => {
    setSelectedIndex((prev) =>
      prev === null ? 0 : (prev + 1) % PROJECTS.length
    );
  }, []);

  const hoveredProject =
    canHover && hoveredId
      ? PROJECTS.find((item) => item.id === hoveredId) ?? null
      : null;

  const selectedProject =
    selectedIndex !== null ? PROJECTS[selectedIndex] ?? null : null;

  return (
    <section
      id="projects"
      ref={sectionRef}
      aria-label="Projects"
      className="snap-section relative flex items-center border-t border-border px-6 py-24 sm:px-10 md:px-16 lg:px-24"
    >
      <div className="mx-auto w-full max-w-5xl pb-20">
        <p className="projects-reveal mb-3 font-mono text-xs uppercase tracking-[0.18em] text-muted">
          SELECTED WORK
        </p>
        <h2 className="projects-reveal text-3xl font-semibold tracking-tight text-text sm:text-4xl lg:text-5xl">
          Projects
        </h2>

        <div
          onPointerMove={handleListPointerMove}
          onPointerLeave={handleListPointerLeave}
          className="projects-reveal mt-10 divide-y divide-border border-y border-border"
        >
          {PROJECTS.map((project, index) => {
            const isDimmed = canHover && hoveredId !== null && hoveredId !== project.id;

            return (
              <button
                key={project.id}
                type="button"
                onClick={() => setSelectedIndex(index)}
                onPointerEnter={(event) => handleRowPointerEnter(project.id, event)}
                aria-label={`Open details for ${project.title}`}
                className={`group flex w-full items-center justify-between gap-4 py-5 text-left transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:py-6 ${
                  isDimmed ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <div className="flex min-w-0 items-baseline gap-4 sm:gap-6">
                  <span className="shrink-0 font-mono text-xs text-muted sm:text-sm">
                    {project.id}
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-xl font-semibold tracking-tight text-text transition-colors group-hover:text-accent sm:text-2xl lg:text-3xl">
                      {project.title}
                    </span>
                    {!canHover && (
                      <span className="mt-1 block text-xs leading-relaxed text-muted sm:text-sm">
                        {project.tagline}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <div className="hidden items-center gap-2 md:flex">
                    {project.stack.map((tech) => (
                      <span
                        key={tech}
                        className="rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-xs text-muted"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                  <ArrowUpRight
                    className="h-5 w-5 shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-text"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {hoveredProject && (
          <motion.div
            ref={previewRef}
            key="project-hover-preview"
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.2 }}
            style={{
              width: `${PREVIEW_WIDTH}px`,
              transform: `translate3d(${currentPosRef.current.x}px, ${currentPosRef.current.y}px, 0)`,
            }}
            className="pointer-events-none fixed left-0 top-0 z-30 hidden overflow-hidden rounded-xl border border-border bg-surface/95 p-3 backdrop-blur-md md:block"
          >
            <div
              className="h-28 w-full rounded-lg border border-border"
              style={{ background: hoveredProject.gradient }}
            />
            <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-text">
              {hoveredProject.tagline}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <ProjectDrawer
        project={selectedProject}
        onClose={handleCloseDrawer}
        onPrev={handlePrevProject}
        onNext={handleNextProject}
      />
    </section>
  );
}
