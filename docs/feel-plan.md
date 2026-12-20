# Floating Objects Feel-Match Plan

## Current Build Status
All phases (`0`–`6`) on branch `world-3d` are `done` and verified (`36/36 HARD PASS` as of commit `8692205` — `"phase 6 final"`):

| Phase | Status | Result | Commit |
| --- | --- | --- | --- |
| Phase 0 — Preflight & Assets | done | `assets.json` synced, 9 PDFs + 22 GLBs | `cf0c60d` + cert commit |
| Phase 1 — Foundation & Harness | done | 20/20 PASS | `phase 1` |
| Phase 2 — World Art & Tiers | done | 28/28 PASS | `phase 2` |
| Phase 3 — DOM UI, Content & Fallback | done | 31/31 PASS | `phase 3` |
| Phase 4 — Rapier Floating Objects | done | 34/34 PASS | `phase 4` |
| Phase 5 — 3D Projects Carousel | done | 36/36 PASS | `phase 5` |
| Phase 6 — Final Regression & Docs | done | 36/36 PASS | `phase 6 final` (`8692205`) |

## Where the Floating Objects Live
- **`src/components/scene/FloatPhysics.jsx`** — Screen-space `<Hud renderPriority={2}>` orthographic camera + `@react-three/rapier` `<Physics gravity={[0,0,0]}>` driving all three sea-chapter interactive clusters:
  - **Chapter 2 (`#stack`):** IC microchip textures (`12` Low / `14` phone / `20` desktop max from `STACK_CHIP_LIST`, keeping wide violet `AI-assisted workflows` and `Google Antigravity`; dropping `After Effects` and `Premiere Pro` first). Non-clickable (`linkKind: 'none'`).
  - **Chapter 4 (`#certificates`):** 4 certificate cards (`nptel-daa`, `infosys-aifirst`, `infosys-foundations` popover trigger, `abhinava`). Download PDF / open popover on plain click (`movedDist < 8 && dtDown < 350`).
  - **Chapter 5 (`#contact`):** 11 circular glossy social orbs (`5` primary + `6` secondary) opening `mailto:` or external links (`_blank`, `noopener,noreferrer`) queued from `pointerup` into a native canvas `click` listener.
- **`src/lib/textures.js`** — Procedural high-DPI `CanvasTexture` builders (`makeChipTexture`, `makeCertTexture`, `makeSocialSphereTexture`) using system sans/mono fonts and `renderToStaticMarkup` Lucide icons.
- **`src/components/CertificatesPopover.jsx`** — Accessible DOM dialog listing the 6 Infosys AI Foundations PDF download links when `infosys-foundations` is clicked.
- **`src/data/content.js`** & **`src/data/profile.js`** — Skill groups/labels, certificates, and contact links.
- **`src/lib/worldStore.js`** — Holds `worldMotion.items` (screen center, width, height, rotationDeg per body), `worldMotion.playArea`, and `worldMotion.activeDragId` without triggering React state updates inside `useFrame`.

## Current Hard-Coded Feel Numbers (to be replaced by `src/data/floatConfig.js` in Stage 2)
- Idle buoyancy sway: `Math.sin(t * 1.15 + seed) * 6` (x), `Math.cos(t * 1.45 + seed * 1.3) * 7` (y).
- Home spring: `kSpring` = `1.55` (Stack, Contact), `1.85` (Certificates).
- Linear damping: `0.85` (Stack, Contact), `1.55` (Certificates); angular damping: `3.6`; restitution: `0.68` (Stack, Contact), `0.45` (Certificates).
- Upright restoring torque (Stack, Certificates): `(-wrapped * 26 - av * 8) * iz * dt`.
- Stack desktop hover nudge: `radius = max(84, width * 0.72)`, `strength = 150 * (1 - dist / radius) * mass * dt`.
- Contact orb hover brake: `linvel * 0.85` per frame while hovered.
- Throw flick: last `90ms` pointer velocity × `1.4`, clamped to `±1400 px/s`; Stack angular kick `clamp(vx * 0.0025, -1.6, 1.6)`.
- Click vs drag gate: `movedDist < 8 && dtDown < 350`.
- Rest colours (chips): `#1B1C25 -> #121218` gradient body, border `rgba(255,255,255,0.14)`, bevel `rgba(255,255,255,0.16)`, group dots (`ai: #7C5CFF`, `language: #3FB8AF`, `stack: #5BAF7A`, `core: #E8D9B0`, `creative: #E2684A`), wide accent chip `#8567FF -> #583AD4`.

