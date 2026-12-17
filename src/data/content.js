import { PROFILE } from './profile';

export const STACK_CHIP_LIST = [
  { label: 'Java', group: 'lang', mobile: true },
  { label: 'Python (basic)', group: 'lang', mobile: true },
  { label: 'HTML5', group: 'lang', mobile: false },
  { label: 'CSS3', group: 'lang', mobile: false },
  { label: 'JavaScript', group: 'stack', mobile: true },
  { label: 'React', group: 'stack', mobile: true },
  { label: 'Node.js', group: 'stack', mobile: true },
  { label: 'MongoDB', group: 'stack', mobile: true },
  { label: 'Flutter', group: 'stack', mobile: true },
  { label: 'Dart', group: 'stack', mobile: true },
  { label: 'Firebase', group: 'tools', mobile: false },
  { label: 'GitHub Actions', group: 'stack', mobile: false },
  { label: 'C++', group: 'stack', mobile: true },
  { label: 'TinyML', group: 'stack', mobile: false },
  { label: 'ESP32-S3', group: 'stack', mobile: false },
  { label: 'Git', group: 'tools', mobile: true },
  { label: 'GitHub', group: 'tools', mobile: false },
  { label: 'Linux', group: 'tools', mobile: false },
  { label: 'VS Code', group: 'tools', mobile: false },
  { label: 'DSA', group: 'cs', mobile: true },
  { label: 'OOP', group: 'cs', mobile: true },
  { label: 'SQL', group: 'cs', mobile: true },
  { label: 'Google Antigravity', group: 'ai', mobile: true },
  { label: 'After Effects', group: 'creative', mobile: false },
  { label: 'Premiere Pro', group: 'creative', mobile: false },
];

export const CHAPTER_CONTENT = {
  hi: {
    title: 'Hi',
    label: PROFILE.person.headline,
    name: PROFILE.person.fullName,
    nickname: PROFILE.person.nickname,
    location: PROFILE.person.location,
    line: PROFILE.person.summary,
    primaryCta: 'Set sail',
    secondaryCta: 'Resume',
  },
  about: {
    title: 'About',
    education: PROFILE.education,
    competitive: PROFILE.competitive,
    aiWorkflowsNote: PROFILE.aiWorkflowsNote,
    nextLabel: 'Next: Stack',
  },
  stack: {
    title: 'Stack',
    chips: STACK_CHIP_LIST,
    nextLabel: 'Next: Projects',
  },
  projects: {
    title: 'Projects',
    heading: 'Seven builds',
    items: PROFILE.projects,
    nextLabel: 'Next: Certificates',
  },
  certificates: {
    title: 'Certificates',
    items: PROFILE.certificates,
    folderUrl: PROFILE.certificatesFolder,
  },
  contact: {
    title: 'Contact',
    heading: "Let's talk",
  },
};
