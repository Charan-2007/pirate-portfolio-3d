import { Award, Download, ExternalLink, FolderOpen, Github, Linkedin, Mail } from 'lucide-react';
import ASSETS from '../data/assets.json';
import { PROFILE } from '../data/profile';

export default function FallbackSite() {
  const { person, education, competitive, aiWorkflowsNote, projects, certificates, links, skillGroups } =
    PROFILE;
  const hasResume = Boolean(ASSETS.resume);
  const allSkills = [
    ...skillGroups.languages,
    ...skillGroups.projectStacks,
    ...skillGroups.coreCs,
    ...skillGroups.aiAndDevTools,
    ...skillGroups.creative,
  ];

  return (
    <div
      data-fallback="true"
      className="h-[100svh] overflow-y-auto bg-[#0A0A0A] px-5 py-10 text-[#EDEDED] sm:px-10"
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
            <span className="font-mono text-sm text-[#7C5CFF]">({person.nickname})</span>
          </div>
          <p className="font-mono text-xs text-[#8A8A8A]">{person.location}</p>
          <p className="max-w-2xl text-sm leading-relaxed text-[#EDEDED]/85 sm:text-base">
            {person.summary}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={links.email}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#7C5CFF] bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>Email</span>
            </a>
            <a
              href={links.github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-[#111111] px-4 py-2 text-sm"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              <span>GitHub</span>
            </a>
            <a
              href={links.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-[#111111] px-4 py-2 text-sm"
            >
              <Linkedin className="h-4 w-4" aria-hidden="true" />
              <span>LinkedIn</span>
            </a>
            {hasResume && (
              <a
                href={ASSETS.resume}
                download
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-[#111111] px-4 py-2 text-sm"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Resume</span>
              </a>
            )}
          </div>
        </header>

        <section aria-labelledby="fb-about" className="space-y-4">
          <h2 id="fb-about" className="text-xl font-semibold tracking-tight">
            About
          </h2>
          <div className="rounded-xl border border-white/10 bg-[#111111] p-5 space-y-3">
            <p className="font-semibold">{education.degree}</p>
            <p className="text-sm text-[#8A8A8A]">
              {education.institute} · {education.years} · CGPA {education.cgpa} · 12th {education.intermediate}
            </p>
            <p className="text-xs text-[#8A8A8A]">
              Competitive programming: {competitive.problemsSolved} problems solved · {competitive.ratedContests} rated contests · CodeChef max {competitive.codechefMax} · {competitive.batchRanks}
            </p>
            <p className="text-xs text-[#8A8A8A]">{aiWorkflowsNote}</p>
          </div>
        </section>

        <section aria-labelledby="fb-stack" className="space-y-3">
          <h2 id="fb-stack" className="text-xl font-semibold tracking-tight">
            Stack
          </h2>
          <div className="flex flex-wrap gap-2">
            {allSkills.map((skill) => (
              <span
                key={skill}
                className="rounded-md border border-white/10 bg-[#111111] px-3 py-1 font-mono text-xs"
              >
                {skill}
              </span>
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
                  <div className="flex gap-2">
                    {p.github && (
                      <a
                        href={p.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#EDEDED] underline"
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
                className="inline-flex items-center gap-1.5 font-mono text-xs text-[#7C5CFF] underline"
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
                  className="rounded-xl border border-white/10 bg-[#111111] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] text-[#8A8A8A]">
                        {cert.issuer} · {cert.date}
                      </p>
                      <h3 className="font-medium">{cert.title}</h3>
                    </div>
                    <Award className="h-4 w-4 text-[#7C5CFF]" aria-hidden="true" />
                  </div>
                  {matchedFile && (
                    <a
                      href={matchedFile}
                      download
                      className="inline-flex items-center gap-1 font-mono text-xs text-[#7C5CFF] underline"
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
      </div>
    </div>
  );
}
