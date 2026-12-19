# Reference Physics & Feel Study (`https://www.andreysol.in`)

Observed behaviours and numeric measurements only (zero source code, shaders, text, images, fonts, models, or branding copied).

## Measurement Tools Used
- **Tool A (`/browser` subagent, `1280×720`):** Initial S0 discovery. Confirmed floating skill/social chips render on a WebGL `<canvas>` (not DOM/SVG), mapped all 9 slides (`0–8`), and found IPC screenshot speed too low (`~3–8 fps`) for millisecond curves.
- **Tool B (`scripts/observe-reference.mjs` + `scripts/analyze-reference.mjs` + `scripts/precision-readout.mjs`):** Installed Google Chrome (`channel: "chrome"`, headed, real GPU, `1280×720`, `deviceScaleFactor: 1`, **1 page load total**, `>= 1 s` between actions), CDP `Page.startScreencast` lossless PNG (`48.1–60.1 fps`) + `requestAnimationFrame` delta sampling + offline `pngjs` connected-component/pixel tracking (`devDependency` only). Raw JSON in `docs/reference-data/*.json`; frame contact sheets in `docs/reference-frames/` (gitignored).

---

## S0 — Structure & Libraries
| Metric | Value | Unit | Samples (`n`) | Confidence |
| --- | --- | --- | --- | --- |
| Render target | WebGL `<canvas>` (`1` canvas, `1264×720`, `svgCount = 0` for chips) | count / px | `1` load | high |
| `window.__THREE__` | `true` (Three.js) | boolean | `1` | high |
| Global `gsap` / `Lenis` / `Matter` / `RAPIER` / `CANNON` / `PIXI` / `Motion` / `d3` | `false` on `window` (bundled; names unconfirmed except Next.js/Turbopack chunk URLs) | boolean | `1` | medium |
| Slide count | `9` (`0` Intro dark, `1` 12 Digital light, `2` Beta Digital dark, `3` Citymobil light, `4` Freelance dark, `5` Sumsub light, `6` Symmetre dark, `7` fatstack light, `8` Contact dark) | slides | `1` | high |
| Navigation triggers | Bottom timeline buttons, range slider (`0–8`), CTA buttons, `wheel`, `ArrowUp`/`ArrowDown` | inputs | `4` modes | high |
| First `300 ms` on slide change | Full-viewport halftone dot-grid wipe + pedestal 3D text rotation + dot-cloud morph + immediate timeline dot update | visual sequence | `9` transitions | high |
| Canvas default cursor (empty space) | `auto` | CSS cursor | `1` | high |

---

## S1 — Entrance & Exit on Slide Change (`0→1`, `1→2`, `2→3`, `3` repeats each)
| Metric | Value (mean ± spread) | Unit | Samples (`n`) | Confidence |
| --- | --- | --- | --- | --- |
| Wipe start latency after click | `581 ± 8` (range `567–600`) | ms | `9` | high |
| Background luminance wipe flip | `17–50` (full halftone sweep visually spans `~300–400 ms` in contact sheets) | ms | `9` | medium |
| Chip entrance origin | Below / outer sides near orbit, tilted edge-on in 3D before facing viewer | qualitative path | `9` | medium |
| Outer chip first-appear → settled duration (`0→1` right chip) | `1334 ± 231` (range `1067–1467`) | ms | `3` | medium |
| Outer chip first-appear → settled duration (`1→2` left chip) | `633 ± 293` (range `300–850`) | ms | `3` | medium |
| Combined chip appear-to-settle duration | `~850–1350` (wide range due to continuous idle orbit) | ms | `6` | medium |
| Inter-chip entrance stagger (coarse tracker, excludes central prop false hits) | `0–150` median cluster (overall raw range `0–534`) | ms | `9` runs | low |
| Entrance easing fits (RMS on displacement tracks) | `power2Out` (`0.019–0.097`), `power3Out` (`0.011–0.082`), `backOut` (`0.030–0.120`) | easing / RMS | `18` tracks | medium |
| Entrance overshoot % | `UNKNOWN` (masked by continuous idle orbit) | % | `0` | low |
| Exit duration before wipe completes | `UNKNOWN` (halftone wipe masks leaving chips within `~300 ms`) | ms | `0` | low |

---

