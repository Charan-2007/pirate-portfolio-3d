import { useEffect } from 'react';
import { Download, ExternalLink, FolderOpen, Sparkles, X } from 'lucide-react';
import ASSETS from '../data/assets.json';
import { PROFILE } from '../data/profile';
import { useWorldStore } from '../lib/worldStore';

export default function CertificatesPopover() {
  const open = useWorldStore((s) => s.aiPopoverOpen);
  const setOpen = useWorldStore((s) => s.setAiPopoverOpen);
  const courses = ASSETS.aiFoundationCourses || [];

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return (
    <div
      className="no-nav fixed inset-0 z-40 flex items-center justify-center bg-black/75 px-4 py-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-foundations-title"
        data-testid="ai-foundations-popover"
        className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#111111] p-5 text-text sm:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3.5">
          <div>
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#3FB8AF]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Infosys Springboard · Oct – Nov 2024</span>
            </p>
            <h3
              id="ai-foundations-title"
              className="mt-1 text-lg font-semibold tracking-tight text-text sm:text-xl"
            >
              AI Foundations &amp; OpenAI GPT Suite (6 Courses)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close certificate list"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors hover:border-white/25 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-4 divide-y divide-white/10">
          {courses.map((course, idx) => (
            <li
              key={course.id}
              className="flex items-center justify-between gap-3 py-2.5"
            >
              <div className="min-w-0">
                <span className="font-mono text-[10px] text-muted">
                  0{idx + 1} ·{' '}
                </span>
                <span className="text-xs font-medium text-text sm:text-sm">
                  {course.title}
                </span>
              </div>
              {course.file && (
                <a
                  href={course.file}
                  download
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-accent/50 bg-accent/15 px-3 py-1.5 font-mono text-[11px] font-medium text-white transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PDF</span>
                </a>
              )}
            </li>
          ))}
        </ul>

        {PROFILE.certificatesFolder && (
          <div className="mt-4 flex justify-end border-t border-white/10 pt-3">
            <a
              href={PROFILE.certificatesFolder}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-1.5 font-mono text-xs text-text transition-colors hover:border-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <FolderOpen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>All certificates folder</span>
              <ExternalLink className="h-3 w-3 text-muted" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
