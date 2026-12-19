# Engineering Portfolio — Kondeti Charan

An interactive 3D sailing-between-islands developer portfolio built with React, Vite, Three.js (`@react-three/fiber`, `@react-three/drei`), Rapier physics (`@react-three/rapier`), GSAP, Framer Motion, Zustand, Tailwind CSS, and Lucide icons.

## Chapters & Controls

- **Chapters (`location.hash`):** `#hi` (`#hero`), `#about`, `#stack`, `#projects`, `#certificates`, `#contact`
- **Navigation:**
  - **Mouse wheel / touch swipe:** sail forward or backward between chapters.
  - **Keyboard:** `ArrowRight`, `ArrowDown`, `PageDown`, `Space` (next); `ArrowLeft`, `ArrowUp`, `PageUp` (previous); `Home` (first); `End` (last); `Escape` (close open overlays).
  - **Timeline:** click any stop dot along the bottom bar to sail directly.
- **Interactive Scenes:**
  - **Stack (`#stack`), Certificates (`#certificates`), Contact (`#contact`):** screen-space Rapier zero-gravity physics (`FloatPhysics.jsx`) where chips, certificates, and contact badges can be nudged, dragged, and thrown, while plain clicks (`< 6px`, `< 350ms`) trigger downloads or external links.
  - **Projects (`#projects`):** curved 3D card carousel with wheel/horizontal-drag scrubbing, expandable `01–07` bottom-left index on desktop (pill strip on mobile), detail overlay, and boundary overscroll (`500px` or `800ms`) to sail to adjacent chapters.

## Quality Tiers & URL Parameters

The top bar includes a graphics selector (`Auto`, `High`, `Medium`, `Low`, stored in `localStorage` under `portfolio_quality_tier`) that adjusts `dpr`, shadows, cloud count, and instanced prop density (`getTierConfig` in `src/lib/worldStore.js`).

- `?quality=low|medium|high` — force a specific rendering tier.
- `?webgl=off` — render the lightweight static HTML fallback (`FallbackSite.jsx`) without loading `vendor-3d`.
- Respects `prefers-reduced-motion` (instant chapter crossfades, disabled idle bobbing/swaying/sparkles, static wrapped layout for floating items).

## Local Commands

```bash
npm install
npm run dev      # runs scripts/scan-assets.mjs and starts Vite dev server
npm run build    # runs scripts/scan-assets.mjs and emits dist/
npm run preview  # previews dist/
npm run verify   # scans assets, builds dist/, serves :4173, runs headless Playwright suite
```

## Optional Drop-In Assets (`public/`)

Running `dev`, `build`, or `verify` executes `scripts/scan-assets.mjs` to index assets under `public/` into `src/data/assets.json`:

- **Resume:** Drop `public/resume.pdf` to automatically reveal Resume download buttons across the top bar, Hi card, Contact links, and HTML fallback.
- **Project Screenshots:** Drop `.png`, `.jpg`, `.jpeg`, or `.webp` images into `public/projects/` named by slug (`show-star`, `neovault-paywave`, `eco-plastic`, `algo-visual-pro`, `ecoecho`, `pulse-music-player`, `interactive-portfolio`). Unmatched slots fall back to procedural `CanvasTexture` previews.
- **Certificates:** PDF files inside `public/certificates/` are matched by filename to the certificate cards and the 6-course Infosys AI Foundations popover.

## Deploying `dist/`

1. Run `npm run build`.
2. Deploy the generated `dist/` directory to any static host (such as Firebase Hosting or Vercel static output) with SPA fallback routing to `index.html`.

## Assets & Attribution

- Low-poly boat, structures, palms, oak tree, rocks, campfire stones, chests, crates, barrels, pennants, and `Textures/colormap.png` under `public/models/` are selected from **Kenney** Pirate Kit and Nature Kit (`CC0 1.0` Public Domain).
