import { Download, Github, Linkedin, Mail } from 'lucide-react';
import { CHAPTER_CONTENT } from '../data/content';
import { LINKS } from '../data/links';

export default function TopBar() {
  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

  return (
    <header
      data-testid="topbar"
      className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-center justify-between px-4 py-3 sm:px-8 sm:py-4"
    >
      <a
        href="#hero"
        aria-label="Back to start"
        className={`pointer-events-auto inline-flex min-h-[44px] items-center rounded-lg px-2 font-mono text-xs font-medium tracking-wider text-text transition-colors hover:text-accent sm:text-sm ${focusRing}`}
      >
        {CHAPTER_CONTENT.hero.name}
      </a>

      <div className="pointer-events-auto flex items-center gap-1 sm:gap-2">
        <a
          href={LINKS.resume}
          download
          aria-label="Download Resume"
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-accent bg-accent px-3.5 text-xs font-medium text-white transition-colors hover:bg-accent/90 ${focusRing}`}
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Resume</span>
        </a>

        <a
          href={LINKS.github}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub profile"
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border bg-surface/75 text-muted backdrop-blur-md transition-colors hover:border-white/20 hover:text-text ${focusRing}`}
        >
          <Github className="h-4 w-4" aria-hidden="true" />
        </a>

        <a
          href={LINKS.linkedin}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="LinkedIn profile"
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border bg-surface/75 text-muted backdrop-blur-md transition-colors hover:border-white/20 hover:text-text ${focusRing}`}
        >
          <Linkedin className="h-4 w-4" aria-hidden="true" />
        </a>

        <a
          href={LINKS.email}
          aria-label="Send email"
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border bg-surface/75 text-muted backdrop-blur-md transition-colors hover:border-white/20 hover:text-text ${focusRing}`}
        >
          <Mail className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </header>
  );
}
