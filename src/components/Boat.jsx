import { forwardRef, useLayoutEffect, useRef } from 'react';
import { gsap } from '../lib/gsap';

const Boat = forwardRef(function Boat({ flipRef, isTraveling }, ref) {
  const bobRef = useRef(null);

  useLayoutEffect(() => {
    const el = bobRef.current;
    if (!el || isTraveling) return undefined;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.to(el, {
          y: -3,
          rotation: 2,
          duration: 2.2,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }, el);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, [isTraveling]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: '90px',
        height: '60px',
        marginLeft: '-45px',
        marginTop: '-48px',
        transformOrigin: '45px 48px',
      }}
      className="pointer-events-none select-none"
    >
      <div ref={flipRef} className="h-full w-full">
        <div ref={bobRef} className="h-full w-full">
          <svg
            width="90"
            height="60"
            viewBox="0 0 90 60"
            className="overflow-visible"
          >
            {/* Water shadow */}
            <ellipse
              cx="45"
              cy="52"
              rx="32"
              ry="5"
              fill="rgba(255, 255, 255, 0.25)"
            />
            {/* Mast & small flag */}
            <line
              x1="44"
              y1="8"
              x2="44"
              y2="34"
              stroke="#EDEDED"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <polygon points="45,9 63,15 45,21" fill="#7C5CFF" />
            {/* Cabin */}
            <rect
              x="28"
              y="24"
              width="24"
              height="14"
              rx="3"
              fill="#EDEDED"
            />
            <rect x="33" y="28" width="6" height="5" rx="1" fill="#0B1F3A" />
            <rect x="42" y="28" width="6" height="5" rx="1" fill="#0B1F3A" />
            {/* Hull */}
            <path
              d="M10 38 L80 38 L68 50 L20 50 Z"
              fill="#E2684A"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
});

export default Boat;
