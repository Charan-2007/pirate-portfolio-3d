import { useRef } from 'react';
import { useReveal } from '../lib/useReveal';

export default function Projects() {
  const sectionRef = useRef(null);
  useReveal(sectionRef, '.projects-reveal');

  return (
    <section
      id="projects"
      ref={sectionRef}
      aria-label="Projects"
      className="snap-section relative flex items-center border-t border-border px-6 py-24 sm:px-10 md:px-16 lg:px-24"
    >
      <div className="mx-auto w-full max-w-5xl pb-20">
        <p className="projects-reveal mb-3 font-mono text-xs uppercase tracking-[0.18em] text-muted">
          Selected Work
        </p>
        <h2 className="projects-reveal text-3xl font-semibold tracking-tight text-text sm:text-4xl lg:text-5xl">
          Projects
        </h2>
        <div className="projects-reveal mt-10 rounded-xl border border-border bg-surface p-8">
          <p className="text-sm text-muted sm:text-base">
            Case studies and production deployments will be showcased here.
          </p>
        </div>
      </div>
    </section>
  );
}
