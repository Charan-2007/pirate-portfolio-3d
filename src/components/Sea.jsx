import { useMemo } from 'react';
import { mulberry32 } from '../lib/seeded';

const WAVE_TILE_1 = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='120' viewBox='0 0 240 120'%3E%3Cpath d='M0 40 Q 30 24 60 40 T 120 40 T 180 40 T 240 40' fill='none' stroke='rgba(255,255,255,0.06)' stroke-width='1.2'/%3E%3Cpath d='M0 96 Q 30 80 60 96 T 120 96 T 180 96 T 240 96' fill='none' stroke='rgba(255,255,255,0.045)' stroke-width='1'/%3E%3C/svg%3E")`;

const WAVE_TILE_2 = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='160' viewBox='0 0 320 160'%3E%3Cpath d='M0 64 Q 40 44 80 64 T 160 64 T 240 64 T 320 64' fill='none' stroke='rgba(124,92,255,0.08)' stroke-width='1.2'/%3E%3Cpath d='M0 132 Q 40 116 80 132 T 160 132 T 240 132 T 320 132' fill='none' stroke='rgba(255,255,255,0.05)' stroke-width='1'/%3E%3C/svg%3E")`;

export default function Sea({ wave1Ref, wave2Ref }) {
  const stars = useMemo(() => {
    const rand = mulberry32(909);
    const list = [];
    for (let i = 0; i < 40; i += 1) {
      list.push({
        id: i,
        left: `${(rand() * 98 + 1).toFixed(2)}%`,
        top: `${(rand() * 94 + 2).toFixed(2)}%`,
        size: (rand() * 1.8 + 1).toFixed(1),
        duration: `${(rand() * 3.5 + 2.5).toFixed(2)}s`,
        delay: `${(rand() * 4).toFixed(2)}s`,
      });
    }
    return list;
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        background:
          'linear-gradient(180deg, var(--sea-deep) 0%, var(--sea-mid) 100%)',
      }}
    >
      <div
        ref={wave1Ref}
        className="absolute inset-0 bg-repeat opacity-80"
        style={{ backgroundImage: WAVE_TILE_1, backgroundSize: '240px 120px' }}
      />
      <div
        ref={wave2Ref}
        className="absolute inset-0 bg-repeat opacity-80"
        style={{ backgroundImage: WAVE_TILE_2, backgroundSize: '320px 160px' }}
      />

      {stars.map((star) => (
        <span
          key={star.id}
          className="star-twinkle absolute rounded-full bg-white"
          style={{
            left: star.left,
            top: star.top,
            width: `${star.size}px`,
            height: `${star.size}px`,
            '--twinkle-duration': star.duration,
            '--twinkle-delay': star.delay,
          }}
        />
      ))}
    </div>
  );
}
