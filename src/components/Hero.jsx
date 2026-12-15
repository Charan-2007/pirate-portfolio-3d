import { useLayoutEffect, useRef } from 'react';
import { ArrowDownRight, Mail } from 'lucide-react';
import { gsap } from '../lib/gsap';
import { LINKS } from '../data/links';
import DotSphere from './DotSphere';

export default function Hero() {
  const heroRef = useRef(null);

  useLayoutEffect(() => {
    const hero = heroRef.current;
    if (!hero) return undefined;

    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.from('.hero-stagger', {
          opacity: 0,
          y: 24,
          duration: 0.75,
          stagger: 0.15,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
      }, hero);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  const handleViewProjects = () => {
    const target = document.getElementById('projects');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="hero"
      ref={heroRef}
      aria-label="Introduction"
      className="snap-section relative flex items-center px-6 py-24 sm:px-10 md:px-16 lg:px-24"
    >
      {/* Interactive dot-sphere canvas behind hero content */}
      <div
        id="canvas-mount"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <DotSphere heroRef={heroRef} />
      </div>

      {/* Subtle CSS ambient gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-40"
        style={{
          background:
            'radial-gradient(circle at 18% 28%, rgba(124, 92, 255, 0.14), transparent 48%), radial-gradient(circle at 80% 75%, rgba(255, 255, 255, 0.03), transparent 42%)',
        }}
      />

      <div className="relative z-10 mx-auto w-full max-w-5xl pb-16">
        <p className="hero-stagger mb-4 font-mono text-xs uppercase tracking-[0.18em] text-muted sm:text-sm">
          Software &amp; AI Application Engineer
        </p>

        <h1 className="hero-stagger max-w-4xl text-4xl font-semibold tracking-tight text-text sm:text-6xl lg:text-7xl">
          [YOUR NAME]
        </h1>

        <p className="hero-stagger mt-6 max-w-2xl text-base leading-relaxed text-muted sm:text-lg lg:text-xl">
          I build full-stack and AI-powered apps that work under real load.
        </p>

        <div className="hero-stagger mt-10 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={handleViewProjects}
            aria-label="View Projects section"
            className="inline-flex items-center gap-2 rounded-lg border border-accent bg-accent px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            <span>View Projects</span>
            <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <a
            href={LINKS.email}
            aria-label="Contact via email"
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-5 py-3 text-sm font-medium text-text transition-colors hover:border-white/20 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            <Mail className="h-4 w-4 text-muted" aria-hidden="true" />
            <span>Contact</span>
          </a>
        </div>
      </div>
    </section>
  );
}