## S2 — Idle Float (Pointer Parked at `(12, 12)`)
| Slide / Clean Outer Chip | Samples (`n`) | X Amp (`px`) | Y Amp (`px`) | Rot Amp (`deg`) | X Period (`s`) | Y Period (`s`) | Drift `(dx, dy)` (`px/s`) | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Slide 1 `JS` (left, light, `10 s`) | `597` | `32.12` | `37.36` | `33.15` | `8.00` | `3.70` | `(3.85, 6.67)` | medium |
| Slide 1 `HTML` (right, light, `10 s`) | `597` | `36.52` | `34.00` | `16.84` | `8.70` | `8.00` | `(-4.58, 1.38)` | medium |
| Slide 2 `Lottie` (left, dark, `7 s`) | `417` | `29.20` | `20.00` | `14.45` | `9.09` | `3.85` | `(3.85, 0.33)` | medium |
| Slide 2 `Nuxt` (right, dark, `7 s`) | `417` | `36.68` | `29.40` | `7.82` | `5.00` | `4.35` | `(9.74, -6.64)` | medium |
| Slide 8 `M` (left, social dark, `7 s`) | `318` | `20.85` | `15.15` | `89.06`* | `9.52` | `3.77` | `(13.22, -4.59)` | low |
| Slide 8 `in` (right, social dark, `7 s`) | `410` | `19.83` | `29.60` | `88.37`* | `7.41` | `9.52` | `(9.10, 9.03)` | low |
| **Tech chips mean (`n = 4`)** | `2028` | **`33.6 ± 3.6`** | **`30.2 ± 7.5`** | **`18.1 ± 10.8`** | **`7.7 ± 1.9`** | **`5.0 ± 2.0`** | `5.5 ± 3.0` | **medium** |
| Phase relation between left/right chips | Independent (uncorrelated phases: `-1.40` vs `2.65 rad` on Slide 1; `2.33` vs `-2.98 rad` on Slide 2) | rad | `4` chips | high |

\*Slide 8 icons are square (`~1:1`), causing principal-axis angle flips (`±90°`); true visual rotation amplitude on Slide 8 is `UNKNOWN`.

---

## S3 — Pointer Influence Without Hovering (Sweep at `y = 243 px` Above `JS` / `HTML`)
| Sweep Speed (`px/s`) | Pre-sweep Speed (`px/s`) | During-sweep Speed (`px/s`) | Post-sweep Speed (`px/s`) | Net Shift `(dx, dy)` (`px`) | Samples (`n`) | Confidence |
| --- | --- | --- | --- | --- | --- | --- |
| `150` | `16.8` | `16.6` | `17.6` | `(36.8, 22.2)` (matches idle drift) | `3` sweeps (detail `r1`) | medium |
| `600` | `25.5` | `33.8` | `16.2` | `(-19.0, 3.4)` (`+32%` transient speed) | `3` sweeps (detail `r1`) | medium |
| `2000` | `47.0` | `155.7` | `71.2` | `(20.9, 24.1)` (`3.3×` transient speed) | `3` sweeps (detail `r1`) | medium |

- **Plain answer:** **Yes — chips respond to fast non-hover pointer sweeps** (`600` and `2000 px/s`), while slow approaches (`150 px/s`) produce negligible disturbance (`16.6` vs `16.8 px/s`), making chips easy to grab.
- **Influence radius:** `UNKNOWN` (single sweep band `dY = 52 px` tested).
- **Direction & rotation response:** `UNKNOWN` (mixed with continuous orbit).
- **Return time constant (`≤ 2 px` of rest):** `UNKNOWN` directly from S3 (see S5 return fit: `τ ≈ 530 ms`).

---

## S4 — Hover ON a Chip (`5` chips across Slide 1 light & Slide 2 dark)
| Metric | Value | Unit | Samples (`n`) | Confidence |
| --- | --- | --- | --- | --- |
| Scale ratio (`coreW / restW`) | `1.121` (`s2-c1`), `1.200` (`s1-c3`), `1.341` (`s2-c2`, 3D tilt-flat); mean planar `1.16` | ratio | `3` clean | medium |
| Scale ratio (`sqrt(area)`) | `1.171` (`s2-c1`), `1.283` (`s2-c2`), `1.344` (`s1-c3`) | ratio | `3` clean | medium |
| Scale-in / scale-out duration | `50–200` (median `67`) / `50–267` (median `67`) | ms | `4` | medium |
| Colour-in duration (clean dark chips) | `183–233` (mean `208 ± 35`; `s1-c3` `133`) | ms | `3` clean | high |
| Colour-out duration (clean curves) | `283–300` (mean `294 ± 10`) | ms | `3` clean | high |
| Colour transition curve | Exponential / `power2Out` decay (`u`: `1.00 → 0.72 @ 33ms → 0.50 @ 83ms → 0.33 @ 133ms → 0.11 @ 233ms → 0.04 @ 300ms`) | curve | `3` | high |
| Text colour change on hover | Yes — light theme `#F3F3F0 → #5A2D0F` (dark); dark theme `#0C0C0D → #5F2F0D` (stays dark) | hex | `4` | high |
| Shadow / glow change | None visible (flat matte/lit colour fill + pins tint orange) | visual | `5` | high |
| Cursor on direct chip hit | `grab` (verified on `s1-c2`); `auto` on empty space | CSS cursor | `1` direct hit + `1` empty | high |

