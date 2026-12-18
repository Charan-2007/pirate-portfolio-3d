import { ChevronDown, Download, Github, Linkedin, Mail } from 'lucide-react';
import ASSETS from '../data/assets.json';
import { CHAPTER_CONTENT } from '../data/content';
import { LINKS } from '../data/links';
import { useWorldStore } from '../lib/worldStore';

export default function TopBar() {
  const quality = useWorldStore((s) => s.quality);
  const setQuality = useWorldStore((s) => s.setQuality);
  const goTo = useWorldStore((s) => s.goTo);
  const hasResume = Boolean(ASSETS.resume);

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

  return (
    <header
      data-testid="topbar"
      className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between px-4 py-3 sm:px-8 sm:py-4"
    >
      <a
        href="#hi"
        onClick={(e) => {
          e.preventDefault();
          goTo(0, { force: true });
        }}
        aria-label="Back to start"
        className={`pointer-events-auto inline-flex min-h-[44px] items-center rounded-lg bg-[#0A0A0A]/[0.88] px-3 font-mono text-xs font-medium tracking-wider text-text transition-colors hover:text-accent sm:text-sm ${focusRing}`}
      >
        {CHAPTER_CONTENT.hi.name}
      </a>

      <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
        <label className="sr-only" htmlFor="quality-select">
          Graphics quality
        </label>
        <div className="relative flex items-center">
          <select
            id="quality-select"
            data-testid="quality-select"
            aria-label="Graphics quality"
            value={quality}
            onChange={(e) => setQuality(e.target.value)}
            className={`min-h-[44px] cursor-pointer appearance-none rounded-full border border-border bg-[#111111]/[0.94] pl-3.5 pr-8 font-mono text-[11px] text-text transition-colors hover:border-white/25 ${focusRing}`}
          >
            <option value="auto">Auto</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted"
            aria-hidden="true"
          />
        </div>

        {hasResume && (
          <a
            href={ASSETS.resume}
            download
            aria-label="Download Resume"
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-accent bg-accent px-3.5 text-xs font-medium text-white transition-colors hover:bg-accent/90 ${focusRing}`}
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Resume</span>
          </a>
        )}

        <a
          href={LINKS.github}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub profile"
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border bg-[#111111]/[0.94] text-muted transition-colors hover:border-white/20 hover:text-text ${focusRing}`}
        >
          <Github className="h-4 w-4" aria-hidden="true" />
        </a>

        <a
          href={LINKS.linkedin}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="LinkedIn profile"
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border bg-[#111111]/[0.94] text-muted transition-colors hover:border-white/20 hover:text-text ${focusRing}`}
        >
          <Linkedin className="h-4 w-4" aria-hidden="true" />
        </a>

        <a
          href={LINKS.email}
          aria-label="Send email"
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border bg-[#111111]/[0.94] text-muted transition-colors hover:border-white/20 hover:text-text ${focusRing}`}
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </header>
  );
}
