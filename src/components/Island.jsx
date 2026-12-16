import { useLayoutEffect, useMemo, useRef } from 'react';
import { gsap } from '../lib/gsap';
import { blobPath, mulberry32 } from '../lib/seeded';

function IslandProp({ prop, color }) {
  if (prop === 'house') {
    return (
      <g>
        <rect
          x="-22"
          y="-10"
          width="44"
          height="32"
          rx="4"
          fill="#EDEDED"
          fillOpacity="0.92"
        />
        <polygon points="-28,-8 0,-34 28,-8" fill="#E2684A" />
        <rect x="-7" y="4" width="14" height="18" rx="2" fill="#0B1F3A" />
      </g>
    );
  }

  if (prop === 'screen') {
    return (
      <g>
        <rect
          x="-30"
          y="-26"
          width="60"
          height="38"
          rx="5"
          fill="#0A0A0A"
          stroke="rgba(255,255,255,0.65)"
          strokeWidth="2"
        />
        <rect
          x="-24"
          y="-20"
          width="48"
          height="24"
          rx="2"
          fill={color}
          fillOpacity="0.45"
        />
        <rect x="-5" y="12" width="10" height="8" fill="#EDEDED" fillOpacity="0.8" />
        <rect
          x="-16"
          y="20"
          width="32"
          height="4"
          rx="2"
          fill="#EDEDED"
          fillOpacity="0.8"
        />
      </g>
    );
  }

  return (
    <g>
      <rect x="-18" y="-12" width="36" height="8" rx="2" fill="#A67C52" />
      <rect x="-18" y="-1" width="36" height="8" rx="2" fill="#8C6239" />
      <rect x="-18" y="10" width="36" height="8" rx="2" fill="#A67C52" />
    </g>
  );
}

export default function Island({ island, isTraveling, isVisible }) {
  const bobRef = useRef(null);
  const tweenRef = useRef(null);

  const geometry = useMemo(() => {
    const { r, seed } = island;
    const rand = mulberry32(seed + 77);

    const ring1 = blobPath(0, 0, r * 1.12, seed + 1, 0.06);
    const ring2 = blobPath(0, 0, r * 1.24, seed + 2, 0.06);
    const ring3 = blobPath(0, 0, r * 1.36, seed + 3, 0.06);
    const foam = blobPath(0, 0, r * 1.06, seed + 4, 0.1);
    const sand = blobPath(0, 0, r, seed + 5, 0.12);
    const top = blobPath(0, -r * 0.03, r * 0.78, seed + 6, 0.13);
    const highlight = blobPath(-r * 0.08, -r * 0.08, r * 0.5, seed + 7, 0.14);

    const treeCount = 6 + Math.floor(rand() * 5);
    const trees = [];
    for (let i = 0; i < treeCount; i += 1) {
      const angle = (i / treeCount) * Math.PI * 2 + rand() * 0.45;
      const dist = r * (0.34 + rand() * 0.24);
      trees.push({
        id: i,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        size: 7 + rand() * 5,
      });
    }

    return { ring1, ring2, ring3, foam, sand, top, highlight, trees };
  }, [island]);

  useLayoutEffect(() => {
    const el = bobRef.current;
    if (!el) return undefined;

    const rand = mulberry32(island.seed + 999);
    const duration = 4 + rand() * 2;
    const delay = rand() * 1.5;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        tweenRef.current = gsap.to(el, {
          y: 4,
          duration,
          delay,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }, el);

      return () => {
        tweenRef.current = null;
        ctx.revert();
      };
    });

    return () => mm.revert();
  }, [island.seed]);

  useLayoutEffect(() => {
    if (!tweenRef.current) return;
    if (isTraveling) {
      tweenRef.current.pause();
    } else {
      tweenRef.current.resume();
    }
  }, [isTraveling]);

  const { cx, cy, r, color, prop, label } = island;
  const size = Math.ceil(r * 3.4);
  const half = size / 2;
  const plankStartX = -1.3 * r;
  const plankWidth = 0.4 * r;
  const plankY = 0.2 * r;

  return (
    <div
      data-island={island.id}
      style={{
        position: 'absolute',
        left: `${cx - half}px`,
        top: `${cy - half}px`,
        width: `${size}px`,
        height: `${size}px`,
        visibility: isVisible ? 'visible' : 'hidden',
      }}
      className="pointer-events-none select-none"
    >
      <div ref={bobRef} className="h-full w-full">
        <svg
          width={size}
          height={size}
          viewBox={`${-half} ${-half} ${size} ${size}`}
          style={{ contain: 'layout paint' }}
          className="overflow-visible"
        >
          <path
            className="island-ring"
            d={geometry.ring3}
            fill="none"
            stroke="rgba(255, 255, 255, 0.25)"
            strokeWidth="1"
            strokeDasharray="6 10"
          />
          <path
            className="island-ring"
            d={geometry.ring2}
            fill="none"
            stroke="rgba(255, 255, 255, 0.3)"
            strokeWidth="1"
            strokeDasharray="10 6"
          />
          <path
            className="island-ring"
            d={geometry.ring1}
            fill="none"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="1.2"
            strokeDasharray="4 5"
          />

          <path
            d={geometry.foam}
            fill="none"
            stroke="rgba(255, 255, 255, 0.6)"
            strokeWidth="3"
          />

          <path data-sand={island.id} d={geometry.sand} fill="var(--sand)" />
          <path d={geometry.top} fill={color} />
          <path d={geometry.highlight} fill="rgba(255, 255, 255, 0.16)" />

          {geometry.trees.map((tree) => (
            <g key={tree.id} transform={`translate(${tree.x}, ${tree.y})`}>
              <rect x="-2" y="0" width="4" height="8" rx="1" fill="#5C4033" />
              <circle
                cx="0"
                cy="-3"
                r={tree.size}
                fill="#1D4D35"
                fillOpacity="0.88"
              />
            </g>
          ))}

          {/* Wooden dock stand extending from 0.9r to 1.3r on left shore */}
          <g transform={`translate(${plankStartX}, ${plankY - 9})`}>
            <rect
              x="0"
              y="0"
              width={plankWidth}
              height="18"
              rx="3"
              fill="#8C6239"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
            />
            <line
              x1={plankWidth * 0.25}
              y1="2"
              x2={plankWidth * 0.25}
              y2="16"
              stroke="rgba(10,10,10,0.35)"
              strokeWidth="1.5"
            />
            <line
              x1={plankWidth * 0.5}
              y1="2"
              x2={plankWidth * 0.5}
              y2="16"
              stroke="rgba(10,10,10,0.35)"
              strokeWidth="1.5"
            />
            <line
              x1={plankWidth * 0.75}
              y1="2"
              x2={plankWidth * 0.75}
              y2="16"
              stroke="rgba(10,10,10,0.35)"
              strokeWidth="1.5"
            />
          </g>

          <IslandProp prop={prop} color={color} />

          <text
            x="0"
            y={-r - 28}
            textAnchor="middle"
            fill="rgba(255, 255, 255, 0.92)"
            fontSize="36"
            fontWeight="700"
            letterSpacing="-0.03em"
          >
            {label}
          </text>
        </svg>
      </div>
    </div>
  );
}
