import {
  AlertTriangle,
  Award,
  Code2,
  Compass,
  Cpu,
  Download,
  Github,
  Instagram,
  Linkedin,
  Mail,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Terminal,
  Trophy,
  Twitter,
} from 'lucide-react';
import ASSETS from '../data/assets.json';
import { STACK_CHIP_LIST } from '../data/content';
import { FLOAT_CONFIG } from '../data/floatConfig';
import { PROFILE } from '../data/profile';
import { useWorldStore } from '../lib/worldStore';

const GROUP_DOT_COLORS = {
  ai: '#7C5CFF',
  lang: '#3FB8AF',
  stack: '#5BAF7A',
  cs: '#E8D9B0',
  creative: '#E2684A',
};

const CERT_META = {
  'nptel-daa': { accent: '#7C5CFF', Icon: Award },
  'infosys-aifirst': { accent: '#3FB8AF', Icon: Cpu },
  'infosys-foundations': { accent: '#E89A3C', Icon: Sparkles },
  abhinava: { accent: '#5BAF7A', Icon: Trophy },
};

const SOCIAL_ITEMS = [
  { id: 'email', label: 'Email', key: 'email', color: '#7C5CFF', Icon: Mail, external: false },
  { id: 'github', label: 'GitHub', key: 'github', color: '#EDEDED', Icon: Github, external: true },
  { id: 'linkedin', label: 'LinkedIn', key: 'linkedin', color: '#0A66C2', Icon: Linkedin, external: true },
  { id: 'leetcode', label: 'LeetCode', key: 'leetcode', color: '#FFA116', Icon: Code2, external: true },
  { id: 'codechef', label: 'CodeChef', key: 'codechef', color: '#E89A3C', Icon: Trophy, external: true },
  { id: 'codeforces', label: 'Codeforces', key: 'codeforces', color: '#1F8ACB', Icon: Terminal, external: true },
  { id: 'mentorpick', label: 'MentorPick', key: 'mentorpick', color: '#3FB8AF', Icon: Compass, external: true },
  { id: 'instagram', label: 'Instagram', key: 'instagram', color: '#E4405F', Icon: Instagram, external: true },
  { id: 'x', label: 'X', key: 'x', color: '#D0D4E0', Icon: Twitter, external: true },
  { id: 'telegram', label: 'Telegram', key: 'telegram', color: '#26A5E4', Icon: Send, external: true },
  { id: 'reddit', label: 'Reddit', key: 'reddit', color: '#FF5722', Icon: MessageSquare, external: true },
];

