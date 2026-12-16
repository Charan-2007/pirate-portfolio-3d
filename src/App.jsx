import { useEffect, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { Observer } from './lib/gsap';
import { ISLANDS } from './data/world';
import { ChapterProvider, useChapter } from './lib/ChapterContext';
import World from './components/World';
import ChapterCard from './components/ChapterCard';
import Timeline from './components/Timeline';
import TopBar from './components/TopBar';

function Stage() {
  const stageRef = useRef(null);
  const { target, settled, locked, goTo, next, prev } = useChapter();

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    let ignoreDrag = false;

    const observer = Observer.create({
      target: stage,
      type: 'wheel,touch,pointer',
      tolerance: 45,
      preventDefault: true,
      ignore: '.no-nav, [data-testid="timeline"], [data-testid="topbar"]',
      onPress: (self) => {
        ignoreDrag = Boolean(
          self.event?.target?.closest?.('.no-nav, [data-testid="timeline"], [data-testid="topbar"]')
        );
      },
      onRelease: () => {
        ignoreDrag = false;
      },
      onWheel: (self) => {
        if (self.event?.target?.closest?.('.no-nav')) return;
        if (self.deltaY > 0) {
          next();
        } else if (self.deltaY < 0) {
          prev();
        }
      },
      onLeft: () => {
        if (!ignoreDrag) next();
      },
      onRight: () => {
        if (!ignoreDrag) prev();
      },
      onUp: (self) => {
        if (!ignoreDrag && self.event?.type !== 'wheel') {
          next();
        }
      },
      onDown: (self) => {
        if (!ignoreDrag && self.event?.type !== 'wheel') {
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
      ref={stageRef}
      data-stage=""
      data-chapter={settled}
      data-target={target}
      data-locked={locked ? 'true' : 'false'}
      className={`relative h-[100svh] w-full overflow-hidden select-none${locked ? ' traveling' : ''}`}
    >
      <World />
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
