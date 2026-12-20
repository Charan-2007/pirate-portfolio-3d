# Reference World Study — `mingshendu.com`

Observed **2026-12-20** in headed Google Chrome (`channel: "chrome"`, `1280×720`, `dpr: 1`) across **3 page loads** (1 probe load with pre-navigation screencast + 1 Chart/Helm/Credits/Quests load + 1 clean 3D-tour load) using parametrised [observe-reference.mjs](file:///d:/Portfolio%20Anti/scripts/observe-reference.mjs), [analyze-reference.mjs](file:///d:/Portfolio%20Anti/scripts/analyze-reference.mjs), and [mingshendu.mjs](file:///d:/Portfolio%20Anti/scripts/scenarios/mingshendu.mjs).
Behaviour and numbers only; zero site code, shaders, models, textures, fonts, or audio assets saved or copied.

Raw JSON: `docs/reference-data/{m0-probe,m1-loader,ms-m0-map,ms-m2-chart,ms-m2-chart-exact,ms-m3-rest,ms-m3b-rest,ms-m4-transitions,ms-m4b-trans,ms-m5-helm,ms-m6-credits,ms-m6b-end,ms-m7-chart-trans,ms-m8-fast,ms-m8b-fast,ms-m9-pacing,ms-m10-extras,ms-analysis-summary}.json`.
Contact sheets viewed (`12/15` budget, in gitignored `docs/reference-frames/`): `ms-sheet-m1-loader.png`, `ms-sheet-m2-chart-rest.png`, `ms-sheet-m7-chart.png`, `ms-sheet-m3-rest.png`, `ms-sheet-m5-helm.png`, `ms-sheet-m6-credits.png`, `ms-sheet-m10-quests.png`, `ms-sheet-m3b-rest.png`, `ms-sheet-m4b-t1to2.png`, `ms-sheet-m4b-t1to5.png`, `ms-sheet-m6b-house.png`, `ms-sheet-m8b-rapid5.png`.

> Browser subagent (`/browser`) attempt timed out at `10s` (`net::ERR_CONNECTION_TIMED_OUT`), so exploration proceeded directly to headed Chrome Playwright as instructed.

---

## M0 — Structure

| Item | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| 3D engine | `window.__THREE__ = "170"` (Three.js r170) | library/ver | `n=1` | high |
| Other globals | No `gsap`, `Lenis`, `THREE`, `React`, `Howl`, `Matter`, `RAPIER`, `CANNON`, `PIXI` exposed; `AudioContext: true` | flags | `n=1` | high |
| External 3D / textures / audio | `0` GLB, `0` image/texture, `0` audio files; `78` JS requests (`1,613,609` bytes total) | count / B | `n=1` | high |
| Canvases | Main `1280×720` CSS/backing + secondary `358×444` canvas inside Chart flow (`y=2298`) | px | `n=1` | high |
| DOM vs Canvas | 3D islands, water, boat, sky, birds = WebGL; titles, cards, buttons, ticks, Chart pill labels, Credits, Quests, loader = DOM | split | `n=1` | high |
| Tour architecture | Vertical scroll document (`scrollHeight = 12,240 px`, `17 × 720 px` bands = `100vh` per chapter) | px | `n=1` | high |
| Chapter order (17 stops) | `#start` (intro) → `01 #makerfern` → `02 #cuescribe` → `03 #forthsay` → `04 #firmcounter` → `05 #offervet` → `06 #fairsize` → `07 #lotmara` → `08 #stampwick` → `09 #rightsocket` → `10 #calporter` → `11 #pencilhop` → `12 #examenstudio` → `13 #kwelby` → `14 #laurelroll` → `#house` → `#credits` (loops via `#start`) | hash routes | `n=1` | high |

---

## M1 — Loading Screen & Intro

| Milestone | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| Loader start (`0%`) | `593` (`canvas` not yet mounted, white screen + compass card) | ms | `n=1` (`768` frames) | high |
| Canvas mounted (`11%`) | `1,634` (`1280×720` canvas mounted behind overlay) | ms | `n=1` | high |
| Progress milestones | `30%` at `2,783`; `52%` at `3,615`; `90%` → `100%` by `~4.5–7.5 s` (14 mini island cards fan out around compass card as each loads) | ms / % | `n=1` | high |
| Fold into chart thumbnail | Centered single framed card revealing top-down chart before `8,066` | ms | `n=1` | medium |
| Ocean colour fill & pitch-down | `8,149` (white paper chart fills with ocean hue, pitches down into 3D harbor) | ms | `n=1` | high |
| Hero title interactive | `11,615` (`"This is Ming's portfolio."` + subtext + bottom buttons visible) | ms | `n=1` | high |
| Screencast pacing | `768` frames over `21,815` (`35.2` fps) | frames / fps | `n=1` | high |
| Exact intro camera start/rest pose & easing | Top-down chart → harbor horizon (`y ≈ 0.347` norm); exact 3D easing curve | UNKNOWN | `n=1` | low |

---

## M2 — Island Placement (Chart View)

| Metric | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| Layout pattern | Counter-clockwise elliptical ring of `14` islands around central hub (`The house`) + 4 named sea districts + outer coastal islets/hills | topology | `n=15` labels | high |
| Center hub (`The house`) | `(0.5385, 0.6310)` (norm `(cx, cy)`) | norm viewport | `n=1` | high |
| Adjacent island spacing | mean `0.2153` (min `0.0949`, max `0.3256`) | norm viewport | `n=14` pairs | high |
| Distance from center hub | mean `0.4657` (min `0.2830`, max `0.6006`) | norm viewport | `n=14` | high |
| Representative normalized coords | `01 Makerfern (0.121, 0.392)`, `02 Cuescribe (0.131, 0.625)`, `03 Forthsay (0.127, 0.870)`, `04 Firmcounter (0.301, 0.934)`, `05 OfferVet (0.564, 0.913)`, `06 Fairsize (0.775, 0.919)`, `07 Lotmara (0.939, 0.914)`, `08 Stampwick (0.958, 0.589)`, `09 Rightsocket (0.956, 0.324)`, `10 CalPorter (0.868, 0.288)`, `11 Pencilhop (0.783, 0.082)`, `12 Examen Studio (0.549, 0.048)`, `13 Kwelby (0.360, 0.113)`, `14 Laurelroll (0.242, 0.256)` | norm `(cx, cy)` | `n=14` | high |
| Size hierarchy & sea margin | Noticeable open lagoon buffer between every island; distant neighbors sit across the bay so every rest shot shows 2–4 islands in the background | visual | `n=1` | medium |
| Exact per-island radius ratio | `UNKNOWN` (pixel foam rings merge slightly with coastal props on Chart) | — | — | low |

---

## M3 — Camera at Rest on an Island

| Metric | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| Island land bbox (`Makerfern`) | `540×320` px (`42.2%W × 44.4%H`); with building roof reaches top edge (`~3%–80%H`) | px / % | `n=1` | medium |
| Alternating framing | Odd (`Makerfern`): island left (`~4–48%W`), card right (`~65–95%W`, heading `cx=0.811`, `w=310 px`); Even (`Cuescribe`): card left (`~5–35%W`, heading `cx=0.220`), island right (`~53–96%W`) | % viewport | `n=2` islands | high |
| Shoreline sand ellipse ratio (`minor/major`) | `Makerfern`: `0.474` (`460×218` px → `~28.3°` pitch); `Cuescribe`: `0.592` (`426×252` px → `~36.3°`, inflated slightly by terraced beach/deck) | ratio / deg | `n=2` | medium |
| Estimated camera pitch | `~22–28°` on island stops (visual cross-check vs flat sea rings) | deg | `n=2` | medium |
| Horizon visibility | Intro harbor shot: horizon at `y = 250 px` (`0.347` norm); Island rest shots: high horizon near top edge (`y ≈ 0.07` norm / mostly cropped behind distant lagoon shore) | norm Y | `n=2` | medium |
| Idle motion diff (canvas) | `1.25` / 255 mean RGB diff (birds, water rings, boat bob, leaves) | diff/255 | `n≈120` pairs | medium |
| Pointer parallax diff | `1.20` / 255 mean (`2.71` peak) during `100→1180 px` sweep — effectively **no pointer parallax** (`~0` camera shift) | diff/255 | `n≈40` pairs | medium |
| Exact camera FOV / idle sway amplitude | `UNKNOWN` (cannot read internal Three.js camera matrix without source injection) | — | — | low |

---

## M4 — Island-to-Island Transition

| Metric | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| Adjacent `01→02` DOM `scrollY` | `720 → 1,440` px in `353` ms; best fit **`springCrit` (RMS `0.029`)** (`power2Out`: `0.059`, `power3Out`: `0.077`); max step `96 px`, `0` teleports | ms / px / RMS | `n=1` | high |
| Adjacent `01→02` 3D camera visual glide | Boat turns & departs immediately (`t=0.32s`), wide bay visible mid-flight (`t=0.65s`), arrives `t=1.07s`, settles `~1.43s`, big white shoreline title fades in `~1.77s`, `location.hash` updates at `1,533.9` ms | s | `n=1` (`12` frames) | medium |
| Jump `01→05` (`4` stops, `2,880 px`) | DOM `scrollY` jumps in 1 frame (`step=2,880 px`), **3D camera glides smoothly** over `~1.6–2.1 s` with zero visual snap; destination card fades in early (`t=0.67s`); `hash` updates at `780.4` ms | ms / s | `n=1` (`12` frames) | medium |
| Pull-back / altitude during move | Moderate aerial sweep revealing neighbor islands & open sea between stops (exact FOV/Y delta `UNKNOWN`) | visual | `n=2` | medium |
| Card & big title timing | Card switches/fades in **before** camera lands (`~0.65s`); white shoreline island title fades in **after** arrival (`~1.4–1.8s`) | s | `n=2` | high |
| Next island props visibility | Always live in the 3D scene (seen across the bay on the horizon before departing) | behaviour | `n=2` | high |
| Exact roll/tilt angle during turn | `UNKNOWN` (appears near `0°` or very slight bank) | — | — | low |

---

## M5 — Boat & `"Take the helm"`

| Metric | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| Boat hull + driver bbox (`Makerfern`) | Red/yellow accent core `49×56 px` (`3.8%W × 7.8%H`); full white boat hull visually `~110–130 px W × ~60 px H` (`~9–10%W × ~8%H`) | px / % | `n=1` | medium |
| Rest position vs island | Foreground edge right off the pier/shoreline (bottom-left on left-islands, bottom-right on right-islands), facing roughly along the harbor curve | visual | `n=2` | high |
| Idle vertical bob | amplitude `12.17` px (`min 574.85`, `max 599.18`), dominant period **`2.56` s** (`0.39 Hz`) — likely mixes bob + subtle hull pitch | px / s | `n=236` frames | medium |
| Travel wake | Expanding paired twin curved **white V-ribbons** trailing continuously behind stern | visual | `n=1` (`ms-sheet-m5-helm.png`) | high |
| `"Take the helm"` mode | Unlocks free-sail **chase camera** behind boat (`WASD`), top-left compass HUD (`342°  20.8 kn  6.0 m`), top-right **`Regatta` (`0/10 0.0s`) + `Boost`** bar, jump ramps & buoy race gates, dashed course breadcrumb | UI / mode | `n=2` sheets | high |
| Boat-to-camera lag / exact speed curve fit | `UNKNOWN` (requires world-space boat centroid isolated from wave foam) | — | — | low |

---

## M6 — Last Tab (`#credits`) & `#house`

| Item | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| `#house` | Central hub island inside the ring (`cx=0.539, cy=0.631`); dock hosts Regatta course buoys/start ramp in helm mode | hub stop | `n=1` | high |
| `#credits` layout | High-altitude aerial overview behind a single centered wide card (`Fourteen tools, one maker.`); `X of 14 islands visited` + dot-ring mini-map top-right; 4-column district directory; maker row + email `Copy` + LinkedIn + X; tech footnote | DOM layout | `n=1` | high |
| End CTAs | `Sail again` (orange primary → `href="#start"`, resets `sy=0`, clears hash), `Open the chart`, `Take the helm`, `Quests` | controls | `n=1` | high |

---

## M7 — Chart View

| Metric | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| Transition in/out | Smooth pitch-up / zoom-out (`~1.0–1.5 s`, `ms-sheet-m7-chart.png`); water dims to sea-chart palette, district labels fade in at `~2.3s` | s | `n=1` (`16` frames) | medium |
| Label style | White rectangular rounded pill buttons (`h=33 px`, `w=68–116 px`) with dark text, clickable to jump directly to any island | px / DOM | `n=15` | high |
| Controls | Bottom bar switches `Chart` → `Close the chart` + `Browse by job` + `Take the helm` + `Sound off` + corner `Quests` | DOM | `n=1` | high |
| Exact camera height / easing | `UNKNOWN` (no internal camera handle) | — | — | low |

---

## M8 — Consistency Under Fast Input

| Test | Final State | DOM `scrollY` Behavior | Visual 3D Result | Policy |
| --- | --- | --- | --- | --- |
| Rapid 5 clicks (`01→06`, `80 ms` spacing) | `#fairsize` (`sy=4,320`), hash updated `2,027 ms` | Jumped `1,422` & `1,372 px` in single frames | Smooth retargeted sweep past `OfferVet` into `Fairsize` (`ms-sheet-m8b-rapid5.png`), zero stuck lock | **Last-click-wins retarget** |
| Mid-trip reverse (`01→04→01`, `380 ms`) | `#makerfern` (`sy=720`), hash `357→757 ms` | Jumped `2,160 px` | Clean return to start | **Retarget (no lock)** |
| Hash jump mid-trip (`01→06`, `#pencilhop` at `300 ms`) | `#pencilhop` (`sy=7,920`), hash `322 ms` | Jumped `3,600 px` | Clean arrival on `#pencilhop` | **Retarget (hash authoritative)** |
| Hold `ArrowDown` (`1.5 s`) | `#cuescribe` (`sy=1,440`) | Stepped **exactly 1 chapter** | Single clean glide | **One step per press** |

---

## M9 — Frame Pacing & Quality

| Metric | Value | Unit | Samples | Confidence |
| --- | --- | --- | --- | --- |
| Idle frame delta | `p50 = 16.7`, `p95 = 16.8`, `p99 = 16.9`, `max = 17.0` (`210/211` in `15–18 ms`) | ms | `n=211` | high |
| Transition frame delta (`01→02`) | `p50 = 16.7`, `p95 = 16.8`, `p99 = 16.9`, `max = 16.9` (`192/193` in `15–18 ms`) | ms | `n=193` | high |
| DPR / adaptive resolution | `dpr = 1.0`, canvas backing stayed `1280×720` throughout idle & transitions (no dynamic downscale observed) | px / dpr | `n=1` | high |

---

## M10 — Extras That Shape the Feel

- **Left tick rail:** `14` horizontal ticks (`x=31`, `34×22 px`, pitch `22 px`), orange active highlight, direct jump on click (`n=14`, confidence `high`).
- **Ambient motion:** Gliding seagulls, drifting clouds, seasonal petals/leaves, subtle whale fluke in bay, water contour ripples & twinkling star glints, top-right Day/`Night` toggle (`n=1`, confidence `high`).
- **Audio:** `AudioContext: true`, `0` external audio files fetched (synthesized Web Audio), muted by default (`Sound off`, `n=1`, confidence `high`).
- **Quests panel:** Collectible passport drawer (`0 of 8 stamped` — `Landfall`, `The house`, `After dark`, `Coast explorer`, `Seven wrecks`, `All fourteen`, `The regatta`, `Say hello`) rewarding exploration of day/night, secret islets, and the regatta.

---

## 1. Parameter Map (Onto Our World)

| Target System | Parameter | Target Value | Source | Confidence |
| --- | --- | --- | --- | --- |
| `world.js` / `chapters.js` | Archipelago layout & spacing | Curved loop/arc around open bay (norm adj `~0.215`, keep `2–3` neighbors visible on horizon) | M2 | high |
| `world.js` | Island visual scale & framing | Island bbox `~38–44%W × ~40–45%H` at rest, alternating left/right with `~27–30%W` card | M3 | high |
| `CameraRig.jsx` | Pitch & horizon | `~22–28°` pitch (horizon upper third `y ≈ 0.07–0.35` depending on shot) | M3 | medium |
| `CameraRig.jsx` | Idle camera sway / pointer parallax | Keep `0` pointer parallax; ambient world motion carries life | M3 | medium |
| `CameraRig.jsx` | Travel duration & easing | Card/scroll response `~350 ms` (`springCrit`); 3D camera glide `~1.1–1.5 s` adjacent, `~1.6–2.1 s` multi-stop | M4 | high |
| `CameraRig.jsx` | Card vs title reveal timing | Card fades in early (`~0.5–0.7 s`), floating island label after arrival (`~1.4–1.8 s`) | M4 | high |
| `BoatRig.jsx` | Boat size & idle bob | `~8–10%W × ~8%H`, idle bob period `~2.6 s` (subtle damped heave) | M5 | medium |
| `BoatRig.jsx` | Wake | Twin continuous V-ribbon wake trailing stern (not sparse squares) | M5 | high |
| Loader | Intro sequence | Progress % card with chapter fan → chart zoom-in → pitch-down into harbor (`~3–6 s` fast local assets) | M1 | high |
| Credits / last chapter | End card design | High-altitude aerial overview + wide summary/directory card + `Sail again` → `#start` | M6 | high |
| `inputController.js` | Fast-input policy | Last-click-wins retargeting (no stuck lock), 1 step per held arrow key | M8 | high |

---

## 2. Differences Table (Ranked by Visual Impact × Risk)

| Rank | Area | `mingshendu.com` | Ours (`world.js`, `chapters.js`, `CameraRig.jsx`, `BoatRig.jsx`) | Recommended Change | Impact / Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | **World sightlines & layout** | Elliptical bay loop (`14` islands + central hub), `2–4` neighbor islands visible across every shot | Straight X line (`550 u`, `110 u` spacing), only `2` interactive islands + `1` lighthouse + `3` small islets | Curve our 6 stops gently into a crescent bay & add distant scenic backdrops so every stop frames foreground + far islands | **Very High / Medium** |
| 2 | **Boat wake & scale** | Continuous twin curved V-ribbon wake; `~9–10%W` crisp boat foreground | `16` instanced square quads (`BoatRig.jsx`), paused bob while moving, `Medium/High` only | Upgrade wake to twin smooth fading ribbon strips + slightly refine bob period (`3.0 s → 2.6 s`) | **High / Low** |
| 3 | **Fast-input policy** | Last-click-wins instant retarget, no lock | Lock until `85%` of `1.8–3.3 s` trip (`inputController.js` / `CameraRig.jsx`) | Allow clean retarget from live `boatU` at any progress (keeping our retarget test green) | **High / Low** |
| 4 | **Loading → harbor intro** | Fan-of-cards loader → top-down chart → pitch-down into harbor | Instant canvas mount onto `Hi` stop | Optional quick chart-zoom intro (skip under reduced motion, keep `< 2 s`) | **High / Medium** |
| 5 | **Final chapter & Chart** | Aerial zoomed-out Credits directory (`Sail again`) + toggleable Chart overview | Open-sea floating Contact badges; no Chart overview | Add optional lightweight Chart button jumping between our 6 stops; keep Contact interactive badges or pair with compact `"Sail again"` link | **Medium / Low** |
| 6 | **Travel pacing & card timing** | Fast `~1.1–1.4 s` glide; card enters early (`~0.65 s`), shoreline label on arrival | `1.8–3.3 s` `power2.inOut`, card waits until `78%` settled | Trim adjacent trip slightly (`~1.3–1.6 s`) & overlap card entrance earlier | **Medium / Low** |
| 7 | **Free-sail `"Take the helm"`** | Chase cam `WASD` + buoys/ramps + Regatta | Tour only (fixed spline) | Optional Phase-next bonus feature (defer until core polish complete) | **High / High** |
| 8 | **Ambient life** | Gulls, clouds, drifting petals, whale, day/night toggle, Quests | Static sea + bobbing boat + particles | Add a few low-poly instanced gulls + clouds + optional day/night preset | **Medium / Low** |
| 9 | **Frame pacing** | `p95 = 16.8 ms` (`60 fps` steady, `dpr=1`) | Already hits `Low 47 / Med 94 / High 100` draw calls; keep budgets tight | Keep `dpr` & draw calls capped so real GPUs stay locked at `60 fps` | **Low / Low** |

---

## 3. UNKNOWNs & Proposed Defaults

| Unknown | Why | Proposed Default |
| --- | --- | --- |
| Exact internal camera FOV & distance | No Three.js camera reference exposed | Keep `fov = 45°` desktop (`55°` portrait), `~24°` pitch on islands |
| Exact intro camera easing curve | Only visual luminance/frame diffs available | `power3.inOut` pitch-down over `1.4 s` (skips under reduced motion) |
| Exact boat-to-camera lag during tour travel | Hull foam merges with bright shoreline pixels | Keep `0.10 s` boat lead (`CameraRig.jsx`) |
| Exact roll/tilt angle during turns | Too small to isolate visually from wave motion | Keep `0°` camera roll, subtle `±2–3°` boat heel |
| Exact per-island Chart radius ratio | Coastal props overlap foam rings in Chart | Maintain `≥ 10 u` route-to-island clearance |
| Mobile (`390×844`) layout behavior | Study scoped to `1280×720` budget | Keep our portrait framing (`fov 55°`, vertical separation) |
