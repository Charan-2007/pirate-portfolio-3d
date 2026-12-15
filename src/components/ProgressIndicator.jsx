import { useEffect, useState } from 'react';
import { CHAPTERS } from '../data/links';

export default function ProgressIndicator({ activeSection: controlledActive }) {
  const [observedActive, setObservedActive] = useState(CHAPTERS[0].id);

  useEffect(() => {
    if (controlledActive) return;

    const elements = CHAPTERS.map((chapter) =>
      document.getElementById(chapter.id)
    ).filter(Boolean);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visible.length > 0) {
          setObservedActive(visible[0].target.id);
        }
      },
      {
        rootMargin: '-20% 0px -20% 0px',
        threshold: [0.25, 0.5, 0.75],
      }
    );

    elements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [controlledActive]);

  const activeId = controlledActive || observedActive;

  const scrollToSection = (id) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav
      aria-label="Section progress"
      className="fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-2.5 lg:flex"
    >
      {CHAPTERS.map((chapter) => {
        const isActive = activeId === chapter.id;
        return (
          <button
            key={chapter.id}
            type="button"
            onClick={() => scrollToSection(chapter.id)}
            aria-label={`Jump to ${chapter.label}`}
            aria-current={isActive ? 'location' : undefined}
            className="group relative flex items-center rounded-full py-1 pl-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            <span
              className={`pointer-events-none absolute right-full mr-2 whitespace-nowrap font-mono text-[10px] uppercase tracking-wider opacity-0 transition-opacity group-hover:opacity-100 ${
                isActive ? 'text-text' : 'text-muted'
              }`}
            >
              {chapter.label}
            </span>
            <span
              aria-hidden="true"
              className={`block h-[2px] rounded-full transition-all duration-200 ${
                isActive
                  ? 'w-5 bg-accent'
                  : 'w-2.5 bg-white/25 group-hover:w-4 group-hover:bg-white/50'
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
}
