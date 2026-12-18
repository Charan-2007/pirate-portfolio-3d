import {
  Award,
  Code2,
  Download,
  ExternalLink,
  FolderOpen,
  Github,
  Linkedin,
  Mail,
} from 'lucide-react';
import ASSETS from '../data/assets.json';
import { PROFILE } from '../data/profile';

export default function FallbackSite() {
  const {
    person,
    education,
    competitive,
    aiWorkflowsNote,
    projects,
    certificates,
    links,
    skillGroups,
  } = PROFILE;
  const hasResume = Boolean(ASSETS.resume);
  const emailDisplay = links.email.replace(/^mailto:/i, '');

  const skillCategories = [
    { title: 'Languages', items: skillGroups.languages },
    { title: 'Stacks', items: skillGroups.projectStacks },
    { title: 'Core CS', items: skillGroups.coreCs },
    { title: 'AI & Dev Tools', items: skillGroups.aiAndDevTools },
    { title: 'Creative & Media', items: skillGroups.creative },
  ];

  const socialProfiles = [
    { label: 'GitHub', href: links.github },
    { label: 'LinkedIn', href: links.linkedin },
    { label: 'LeetCode', href: links.leetcode },
    { label: 'Codeforces', href: links.codeforces },
    { label: 'CodeChef', href: links.codechef },
    { label: 'MentorPick', href: links.mentorpick },
    { label: 'Instagram', href: links.instagram },
    { label: 'X', href: links.x },
    { label: 'Telegram', href: links.telegram },
    { label: 'Reddit', href: links.reddit },
  ];

  return (
    <div
      data-fallback="true"
      className="h-[100svh] overflow-y-auto overflow-x-hidden bg-[#0A0A0A] px-4 py-10 text-[#EDEDED] sm:px-10"
    >
      <div className="mx-auto max-w-4xl space-y-12 pb-16">
        <header className="space-y-3 border-b border-white/10 pb-8">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#8A8A8A]">
            {person.headline}
          </p>
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
              {person.fullName}
            </h1>
            <span className="font-mono text-sm text-[#7C5CFF]">
              ({person.nickname})
            </span>
          </div>
          <p className="font-mono text-xs text-[#8A8A8A]">{person.location}</p>
          <p className="max-w-2xl text-sm leading-relaxed text-[#EDEDED]/85 sm:text-base">
            {person.summary}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={links.email}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#7C5CFF] bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
            >
              <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{emailDisplay}</span>
            </a>
            <a
              href={links.github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-[#111111] px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
            >
              <Github className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>GitHub</span>
            </a>
            <a
              href={links.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-[#111111] px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
            >
              <Linkedin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>LinkedIn</span>
            </a>
            {hasResume && (
              <a
                href={ASSETS.resume}
                download
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-[#111111] px-4 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Resume</span>
              </a>
            )}
          </div>
        </header>

        <section aria-labelledby="fb-about" className="space-y-4">
          <h2 id="fb-about" className="text-xl font-semibold tracking-tight">
            About
          </h2>
          <div className="space-y-4 rounded-xl border border-white/10 bg-[#111111] p-5">
            <div>
              <p className="font-semibold">{education.degree}</p>
              <p className="mt-0.5 text-sm text-[#8A8A8A]">
                {education.institute} · {education.years} · CGPA {education.cgpa}{' '}
                · 12th {education.intermediate}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {education.coursework.map((course) => (
                <span
                  key={course}
                  className="rounded border border-white/10 bg-[#0A0A0A] px-2.5 py-1 font-mono text-[11px] text-[#EDEDED]/85"
                >
                  {course}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-white/10 bg-[#0A0A0A] p-3">
                <p className="font-mono text-base font-semibold">
                  {competitive.problemsSolved}
                </p>
                <p className="text-xs text-[#8A8A8A]">Problems solved</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#0A0A0A] p-3">
                <p className="font-mono text-base font-semibold">
                  {competitive.ratedContests}
                </p>
                <p className="text-xs text-[#8A8A8A]">Rated contests</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#0A0A0A] p-3">
                <p className="font-mono text-base font-semibold text-[#7C5CFF]">
                  {competitive.codechefMax}
                </p>
                <p className="text-xs text-[#8A8A8A]">CodeChef max</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#0A0A0A] p-3">
                <p className="font-mono text-xs font-semibold">
                  {competitive.batchRanks}
                </p>
                <p className="mt-1 text-xs text-[#8A8A8A]">Batch ranks</p>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#8A8A8A]">
              <span className="font-medium text-[#EDEDED]">
                Algorithmic strengths:
              </span>{' '}
              {competitive.strengths.join(', ')}.
            </p>
            <p className="text-xs text-[#8A8A8A]">{aiWorkflowsNote}</p>
          </div>
        </section>

        <section aria-labelledby="fb-stack" className="space-y-3">
          <h2 id="fb-stack" className="text-xl font-semibold tracking-tight">
            Stack
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {skillCategories.map((cat) => (
              <div
                key={cat.title}
                className="rounded-xl border border-white/10 bg-[#111111] p-4"
              >
                <h3 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#8A8A8A]">
                  <Code2 className="h-3.5 w-3.5 text-[#7C5CFF]" aria-hidden="true" />
                  <span>{cat.title}</span>
                </h3>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {cat.items.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-md border border-white/10 bg-[#0A0A0A] px-2.5 py-1 font-mono text-xs"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="fb-projects" className="space-y-3">
          <h2 id="fb-projects" className="text-xl font-semibold tracking-tight">
            Projects
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {projects.map((p) => (
              <article
                key={p.id}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111111] p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold">
                      {p.id} {p.title}
                    </h3>
                    {p.status && (
                      <span className="rounded border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-2 py-0.5 font-mono text-[10px] text-[#7C5CFF]">
                        {p.status}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#8A8A8A]">{p.summary}</p>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[#8A8A8A]">
                    {p.stack.join(' · ')}
                  </span>
                  <div className="flex gap-3">
                    {p.github && (
                      <a
                        href={p.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#EDEDED] underline hover:text-[#7C5CFF]"
                      >
                        GitHub
                      </a>
                    )}
                    {p.live && (
                      <a
                        href={p.live}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#7C5CFF] underline"
                      >
                        Live
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="fb-certs" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="fb-certs" className="text-xl font-semibold tracking-tight">
              Certificates
            </h2>
            {PROFILE.certificatesFolder && (
              <a
                href={PROFILE.certificatesFolder}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-xs text-[#7C5CFF] underline"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>All certificates</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {certificates.map((cert) => {
              const matchedFile = ASSETS.certificates?.[cert.id] || null;
              return (
                <div
                  key={cert.id}
                  className="space-y-2 rounded-xl border border-white/10 bg-[#111111] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] text-[#8A8A8A]">
                        {cert.issuer} · {cert.date}
                      </p>
                      <h3 className="font-medium">{cert.title}</h3>
                    </div>
                    <Award
                      className="h-4 w-4 shrink-0 text-[#7C5CFF]"
                      aria-hidden="true"
                    />
                  </div>
                  {matchedFile && (
                    <a
                      href={matchedFile}
                      download
                      className="inline-flex min-h-[36px] items-center gap-1 font-mono text-xs text-[#7C5CFF] underline"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      <span>Download PDF</span>
                    </a>
                  )}
                  {cert.id === 'infosys-foundations' && (
                    <ul className="space-y-1 pt-1">
                      {(ASSETS.aiFoundationCourses || []).map((course) => (
                        <li key={course.id} className="text-xs text-[#8A8A8A]">
                          {course.file ? (
                            <a
                              href={course.file}
                              download
                              className="text-[#EDEDED] underline hover:text-[#7C5CFF]"
                            >
                              {course.title}
                            </a>
                          ) : (
                            course.title
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="fb-contact" className="space-y-3 border-t border-white/10 pt-8">
          <h2 id="fb-contact" className="text-xl font-semibold tracking-tight">
            Contact &amp; Profiles
          </h2>
          <p className="text-sm text-[#8A8A8A]">
            Reach out directly at{' '}
            <a href={links.email} className="font-mono text-[#EDEDED] underline hover:text-[#7C5CFF]">
              {emailDisplay}
            </a>
            .
          </p>
          <div className="flex flex-wrap gap-2">
            {socialProfiles.map((sp) => (
              <a
                key={sp.label}
                href={sp.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#111111] px-3.5 py-2 text-xs text-[#EDEDED] transition-colors hover:border-[#7C5CFF] hover:text-white"
              >
                <span>{sp.label}</span>
                <ExternalLink className="h-3 w-3 text-[#8A8A8A]" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
