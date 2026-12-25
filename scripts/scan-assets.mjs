import fs from 'node:fs';
import path from 'node:path';

const PUBLIC_DIR = path.resolve('public');
const MODELS_DIR = path.join(PUBLIC_DIR, 'models');
const CERTS_DIR = path.join(PUBLIC_DIR, 'certificates');
const PROJECTS_DIR = path.join(PUBLIC_DIR, 'projects');
const OUT_FILE = path.resolve('src/data/assets.json');

const PROJECT_SLUGS = [
  'show-star',
  'neovault-paywave',
  'eco-plastic',
  'algo-visual-pro',
  'ecoecho',
  'pulse-music-player',
  'interactive-portfolio',
];

const CERT_MATCHERS = [
  { id: 'nptel-daa', patterns: [/nptel/i, /algorithms/i, /adsaa/i, /daa/i] },
  { id: 'infosys-aifirst', patterns: [/ai[-_ ]?first/i, /al[-_ ]?first/i] },
  { id: 'infosys-foundations', patterns: [/foundations/i] },
  { id: 'abhinava', patterns: [/abhinav/i, /abhinay/i, /hackathon/i] },
];

const AI_FOUNDATION_MATCHERS = [
  {
    id: 'intro-ai',
    title: 'Introduction to Artificial Intelligence',
    patterns: [/intro.*artificial[-_ ]?intelligence/i, /intro[-_ ]?ai/i],
  },
  {
    id: 'deep-learning',
    title: 'Introduction to Deep Learning',
    patterns: [/deep[-_ ]?learning/i],
  },
  {
    id: 'nlp',
    title: 'Introduction to Natural Language Processing',
    patterns: [/natural[-_ ]?language/i, /\bnlp\b/i],
  },
  {
    id: 'openai-gpt-models',
    title: 'Introduction to OpenAI GPT Models',
    patterns: [/gpt[-_ ]?models/i],
  },
  {
    id: 'openai-gpt3-developers',
    title: 'OpenAI GPT-3 for Developers',
    patterns: [/gpt[-_ ]?3/i],
  },
  {
    id: 'prompt-engineering',
    title: 'Prompt Engineering',
    patterns: [/prompt[-_ ]?engineering/i],
  },
];

function listFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => fs.statSync(path.join(dir, name)).isFile())
    .sort();
}

const modelFiles = listFiles(MODELS_DIR).filter((f) => /\.glb$/i.test(f));
const EMBLEMS_DIR = path.join(MODELS_DIR, 'emblems');
const emblemFiles = listFiles(EMBLEMS_DIR).filter((f) => /\.glb$/i.test(f));
const hasModelColormap = fs.existsSync(
  path.join(MODELS_DIR, 'Textures', 'colormap.png')
);
const modelMap = {};
for (const file of modelFiles) {
  const key = file.replace(/\.glb$/i, '');
  modelMap[key] = `/models/${file}`;
}
const emblemMap = {};
for (const file of emblemFiles) {
  const key = file.replace(/\.glb$/i, '');
  emblemMap[key] = `/models/emblems/${file}`;
}

const certFiles = listFiles(CERTS_DIR).filter((f) => /\.pdf$/i.test(f));
const certificates = {};
for (const matcher of CERT_MATCHERS) {
  const hit = certFiles.find((f) => matcher.patterns.some((re) => re.test(f)));
  certificates[matcher.id] = hit ? `/certificates/${hit}` : null;
}

const aiFoundationCourses = AI_FOUNDATION_MATCHERS.map((matcher) => {
  const hit = certFiles.find((f) => matcher.patterns.some((re) => re.test(f)));
  return {
    id: matcher.id,
    title: matcher.title,
    file: hit ? `/certificates/${hit}` : null,
  };
});

const projectFiles = listFiles(PROJECTS_DIR).filter((f) =>
  /\.(png|jpe?g|webp)$/i.test(f)
);
const projects = {};
for (const slug of PROJECT_SLUGS) {
  const hit = projectFiles.find((f) => f.replace(/\.(png|jpe?g|webp)$/i, '').toLowerCase() === slug);
  projects[slug] = hit ? `/projects/${hit}` : null;
}

const hasResume = fs.existsSync(path.join(PUBLIC_DIR, 'resume.pdf'));

const output = {
  models: modelMap,
  emblems: emblemMap,
  modelTextures: {
    colormap: hasModelColormap ? '/models/Textures/colormap.png' : null,
  },
  certificates,
  aiFoundationCourses,
  projects,
  resume: hasResume ? '/resume.pdf' : null,
};

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

console.log(
  `scan-assets: ${modelFiles.length} models (colormap=${hasModelColormap}), ` +
    `${certFiles.length} cert PDFs (${aiFoundationCourses.filter((c) => c.file).length}/6 AI Foundations matched), ` +
    `${Object.values(projects).filter(Boolean).length}/${PROJECT_SLUGS.length} project images, ` +
    `resume=${hasResume}`
);
