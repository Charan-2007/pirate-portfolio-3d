import ASSETS from '../data/assets.json';
import { CHAPTER_META } from '../data/chapters';
import { STACK_CHIP_LIST } from '../data/content';
import { PROFILE } from '../data/profile';
import { useWorldStore } from '../lib/worldStore';

export default function A11yList() {
  const chapterIdx = useWorldStore((s) => s.chapter);
  const goTo = useWorldStore((s) => s.goTo);
  const current = CHAPTER_META[chapterIdx] ?? CHAPTER_META[0];
  const { person, education, projects, certificates, links } = PROFILE;
  const hasResume = Boolean(ASSETS.resume);

  const contactEntries = [
    { label: 'Email', href: links.email, external: false },
    { label: 'GitHub', href: links.github, external: true },
    { label: 'LinkedIn', href: links.linkedin, external: true },
    { label: 'LeetCode', href: links.leetcode, external: true },
    { label: 'Codeforces', href: links.codeforces, external: true },
    { label: 'CodeChef', href: links.codechef, external: true },
    { label: 'MentorPick', href: links.mentorpick, external: true },
    { label: 'Instagram', href: links.instagram, external: true },
    { label: 'X', href: links.x, external: true },
    { label: 'Telegram', href: links.telegram, external: true },
    { label: 'Reddit', href: links.reddit, external: true },
  ];

  return (
    <section
      data-testid="a11y-list"
      aria-label="Accessible portfolio directory"
      className="sr-only"
    >
      <p aria-live="polite">
        Current chapter: {current.label} — {person.fullName}
      </p>

      <h2>Chapters</h2>
      <ul>
        {CHAPTER_META.map((ch) => (
          <li key={ch.id}>
            <button type="button" onClick={() => goTo(ch.index, { force: true })}>
              Jump to {ch.label}
            </button>
          </li>
        ))}
      </ul>

      <h2>Education</h2>
      <p>
        {education.degree} at {education.institute} ({education.years}), CGPA {education.cgpa}
      </p>

      <h2>Skills Stack</h2>
      <ul>
        {STACK_CHIP_LIST.map((item) => (
          <li key={item.label}>{item.label}</li>
        ))}
      </ul>

      <h2>Projects</h2>
      <ul>
        {projects.map((p) => (
          <li key={p.id}>
            <span>
              {p.id} {p.title}: {p.summary}
            </span>
            {p.github && (
              <a href={p.github} target="_blank" rel="noopener noreferrer">
                {p.title} GitHub
              </a>
            )}
            {p.live && (
              <a href={p.live} target="_blank" rel="noopener noreferrer">
                {p.title} Live
              </a>
            )}
          </li>
        ))}
      </ul>

      <h2>Certificates</h2>
      <ul>
        {certificates.map((cert) => {
          const pdf = ASSETS.certificates?.[cert.id] || null;
          return (
            <li key={cert.id}>
              <span>
                {cert.title} ({cert.issuer}, {cert.date})
              </span>
              {pdf && (
                <a href={pdf} download>
                  Download {cert.title} PDF
                </a>
              )}
            </li>
          );
        })}
        {(ASSETS.aiFoundationCourses || []).map((c) => (
          <li key={c.id}>
            {c.file ? (
              <a href={c.file} download>
                Download {c.title} PDF
              </a>
            ) : (
              c.title
            )}
          </li>
        ))}
        {PROFILE.certificatesFolder && (
          <li>
            <a href={PROFILE.certificatesFolder} target="_blank" rel="noopener noreferrer">
              All certificates Drive folder
            </a>
          </li>
        )}
      </ul>

      <h2>Contact Links</h2>
      <ul>
        {contactEntries.map((entry) => (
          <li key={entry.label}>
            <a
              href={entry.href}
              target={entry.external ? '_blank' : undefined}
              rel={entry.external ? 'noopener noreferrer' : undefined}
            >
              {entry.label}
            </a>
          </li>
        ))}
        {hasResume && (
          <li>
            <a href={ASSETS.resume} download>
              Download Resume PDF
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}