## Existing HARD Checks That Must Keep Passing (`scripts/verify.mjs`)
1. **Chapter 2 (`#stack`):**
   - Item count `>= 12`; includes both `AI-assisted workflows` and `Google Antigravity`.
   - 3s after settle: every item inside `playArea` (`±3px`), zero overlap with `topbar`, `seaHeader`, or `timeline`, upright rotation `|rotationDeg| <= 12°`, pairwise overlap `<= 30%` of smaller item area.
   - Desktop hover nudge: sweeping near first chip does not change chapter and moves it `<= 0.6 * width`.
   - Throw test: dragging top chip glides `>= 140px`, never changes chapter, and post-throw position stays inside `playArea` clear of `topbar`/`timeline`.
2. **Chapter 4 (`#certificates`):**
   - Exactly `4` items; same bounds, UI-clear, upright (`<= 12°`), and `<= 30%` overlap checks 3s after settle.
   - Throw test on `nptel-daa`: glides `>= 140px`, never changes chapter, never triggers a download, stays inside `playArea`.
   - Plain click on `nptel-daa`: triggers real download matching `/nptel-daa\.pdf/i`.
   - Plain click on `infosys-foundations`: opens `[data-testid="ai-foundations-popover"]` with `6` `a[download]` PDF links; `Escape` closes it.
3. **Chapter 5 (`#contact`):**
   - `>= 11` items; same bounds, UI-clear, and `<= 30%` overlap checks 3s after settle (rotation check skipped for circular orbs).
   - Throw test on `github`: glides `>= 140px`, never changes chapter, never opens a popup, stays inside `playArea`.
   - Plain click on `github`: opens popup targeting `github.com/Charan-2007`.
4. **Global Guardrails:**
   - Zero `setState` inside animation loops; native OS cursor visible; same-origin only (zero external runtime assets/fonts/CDNs); zero `backdrop-filter`; no new runtime libraries; `prefers-reduced-motion` static wrapped layout.
   - Draw call & triangle budgets: Low `<=80 / <=120k`, Medium `<=140 / <=250k`, High `<=220 / <=400k`.

## Stage 2 Hover Colour Decision (Verified Over Real Sea Screenshots)
Evaluated all four candidates rendered in hover state over `verify/1280x720-high-{2-stack,4-certificates,5-contact}.png` (`verify/hover-colour-candidates.png`). Rest chip body `#16171F` with `#EDEDED` label = **`15.25:1`** WCAG contrast. On every hover candidate, white `#FFFFFF` ink failed `4.5:1` (`1.68–2.47:1`), so dark ink `#0D1117` is used on hover fill:

| Candidate | Hex | Label vs Hover (`#0D1117` / `#FFFFFF`) | Ch2 Sea `#898295` | Ch4 Sea `#5E7593` | Ch5 Sea `#846A85` | Ch5 Horizon `#BB9298` | Avg Sea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Aqua | `#3FC7C0` | `9.14:1` / `2.07:1` | `1.78:1` | `2.28:1` | `2.31:1` | `1.32:1` | `1.92:1` |
| Sky Blue | `#5BA8FF` | `7.65:1` / `2.47:1` | `1.49:1` | `1.91:1` | `1.94:1` | `1.11:1` | `1.61:1` |
| Coral | `#FF8A5B` | `8.15:1` / `2.32:1` | `1.59:1` | `2.03:1` | `2.06:1` | `1.18:1` | `1.71:1` |
| **Sunlit Gold (selected)** | **`#F2C14E`** | **`11.28:1` / `1.68:1`** | **`2.20:1`** | **`2.82:1`** | **`2.86:1`** | **`1.63:1`** | **`2.38:1`** |

- **Decision:** **`#F2C14E` (Sunlit Gold)** with **`#0D1117`** label ink — stored as a single token in `src/data/floatConfig.js`.
- **Reasoning:** Highest label contrast (`11.28:1` vs `>= 4.5:1` requirement), highest contrast against the sea in every sea chapter (especially rosy-lavender twilight in Chapter 5), visually distinct from the reference orange `#FF7512` (Coral feels too close), avoids blending into blue water (Sky Blue) or island shoreline foam (Aqua), and harmonizes naturally with the golden-hour sun and sand beaches. Rest chips remain dark graphite (`#1B1C25 -> #121218`) with group indicator dots preserved.
