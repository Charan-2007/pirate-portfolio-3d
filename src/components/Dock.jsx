import { motion, useReducedMotion } from 'framer-motion';
import {
  Download,
  FolderGit2,
  Github,
  Home,
  Layers,
  Linkedin,
  Mail,
} from 'lucide-react';
import { CHAPTERS, LINKS } from '../data/links';

const NAV_ICONS = {
  hero: Home,
  build: Layers,
  projects: FolderGit2,
};

export default function Dock({ activeSection }) {
  const prefersReducedMotion = useReducedMotion();

  const scrollToSection = (id) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const hoverMotion = prefersReducedMotion ? undefined : { scale: 1.06 };
  const tapMotion = prefersReducedMotion ? undefined : { scale: 0.97 };

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

  return (
    <div
      data-dock=""
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center"
      style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))' }}
    >
      <motion.nav
        aria-label="Primary dock navigation"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-auto max-w-[calc(100vw-24px)] flex-nowrap whitespace-nowrap"
      >
        <div className="flex flex-nowrap items-center gap-0.5 rounded-full border border-border bg-white/5 px-1.5 py-1.5 backdrop-blur-xl sm:gap-1 sm:px-2 lg:gap-1.5 lg:px-2.5">
          {CHAPTERS.map((chapter) => {
            const Icon = NAV_ICONS[chapter.id];
            const isActive = activeSection === chapter.id;

            return (
              <motion.button
                key={chapter.id}
                type="button"
                onClick={() => scrollToSection(chapter.id)}
                whileHover={hoverMotion}
                whileTap={tapMotion}
                aria-label={`Navigate to ${chapter.label}`}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full p-2 text-xs font-medium transition-colors lg:px-3 lg:py-2 ${focusRing} ${
                  isActive
                    ? 'border border-border bg-white/10 text-text'
                    : 'border border-transparent text-muted hover:bg-white/[0.06] hover:text-text'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">{chapter.label}</span>
              </motion.button>
            );
          })}

          <div aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border lg:mx-1" />

          <motion.a
            href={LINKS.resume}
            download
            whileHover={hoverMotion}
            whileTap={tapMotion}
            aria-label="Download Resume"
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-accent bg-accent p-2 text-xs font-medium text-white transition-colors hover:bg-accent/90 lg:px-3.5 lg:py-2 ${focusRing}`}
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">Resume</span>
          </motion.a>

          <div aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border lg:mx-1" />

          <motion.a
            href={LINKS.github}
            target="_blank"
            rel="noopener noreferrer"
            whileHover={hoverMotion}
            whileTap={tapMotion}
            aria-label="GitHub profile"
            className={`inline-flex shrink-0 items-center justify-center rounded-full p-2 text-muted transition-colors hover:bg-white/[0.06] hover:text-text ${focusRing}`}
          >
            <Github className="h-4 w-4" aria-hidden="true" />
          </motion.a>

          <motion.a
            href={LINKS.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            whileHover={hoverMotion}
            whileTap={tapMotion}
            aria-label="LinkedIn profile"
            className={`inline-flex shrink-0 items-center justify-center rounded-full p-2 text-muted transition-colors hover:bg-white/[0.06] hover:text-text ${focusRing}`}
          >
            <Linkedin className="h-4 w-4" aria-hidden="true" />
          </motion.a>

          <motion.a
            href={LINKS.email}
            whileHover={hoverMotion}
            whileTap={tapMotion}
            aria-label="Send email"
            className={`inline-flex shrink-0 items-center justify-center rounded-full p-2 text-muted transition-colors hover:bg-white/[0.06] hover:text-text ${focusRing}`}
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
          </motion.a>
        </div>
      </motion.nav>
    </div>
  );
}
