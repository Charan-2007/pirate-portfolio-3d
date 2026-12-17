import { useEffect, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { Observer } from './lib/gsap';
import { ISLANDS } from './data/world';
import { ChapterProvider, useChapter } from './lib/ChapterContext';
import World from './components/World';
import FloatLayer from './components/FloatLayer';
import ChapterCard from './components/ChapterCard';
import Timeline from './components/Timeline';
import TopBar from './components/TopBar';

function Stage() {
  const stageRef = useRef(null);
  const { target, settled, locked, goTo, next, prev } = useChapter();

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    const observer = Observer.create({
      target: stage,
      type: 'wheel,touch,pointer',
      tolerance: 45,
      dragMinimum: 10,
      preventDefault: true,
      onWheel: (self) => {
        if (self.deltaY > 0) {
          next();
        } else if (self.deltaY < 0) {
          prev();
        }
      },
      onLeft: () => next(),
      onRight: () => prev(),
      onUp: (self) => {
        if (self.event?.type !== 'wheel') {
          next();
        }
      },
      onDown: (self) => {
        if (self.event?.type !== 'wheel') {
          prev();
        }
      },
    });

    const handleKeyDown = (event) => {
      const tag = event.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
          event.preventDefault();
          next();
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          event.preventDefault();
          prev();
          break;
        case 'Home':
          event.preventDefault();
          goTo(0);
          break;
        case 'End':
          event.preventDefault();
          goTo(ISLANDS.length - 1);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      observer.kill();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [goTo, next, prev]);

  return (
    <main
      data-stage=""
      data-chapter={settled}
      data-target={target}
      data-locked={locked ? 'true' : 'false'}
      className={`relative h-[100svh] w-full overflow-hidden select-none${locked ? ' traveling' : ''}`}
    >
      <div ref={stageRef} className="absolute inset-0">
        <World />
      </div>
      <div id="physics-layer" className="pointer-events-none fixed inset-0 z-20">
        <FloatLayer />
      </div>
      <TopBar />
      <ChapterCard />
      <Timeline />
    </main>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ChapterProvider>
        <Stage />
      </ChapterProvider>
    </MotionConfig>
  );
}