---

## S5 — Press, Drag & Throw (`JS` chip + 3D pedestal letters)
| Test | Duration (`ms`) | Drag `(dx, dy)` (`px`) | Max Disp (`px`) | Release → Return Crossing | Overshoot | Confidence |
| --- | --- | --- | --- | --- | --- | --- |
| `chip-slow` | `300` | `(200, -40)` | `46.1` (partial grab) | `~1517 → 1733 ms` | `~18 px` | medium |
| `chip-med` | `120` | `(220, -50)` | `222.0` (`659, 197`) | `717 → 1367 ms` (`~650 ms` cross home) | `~17 px` (`7.7%`) | **high** |
| `chip-fast` | `48` | `(240, -40)` | `250.7` (`698, 240`) | `~1150 → 1250+ ms` (returned & overshot to `393`) | `~58 px` | medium |
| `letters-med` | `140` | `(220, -20)` | `UNKNOWN` (not isolated) | Not draggable as a chip body | — | low |

- **Return spring fit (`S5 chip-med`, `n = 82` frames):**
  - Damped spring: **`ωn = 3.5 rad/s` (`0.56 Hz`), `ζ = 1.10`, RMS = `0.0572`**
  - Exponential decay: **`τ = 530 ms`, RMS = `0.0650`**
- **Release velocity inheritance / wall restitution:** `UNKNOWN` (chips stayed well inside walls and returned directly to home orbit without wall bounce).

---

## S6 — Social-Handles Slide (`Slide 8: Now / Contact`)
| Metric | Value | Unit | Samples (`n`) | Confidence |
| --- | --- | --- | --- | --- |
| Slide `7→8` capture FPS | `49.7` | fps | `1` transition | high |
| Visual count on contact sheet | `4` square IC social chips (`M`, `Telegram`, `Instagram`, `in`) orbiting portrait | count | `1` | high |
| Auto-detector count (`observe`) | `0` (fixed in offline `analyze` by lowering aspect filter to `>= 0.72`) | count | `1` | high |
| Idle motion (`M`, `in`) | `xAmp ≈ 20.3 px`, `yAmp ≈ 22.4 px`, `xPer ≈ 8.5 s` | px / s | `2` | low |
| Hover / click animation & tab behaviour | `UNKNOWN` (auto-detector missed square social chips during capture, so click did not land on an icon) | — | `0` | low |

---

## S7 — Frame Pacing (`requestAnimationFrame` delta histogram, real GPU Chrome)
| Scenario | Frames (`n`) | `p50` (`ms`) | `p95` (`ms`) | `p99` (`ms`) | `max` (`ms`) | `<10ms` | `10–15ms` | `15–18ms` | `18–22ms` | `22–33ms` | `33–50ms` | `>50ms` | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Idle (`Slide 1`) | `211` | `16.7` | `16.8` | `17.0` | `17.1` | `1` | `0` | `210` | `0` | `0` | `0` | `0` | high |
| Transition `0→1` | `109` | `16.7` | `16.8` | `16.9` | `17.1` | `0` | `1` | `108` | `0` | `0` | `0` | `0` | high |
| Transition `1→2` | `108` | `16.7` | `16.8` | `16.9` | `33.3` | `0` | `1` | `106` | `0` | `0` | `1` | `0` | high |
| Transition `2→3` | `109` | `16.7` | `16.8` | `16.8` | `16.9` | `1` | `0` | `108` | `0` | `0` | `0` | `0` | high |

---

## S8 — Colours (Hex, Exact Median Pixel Samples)
| Theme / Slide | Background | Grid Line | Chip Body (Rest) | Chip Text (Rest) | Chip Pins (Rest) | Chip Body (Hover) | Chip Text (Hover) | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Light (`Slide 1`, `12 Digital`) | `#F3F3F0` | `#DEDEDB` | `#101011` | `#F3F3F0` | `#818180` | `#FF7512` | `#5A2D0F` | high |
| Dark (`Slide 2`, `Beta Digital`) | `#0C0C0D` | `#131314` | `#F0F0ED` | `#0C0C0D` | `#7E7E7D` | `#FA700F` / `#F46E0F` | `#5F2F0D` / `#62300E` | high |
| Dark (`Slide 8`, `Contact`) | `#0C0C0D` | `#0F0F10` | `#F0F0ED`* | `#0C0C0D`* | `#7E7E7D`* | `UNKNOWN` | `UNKNOWN` | medium |

