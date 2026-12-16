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
      data-testid="boat"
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
        willChange: 'transform',
      }}
      className="pointer-events-none select-none"
    >
      <div ref={flipRef} className="h-full w-full">
        <svg
          width="90"
          height="60"
          viewBox="0 0 90 60"
          className="overflow-visible"
        >
          {/* Waterline ripple */}
          <ellipse
            className="boat-ripple"
            cx="45"
            cy="50"
            rx="38"
            ry="6.5"
            fill="none"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="1.5"
          />
          {/* Soft water shadow */}
          <ellipse
            cx="45"
            cy="50"
            rx="32"
            ry="4.5"
            fill="rgba(0, 0, 0, 0.25)"
          />
          <g ref={bobRef}>
            {/* Mast & small flag */}
            <line
              x1="44"
              y1="6"
              x2="44"
              y2="34"
              stroke="#EDEDED"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <polygon points="45,7 63,13 45,19" fill="#7C5CFF" />
            {/* Cabin */}
            <rect
              x="28"
              y="22"
              width="24"
              height="14"
              rx="3"
              fill="#EDEDED"
            />
            <rect x="33" y="26" width="6" height="5" rx="1" fill="#0B1F3A" />
            <rect x="42" y="26" width="6" height="5" rx="1" fill="#0B1F3A" />
            {/* Hull sitting on waterline (y=48) */}
            <path
              d="M10 36 L80 36 L68 48 L20 48 Z"
              fill="#E2684A"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>
    </div>
  );
});

export default Boat;
