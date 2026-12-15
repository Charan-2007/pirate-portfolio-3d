import { useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { gsap } from './lib/gsap';
import Hero from './components/Hero';
import Chapter2 from './components/Chapter2';
import Projects from './components/Projects';
import Dock from './components/Dock';
import ProgressIndicator from './components/ProgressIndicator';
import { CHAPTERS } from './data/links';

function ScrollProgressLine() {
  const lineRef = useRef(null);

  useEffect(() => {
    const line = lineRef.current;
    if (!line) return undefined;

    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.fromTo(
          line,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: document.documentElement,
              start: 'top top',
              end: 'bottom bottom',
              scrub: true,
            },
          }
        );
      }, line);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <div
      ref={lineRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] origin-left bg-accent motion-reduce:hidden"
      style={{ transform: 'scaleX(0)' }}
    />
  );
}

export default function App() {
  const [activeSection, setActiveSection] = useState(CHAPTERS[0].id);

  useEffect(() => {
    const sections = CHAPTERS.map((chapter) =>
      document.getElementById(chapter.id)
    ).filter(Boolean);

    if (sections.length === 0) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visible.length > 0) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        rootMargin: '-20% 0px -20% 0px',
        threshold: [0.25, 0.5, 0.75],
      }
    );

    sections.forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[100svh] bg-bg text-text">
        <ScrollProgressLine />
        <main>
          <Hero />
          <Chapter2 />
          <Projects />
        </main>
        <ProgressIndicator activeSection={activeSection} />
        <Dock activeSection={activeSection} />
      </div>
    </MotionConfig>
  );
}
