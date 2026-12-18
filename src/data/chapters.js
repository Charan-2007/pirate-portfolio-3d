export const CHAPTER_META = [
  {
    index: 0,
    id: 'hi',
    label: 'Hi',
    shortLabel: 'Hi',
    type: 'island',
    hint: null,
    sunElev: 40,
    stop: [0, 0, 0],
  },
  {
    index: 1,
    id: 'about',
    label: 'About',
    shortLabel: 'About',
    type: 'island',
    hint: null,
    sunElev: 35,
    stop: [110, 0, -18],
  },
  {
    index: 2,
    id: 'stack',
    label: 'Stack',
    shortLabel: 'Stack',
    type: 'sea',
    hint: 'Drag the skills around. Scroll to sail on.',
    sunElev: 30,
    stop: [220, 0, 12],
  },
  {
    index: 3,
    id: 'projects',
    label: 'Projects',
    shortLabel: 'Projects',
    type: 'sea',
    hint: null,
    sunElev: 25,
    stop: [330, 0, -14],
  },
  {
    index: 4,
    id: 'certificates',
    label: 'Certificates',
    shortLabel: 'Certs',
    type: 'sea',
    hint: 'Click a certificate to download it.',
    sunElev: 18,
    stop: [440, 0, 10],
  },
  {
    index: 5,
    id: 'contact',
    label: 'Contact',
    shortLabel: 'Contact',
    type: 'sea',
    hint: 'Say hello.',
    sunElev: 10,
    stop: [550, 0, -8],
  },
];

export function getIndexFromHash(hash) {
  if (!hash) return 0;
  const clean = hash.replace(/^#/, '').toLowerCase();
  if (clean === 'hero') return 0;
  const idx = CHAPTER_META.findIndex((c) => c.id === clean);
  return idx >= 0 ? idx : 0;
}