export default function StaticFloatFallback() {
  const physicsError = useWorldStore((s) => s.physicsError);
  const retryPhysics = useWorldStore((s) => s.retryPhysics);
  const chapter = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const locked = useWorldStore((s) => s.locked);
  const setAiPopoverOpen = useWorldStore((s) => s.setAiPopoverOpen);

  if (!physicsError) return null;

  const showItems =
    (chapter === 2 || chapter === 4 || chapter === 5) &&
    chapter === target &&
    !locked;

  return (
    <div
      data-testid="static-float-fallback"
      className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center px-4 pb-20 pt-40 sm:pt-44"
    >
      {showItems && chapter === 2 && (
        <ul
          aria-label="Technical skills (static layout)"
          className="no-nav pointer-events-auto flex max-w-4xl flex-wrap items-center justify-center gap-2.5 sm:gap-3"
        >
          {STACK_CHIP_LIST.map((item) => {
            const isAi = item.label === 'AI-assisted workflows';
            return (
              <li
                key={item.label}
                className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 font-mono text-[11px] font-semibold sm:px-3.5 sm:py-2 sm:text-xs ${
                  isAi
                    ? 'border-white/30 bg-gradient-to-b from-[#8567FF] to-[#583AD4] text-white'
                    : 'border-white/15 bg-[#16171F] text-[#EDEDED]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: isAi
                      ? '#FFFFFF'
                      : GROUP_DOT_COLORS[item.group] || '#7C5CFF',
                  }}
                />
                <span>{item.label}</span>
              </li>
            );
          })}
        </ul>
      )}

      {showItems && chapter === 4 && (
        <ul
          aria-label="Certificates (static layout)"
          className="no-nav pointer-events-auto grid w-full max-w-4xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {PROFILE.certificates.map((cert) => {
            const meta = CERT_META[cert.id] || { accent: '#7C5CFF', Icon: Award };
            const Icon = meta.Icon;
            const isPop = cert.id === 'infosys-foundations';
            const file = ASSETS.certificates?.[cert.id] || null;
            const cardClass =
              'flex h-full flex-col justify-between gap-2.5 rounded-xl border border-white/15 bg-[#13151E] p-3.5 text-left transition-colors hover:border-[var(--hover-accent)] hover:bg-[var(--hover-accent)] hover:text-[#0D1117] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

            return (
              <li key={cert.id}>
                {isPop ? (
                  <button
                    type="button"
                    onClick={() => setAiPopoverOpen(true)}
                    className={`${cardClass} w-full`}
                    style={{
                  borderTop: `3px solid ${meta.accent}`,
                  '--hover-accent': FLOAT_CONFIG.hover.accentColor,
                }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#9EA4B4]">
                        {cert.issuer} · {cert.date}
                      </span>
                      <Icon className="h-4 w-4 shrink-0" style={{ color: meta.accent }} aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-[#F2F4F8]">{cert.title}</p>
                    <span className="inline-flex w-fit items-center gap-1 rounded-full border border-accent/60 bg-accent/15 px-2.5 py-0.5 font-mono text-[10px] text-[#EDEDED]">
                      6 Courses -&gt;
                    </span>
                  </button>
                ) : file ? (
                  <a
                    href={file}
                    download
                    className={cardClass}
                    style={{
                  borderTop: `3px solid ${meta.accent}`,
                  '--hover-accent': FLOAT_CONFIG.hover.accentColor,
                }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#9EA4B4]">
                        {cert.issuer} · {cert.date}
                      </span>
                      <Icon className="h-4 w-4 shrink-0" style={{ color: meta.accent }} aria-hidden="true" />
                    </div>
                    <p className="text-sm font-semibold text-[#F2F4F8]">{cert.title}</p>
                    <span className="inline-flex w-fit items-center gap-1 rounded-full border border-accent/60 bg-accent/15 px-2.5 py-0.5 font-mono text-[10px] text-[#EDEDED]">
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Download PDF
                    </span>
                  </a>
                ) : (
                  <div
                    className={cardClass}
                    style={{
                  borderTop: `3px solid ${meta.accent}`,
                  '--hover-accent': FLOAT_CONFIG.hover.accentColor,
                }}
                  >
                    <span className="font-mono text-[10px] text-[#9EA4B4]">
                      {cert.issuer} · {cert.date}
                    </span>
                    <p className="text-sm font-semibold text-[#F2F4F8]">{cert.title}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {showItems && chapter === 5 && (
        <ul
          aria-label="Contact links (static layout)"
          className="no-nav pointer-events-auto flex max-w-3xl flex-wrap items-center justify-center gap-3 sm:gap-4"
        >
          {SOCIAL_ITEMS.map((sp) => {
            const href = PROFILE.links[sp.key];
            const Icon = sp.Icon;
            const inner = (
              <>
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-full border bg-[#161822] text-white sm:h-14 sm:w-14"
                  style={{ borderColor: sp.color }}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="rounded-full border border-white/15 bg-[#0D0E14] px-2.5 py-0.5 text-[11px] font-medium text-[#F2F4F8]">
                  {sp.label}
                </span>
              </>
            );
            return (
              <li key={sp.id}>
                {href ? (
                  <a
                    href={href}
                    target={sp.external ? '_blank' : undefined}
                    rel={sp.external ? 'noopener noreferrer' : undefined}
                    className="flex flex-col items-center gap-1.5 rounded-xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {inner}
                  </a>
                ) : (
                  <span
                    className="flex flex-col items-center gap-1.5 rounded-xl p-1 opacity-85"
                    aria-label={sp.label}
                  >
                    {inner}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {import.meta.env.DEV && (
        <div
          data-testid="physics-dev-banner"
          role="status"
          className="no-nav pointer-events-auto fixed bottom-16 left-1/2 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-2.5 rounded-lg border border-amber-400/50 bg-[#1B160D] px-3 py-1.5 font-mono text-[11px] text-amber-200"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
          <span className="truncate">Physics fallback: {physicsError}</span>
          <button
            type="button"
            onClick={retryPhysics}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-400/60 bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Retry 3D
          </button>
        </div>
      )}
    </div>
  );
}
