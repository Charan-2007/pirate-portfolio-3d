import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useWorldStore } from '../lib/worldStore';

export default function HeroTitle() {
  const ready = useWorldStore((s) => s.ready);
  const chapter = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const moving = useWorldStore((s) => s.moving);
  const prefersReducedMotion = useReducedMotion();

  const visible = ready && chapter === 0 && target === 0 && !moving;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[68px] z-[5] px-5 sm:top-[72px] sm:px-10 md:px-14"
      style={{ perspective: '1000px' }}
      aria-hidden="true"
    >
      <AnimatePresence>
        {visible && (
          <motion.div
            key="hero-title"
            data-testid="hero-title"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0.15, rotateX: 90 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, rotateX: 0 }
            }
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.15 : 0.75,
              ease: [0.22, 1, 0.36, 1],
              opacity: { duration: 0.25 },
            }}
            style={{ transformOrigin: 'center bottom' }}
            className="select-none"
          >
            <div className="font-sans text-[clamp(2.8rem,8.8vw,7.4rem)] font-extrabold leading-[0.9] tracking-[-0.04em] text-[#141E3A]">
              <div>This is Charan&apos;s</div>
              <div className="pl-[0.9em] sm:pl-[2.1em]">portfolio.</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
