import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Atom,
  Bot,
  Cpu,
  Database,
  Layers,
  Server,
  Smartphone,
  Terminal,
  Workflow,
  Zap,
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const PILLARS = [
  {
    title: 'Full-stack systems',
    description:
      'Type-safe APIs, resilient data models, and clean interfaces engineered for predictable latency and maintainability.',
    icon: Layers,
  },
  {
    title: 'AI-assisted apps',
    description:
      'Production LLM workflows with structured outputs, tool calling, retrieval pipelines, and deterministic fallbacks.',
    icon: Bot,
  },
  {
    title: 'Real-time logic',
    description:
      'Streaming state, event-driven workers, and low-latency client synchronization that hold up under concurrent traffic.',
    icon: Zap,
  },
];

const STACK_ITEMS = [
  { label: 'React', icon: Atom },
  { label: 'Node.js', icon: Server },
  { label: 'Flutter', icon: Smartphone },
  { label: 'Python', icon: Terminal },
  { label: 'AI / LLMs', icon: Cpu },
  { label: 'Postgres', icon: Database },
  { label: 'Pipelines', icon: Workflow },
];

export default function Chapter2() {
  const sectionRef = useRef(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.from('.build-reveal', {
          y: 20,
          opacity: 0,
          duration: 0.6,
          stagger: 0.08,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: section,
            start: 'top 78%',
            once: true,
          },
        });
      }, section);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      id="build"
      ref={sectionRef}
      aria-label="How I build"
      className="snap-section relative flex items-center border-t border-border px-6 py-24 sm:px-10 md:px-16 lg:px-24"
    >
      <div className="mx-auto w-full max-w-5xl pb-16">
        <div className="build-reveal">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.18em] text-muted">
            Engineering Approach
          </p>
          <h2 className="text-3xl font-semibold tracking-tight text-text sm:text-4xl lg:text-5xl">
            How I build
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                className="build-reveal flex flex-col justify-between rounded-xl border border-border bg-surface p-6 transition-colors hover:border-white/15"
              >
                <div>
                  <div className="mb-5 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-bg text-accent">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-medium tracking-tight text-text">
                    {pillar.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted">
                    {pillar.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        <div className="build-reveal mt-12 border-t border-border pt-8">
          <p className="mb-4 font-mono text-xs uppercase tracking-[0.16em] text-muted">
            Core Stack
          </p>
          <ul
            aria-label="Technology stack"
            className="flex flex-wrap items-center gap-3"
          >
            {STACK_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.label}
                  className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-text sm:text-sm"
                >
                  <Icon className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>{item.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