\*Visual inspection of `s6-slide8-base.png` matches Slide 2 light-chip style.

---

## PARAMETER MAP → `src/data/floatConfig.js` (for Stage 2)
Note: Reference chips orbit freely in open empty canvas (`±34 px`), whereas our site packs `12–20` chips inside tight phone/desktop `playArea` bounds without overlap. Values below preserve the **measured feel & timing** while capping spatial excursions safely for Stage 2's HARD non-overlap & bounds tests.

| Field in `floatConfig.js` | Value | Source Scenario | Confidence | Notes / Default Reason |
| --- | --- | --- | --- | --- |
| `idle.ampX` | `30` px (or scaled per play area; `12` px mobile if tight) | S2 (`33.6 ± 3.6 px`) | medium | Matches reference orbit breadth without colliding neighboring chips |
| `idle.ampY` | `26` px (`12` px mobile) | S2 (`30.2 ± 7.5 px`) | medium | Matches vertical buoyancy amplitude |
| `idle.periodX` | `7.7` s | S2 (`7.7 ± 1.9 s`) | medium | Slow calm horizontal drift |
| `idle.periodY` | `5.0` s | S2 (`5.0 ± 2.0 s`) | medium | Slightly faster vertical bob (Lissajous-like drift) |
| `idle.rotAmpDeg` | `8` deg (kept `< 12°` HARD cap!) | S2 (`18.1°` raw; capped `< 12°`) | low | Reference rotates further; capped for readability & HARD `±12°` upright check |
| `spring.frequencyHz` | `0.56` Hz (`ωn = 3.5 rad/s`) | S5 (`chip-med`, RMS `0.0572`) | high | Direct fit from `S5 chip-med` return |
| `spring.dampingRatio` | `0.95` (critically–slightly underdamped) | S5 (`ζ = 1.10` fit / `7.7%` overshoot) | high | Keeps smooth return without excessive mobile oscillation |
| `spring.returnTauMs` | `530` ms | S5 (`τ = 530 ms`, RMS `0.065`) | high | Used for `measure-feel.mjs` return check (`±25%`) |
| `pointer.radiusPx` | `95` px | S3 (`UNKNOWN` exact radius; `52 px` tested) | low | Default matching our chip footprint so slow approaches stay calm |
| `pointer.speedThresholdPxS` | `300` px/s (zero/tiny below `180 px/s`) | S3 (`150` flat, `600` `+32%`, `2000` `3.3×`) | medium | Slow pointer approaches stay calm for grabbing/clicking |
| `pointer.strength` | `1.0` (velocity-scaled wake impulse) | S3 (`155.7 / 47.0 px/s` at `2000 px/s`) | medium | Proportional to cursor speed above threshold |
| `pointer.maxDispPx` | `32` px (`<= 0.6 * width` HARD cap) | S3 (`31.9 px` net shift during `2000 px/s` swipe) | medium | Directly matches measured net shift while passing nudge cap |
| `hover.scaleTarget` | `1.16` | S4 (`1.121`–`1.200` planar width) | medium | Crisp tactile pop on hover |
| `hover.scaleInMs` | `110` ms | S4 (`50–200 ms`, median `67–150`) | medium | Smooth critically damped lerp |
| `hover.scaleOutMs` | `130` ms | S4 (`50–267 ms`) | medium | Slightly softer release |
| `hover.scaleEasing` | `power2Out` (critically damped lerp) | S4 | medium | Smooth zero-bounce pop |
| `hover.colorInMs` | `208` ms | S4 (`183–233 ms`, mean `208`) | high | Direct high-confidence measurement |
| `hover.colorOutMs` | `294` ms | S4 (`283–300 ms`, mean `294`) | high | Direct high-confidence measurement |
| `hover.colorEasing` | `power2Out` (exponential lerp, `τ ≈ 115 ms`) | S4 (`s2c2` out curve) | high | Matches exact mid-curve samples |
| `hover.accentColor` | TBD in Stage 2 (island theme candidate audit) | S8 (`#FF7512` ref orange → replaced in Stage 2) | high | Stage 2 tests `#3FC7C0`, `#5BA8FF`, `#FF8A5B`, + 4th candidate |
| `entrance.staggerMs` | `60` ms | S1 (`0–150 ms` cluster) | low | Default inside measured cluster |
| `entrance.durationMs` | `900` ms | S1 (`633–1334 ms`) | medium | Midpoint of Slide 1 & Slide 2 outer chips |
| `entrance.easing` | `power2Out` | S1 (`RMS 0.019–0.097`) | medium | Best low-RMS non-oscillatory fit |
| `entrance.origins` | `bottom/sides` (`+32 px` Y / outer offset) | S1 contact sheets | medium | Mirrors subtle rise/slide from outer edges |
| `exit.durationMs` | `220` ms | S1 (`UNKNOWN`; wipe takes `~300 ms`) | low | Clean quick fade/shrink before sailing away |
| `throw.gain` | `1.4` | Existing spec (ref `UNKNOWN`) | low | Preserves `>= 140 px` throw HARD check |
| `throw.maxSpeedPxS` | `1400` px/s | Existing spec (ref `UNKNOWN`) | low | Safe clamp preventing tunneling |
| `throw.restitution` | `0.68` (Stack/Contact), `0.45` (Certs) | Existing spec (ref `UNKNOWN`) | low | Keeps Phase 6 mobile cert stability |

