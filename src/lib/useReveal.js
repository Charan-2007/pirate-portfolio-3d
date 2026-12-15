import { useLayoutEffect } from 'react';
import { gsap, ScrollTrigger } from './gsap';

export function useReveal(sectionRef, selector = '.reveal-item') {
  useLayoutEffect(() => {
    const section = sectionRef?.current;
    if (!section) return undefined;

    const mm = gsap.matchMedia();
    let rafId = null;

    const handleLoad = () => {
      ScrollTrigger.refresh();
    };

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const targets = section.querySelectorAll(selector);
      if (targets.length === 0) return undefined;

      const ctx = gsap.context(() => {
        gsap.from(targets, {
          opacity: 0,
          y: 32,
          duration: 0.6,
          stagger: 0.1,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: section,
            start: 'top 80%',
            toggleActions: 'play none none none',
            once: true,
          },
        });
      }, section);

      rafId = requestAnimationFrame(() => {
        ScrollTrigger.refresh();
      });

      window.addEventListener('load', handleLoad);

      return () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
        }
        window.removeEventListener('load', handleLoad);
        ctx.revert();
      };
    });

    return () => mm.revert();
  }, [sectionRef, selector]);
}
