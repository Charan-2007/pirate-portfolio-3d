import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Github,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import ASSETS from '../data/assets.json';
import { PROFILE } from '../data/profile';
import { drawProjectPreviewToCanvas } from '../lib/texturesProject';
import { useWorldStore, worldMotion } from '../lib/worldStore';

function ProjectThumbnailCanvas({ project, index, assetUrl }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    drawProjectPreviewToCanvas(cvs, project, index, null);
    if (assetUrl && typeof Image !== 'undefined') {
      const img = new Image();
      img.onload = () => drawProjectPreviewToCanvas(cvs, project, index, img);
      img.src = assetUrl;
    }
  }, [project, index, assetUrl]);

  return (
    <canvas
      ref={canvasRef}
      width={768}
      height={480}
      aria-label={`${project.title} preview`}
      className="h-auto w-full rounded-xl border border-white/10 bg-[#0C0D13]"
    />
  );
}

export default function ProjectsUI() {
  const chapterIdx = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const locked = useWorldStore((s) => s.locked);
  const carouselIndex = useWorldStore((s) => s.carouselIndex);
  const setCarouselIndex = useWorldStore((s) => s.setCarouselIndex);
  const selectedProjectId = useWorldStore((s) => s.selectedProjectId);
  const setSelectedProjectId = useWorldStore((s) => s.setSelectedProjectId);
  const goTo = useWorldStore((s) => s.goTo);
  const prefersReducedMotion = useReducedMotion();

  const [hoveredListIdx, setHoveredListIdx] = useState(null);
  const viewTagRef = useRef(null);

  const visible = chapterIdx === 3 && target === 3 && !locked;
  const projects = PROFILE.projects;
  const selectedIdx = projects.findIndex((p) => p.id === selectedProjectId);
  const selectedProject = selectedIdx >= 0 ? projects[selectedIdx] : null;

  useEffect(() => {
    if (!visible) {
      setHoveredListIdx(null);
      return undefined;
    }

    const handleMove = (e) => {
      const tag = viewTagRef.current;
      if (!tag) return;
      const hoveredId = worldMotion.carousel?.hoveredProjectId;
      if (hoveredId && !selectedProjectId) {
        tag.style.opacity = '1';
        tag.style.transform = `translate3d(${Math.round(e.clientX + 16)}px, ${Math.round(e.clientY + 16)}px, 0)`;
      } else {
        tag.style.opacity = '0';
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handleMove);
    };
  }, [visible, selectedProjectId]);

  useEffect(() => {
    if (!selectedProject) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedProjectId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedProject, setSelectedProjectId]);

  if (!visible) return null;

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

  return (
    <>
      {/* Desktop [VIEW] tag near OS cursor (keeps native OS cursor visible) */}
      <div
        ref={viewTagRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none fixed left-0 top-0 z-30 hidden rounded border border-white/25 bg-[#111111]/[0.96] px-2 py-0.5 font-mono text-[10px] tracking-[0.18em] text-white transition-opacity duration-150 md:block"
      >
        [VIEW]
      </div>

      {/* Bottom-left numbered index (01-07) expanding on hover/active */}
      <nav
        data-testid="projects-list"
        data-wheel-allow="true"
        aria-label="Projects directory"
        className="no-nav fixed inset-x-4 bottom-[74px] z-20 flex items-center gap-1.5 overflow-x-auto pb-1 sm:inset-x-auto sm:bottom-[76px] sm:left-6 sm:flex-col sm:items-start sm:gap-1 sm:overflow-visible sm:pb-0 lg:left-10"
      >
        {projects.map((p, idx) => {
          const isCurrent = carouselIndex === idx;
          const isExpanded =
            isCurrent || hoveredListIdx === idx;
          return (
            <button
              key={p.id}
              type="button"
              data-project-row={p.id}
              onMouseEnter={() => {
                setHoveredListIdx(idx);
                setCarouselIndex(idx);
              }}
              onMouseLeave={() => setHoveredListIdx(null)}
              onFocus={() => setCarouselIndex(idx)}
              onClick={() => {
                setCarouselIndex(idx);
                setSelectedProjectId(p.id);
              }}
              aria-current={isCurrent ? 'true' : undefined}
              className={`group flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-all duration-200 ${
                isExpanded
                  ? 'border-accent/60 bg-[#141520]/[0.95] text-white sm:px-3.5 sm:py-2'
                  : 'border-border bg-[#111111]/[0.88] text-muted hover:border-white/20 hover:text-text'
              } ${focusRing}`}
            >
              <span
                className={`font-mono text-[10px] ${
                  isCurrent ? 'text-accent' : 'text-muted'
                }`}
              >
                {p.id}
              </span>
              <span className="whitespace-nowrap text-xs font-medium tracking-tight sm:text-[13px]">
                {p.title}
              </span>
              {isExpanded && (
                <span className="hidden font-mono text-[10px] text-white/60 sm:inline">
                  · {p.status || p.stack.slice(0, 2).join(', ')}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Always-visible chapter navigation pills in Projects */}
      <div
        data-wheel-allow="true"
        className="no-nav fixed left-1/2 top-[128px] z-20 flex -translate-x-1/2 items-center gap-2 sm:top-[142px]"
      >
        <button
          type="button"
          data-testid="projects-prev-pill"
          onClick={() => goTo(2)}
          className={`inline-flex min-h-[30px] items-center rounded-full border border-white/15 bg-[#111111]/[0.9] px-3 py-1 font-mono text-[10px] tracking-[0.06em] text-white/85 transition-colors hover:border-accent hover:text-white ${focusRing}`}
        >
          ‹ Stack
        </button>
        <button
          type="button"
          data-testid="projects-next-pill"
          onClick={() => goTo(4)}
          className={`inline-flex min-h-[30px] items-center rounded-full border border-white/15 bg-[#111111]/[0.9] px-3 py-1 font-mono text-[10px] tracking-[0.06em] text-white/85 transition-colors hover:border-accent hover:text-white ${focusRing}`}
        >
          Certificates ›
        </button>
      </div>

      {/* Quiet end-stop hint shown only at first or last card */}
      {(carouselIndex === 0 || carouselIndex === projects.length - 1) && !selectedProject && (
        <p
          data-testid="carousel-end-hint"
          aria-live="polite"
          className="pointer-events-none fixed bottom-[126px] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-[#111111]/[0.88] px-3 py-1 font-mono text-[10px] tracking-[0.08em] text-white/75 sm:bottom-[76px]"
        >
          Keep scrolling to sail on
        </p>
      )}

      {/* Project Detail Dialog */}
      <AnimatePresence>
        {selectedProject && (
          <motion.div
            key="proj-detail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.04 : 0.1 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedProjectId(null);
            }}
            className="no-nav fixed inset-0 z-40 flex items-center justify-center bg-black/75 px-4 py-6"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="project-detail-title"
              data-testid="project-detail"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.04 : 0.1 }}
              className="max-h-[86svh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#111111] p-5 text-text sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-muted">
                      {selectedProject.id} / 0{projects.length}
                    </span>
                    {selectedProject.status && (
                      <span className="rounded border border-accent/40 bg-accent/15 px-2 py-0.5 font-mono text-[10px] text-accent">
                        {selectedProject.status}
                      </span>
                    )}
                  </div>
                  <h3
                    id="project-detail-title"
                    className="mt-1 text-xl font-semibold tracking-tight text-text sm:text-2xl"
                  >
                    {selectedProject.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProjectId(null)}
                  aria-label="Close project detail"
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:border-white/25 hover:text-text ${focusRing}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4">
                <ProjectThumbnailCanvas
                  project={selectedProject}
                  index={selectedIdx}
                  assetUrl={
                    ASSETS.projects?.[
                      selectedProject.title
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, '')
                    ] || null
                  }
                />
              </div>

              <p className="mt-4 text-sm leading-relaxed text-muted">
                {selectedProject.summary}
              </p>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {selectedProject.stack.map((tech) => (
                  <span
                    key={tech}
                    className="rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] text-text/90"
                  >
                    {tech}
                  </span>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  {selectedProject.github && (
                    <a
                      href={selectedProject.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-medium text-text transition-colors hover:border-white/25 hover:text-white ${focusRing}`}
                    >
                      <Github className="h-4 w-4" aria-hidden="true" />
                      <span>GitHub</span>
                    </a>
                  )}
                  {selectedProject.live && (
                    <a
                      href={selectedProject.live}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-accent bg-accent px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent/90 ${focusRing}`}
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>Live Demo</span>
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous project"
                    onClick={() => {
                      const prevIdx = (selectedIdx - 1 + projects.length) % projects.length;
                      setCarouselIndex(prevIdx);
                      setSelectedProjectId(projects[prevIdx].id);
                    }}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-white/25 hover:text-text ${focusRing}`}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next project"
                    onClick={() => {
                      const nextIdx = (selectedIdx + 1) % projects.length;
                      setCarouselIndex(nextIdx);
                      setSelectedProjectId(projects[nextIdx].id);
                    }}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-white/25 hover:text-text ${focusRing}`}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