## UNKNOWN Inventory & Stage 2 Defaults
1. **Entrance overshoot % (`S1`):** `UNKNOWN` → default `0%` (`power2Out` clean settle).
2. **Exit duration (`S1`):** `UNKNOWN` → default `220 ms` quick exit.
3. **Pointer influence exact radius & direction (`S3`):** `UNKNOWN` → default `radius = 95 px`, radial push away scaled by pointer speed above `180 px/s`.
4. **Throw velocity inheritance & wall restitution (`S5`):** `UNKNOWN` → preserve our verified `gain = 1.4`, `maxSpeed = 1400 px/s`, `restitution = 0.68 / 0.45`.
5. **Social-slide hover/click animation & tab mode (`S6`):** `UNKNOWN` → reuse Stack/Contact hover curves (`scale 1.16`, `colorIn 208 ms`, `colorOut 294 ms`), external links open in new tab (`_blank`, `noopener,noreferrer`) as required.
6. **Exact rotation amplitude on square Slide 8 icons (`S2`):** `UNKNOWN` → keep circular orbs rotation-locked (`enabledRotations: [false, false, false]`).
7. **Library names inside bundled chunks (`S0`):** `UNKNOWN` beyond `Three.js` (`window.__THREE__ = true`) and `Next.js / Turbopack`.

## Stage 1 Self-Check (S0–S8 Coverage)
- [x] **S0:** Numbers/booleans recorded (`1` canvas, `1264×720`, `__THREE__: true`, `9` slides, `4` nav modes).
- [x] **S1:** Numbers + `UNKNOWN` recorded (`wipeStart 581±8 ms`, entrance `633–1334 ms`, easing RMS `0.011–0.120`, exit/overshoot `UNKNOWN`).
- [x] **S2:** Numbers + `UNKNOWN` recorded (`xAmp 33.6±3.6 px`, `yAmp 30.2±7.5 px`, `xPer 7.7±1.9 s`, `yPer 5.0±2.0 s`, `rotAmp 18.1±10.8°`, Slide 8 rot `UNKNOWN`).
- [x] **S3:** Numbers + `UNKNOWN` recorded (`150/600/2000 px/s` speed ratios `0.99× / 1.32× / 3.31×`, radius/direction `UNKNOWN`).
- [x] **S4:** Numbers recorded (`scale 1.121–1.200`, `colorIn 208±35 ms`, `colorOut 294±10 ms`, `cursor: grab`, empty `auto`, RGB curves logged).
- [x] **S5:** Numbers + `UNKNOWN` recorded (`chip-med` `ωn = 3.5 rad/s`, `ζ = 1.10`, `τ = 530 ms`, overshoot `7.7%`; restitution/inheritance `UNKNOWN`).
- [x] **S6:** Numbers + `UNKNOWN` recorded (`49.7 fps`, `4` social chips visually verified; hover/click `UNKNOWN`).
- [x] **S7:** Exact `rAF` delta histogram recorded (idle & `0→1`, `1→2`, `2→3`; `p50 = 16.7 ms`, `p95 = 16.8 ms`).
- [x] **S8:** Exact median hex colours recorded (light & dark rest/hover body, text, pins, bg, grid).
