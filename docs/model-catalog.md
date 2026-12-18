# 3D Model Catalog (`3d/` -> `public/models/`)

Raw source folders inspected (`3d/` is gitignored and never shipped):
- `3d/Pirate/GLB format/` — 72 `.glb` files + `Textures/colormap.png` (`10,061` bytes). `3d/Pirate/Previews/` — 72 matching `.png` previews. **Unmatched: 0.**
  - Note: Every Pirate `.glb` references `"uri": "Textures/colormap.png"`. That texture is copied to `public/models/Textures/colormap.png` so models render coloured with zero 404s.
- `3d/Nature/GLTF format/` — 329 `.glb` files (embedded flat materials, zero external textures). `3d/Nature/Side/` — 322 `.png` previews.
  - **GLBs without preview PNG (7, ignored):** `ground_grass`, `ground_pathCornerSmall`, `ground_pathOpen`, `ground_pathSide`, `ground_riverCornerSmall`, `ground_riverOpen`, `ground_riverSide`.
  - **PNGs without GLB:** 0.

## Selected Models (`22` GLBs + `Textures/colormap.png` = `798.3 KB`, cap `<= 25` / `< 3 MB`)

| File | Kit | What it is | Raw Size (W×H×D) | Tris | Rough Size | Best Use |
| --- | --- | --- | --- | --- | --- | --- |
| `ship-medium.glb` | Pirate | Two-masted wooden sailing ship with sails | 4.80×9.96×10.60 | 1723 | large | Main player boat (normalized `3.2` units long) |
| `palm-detailed-bend.glb` | Pirate | Curved detailed tropical palm tree | 2.88×4.25×3.22 | 482 | medium | Island beaches & shorelines |
| `palm-detailed-straight.glb` | Pirate | Upright detailed tropical palm tree | 3.22×4.21×3.22 | 482 | medium | Island foliage canopy |
| `palm-bend.glb` | Pirate | Simplified curved palm tree | 2.88×4.25×3.22 | 338 | medium | Distant islets / filler foliage |
| `tree_oak.glb` | Nature | Low-poly broadleaf oak tree (embedded color) | 0.64×1.23×0.74 | 196 | small raw | Upper grass terrace tree variety |
| `rocks-a.glb` | Pirate | Clustered hexagonal grey basalt rocks | 5.11×2.90×4.39 | 264 | medium | Stack rock ring & island outcrops |
| `rocks-b.glb` | Pirate | Tall stepped hexagonal grey basalt stack | 4.44×3.65×4.70 | 300 | medium | Stack rock ring & cliff accents |
| `rocks-c.glb` | Pirate | Low grey stone outcrop | 3.64×2.30×3.67 | 232 | small-med | Shoreline & archipelago rocks |
| `rocks-sand-a.glb` | Pirate | Warm sandstone hexagonal rock cluster | 5.11×3.21×4.39 | 552 | medium | Beach outcrops & distant islets |
| `structure-roof.glb` | Pirate | Timber stilts hut with thatched roof | 3.09×3.40×3.23 | 348 | medium | Hi island landmark hut |
| `structure.glb` | Pirate | Timber lookout platform frame | 2.50×2.20×2.50 | 276 | medium | Dockside shed / About terrace prop |
| `tent_detailedClosed.glb` | Nature | Red explorer A-frame tent (embedded color) | 0.87×0.56×0.64 | 228 | small raw | About / camp island accent |
| `tower-complete-large.glb` | Pirate | Tall stone tower with blue conical roof | 3.63×10.22×3.63 | 604 | large | Distant Projects lighthouse landmark (+ beacon) |
| `tower-complete-small.glb` | Pirate | Smaller stone battlement turret | 3.35×6.78×3.66 | 650 | large | Distant Certificates archipelago landmark |
| `structure-platform-dock.glb` | Pirate | Wide wooden dock platform with posts | 2.50×1.31×2.51 | 324 | medium | Island boat pier |
| `structure-platform-dock-small.glb` | Pirate | Narrow wooden pier extension | 1.90×1.31×2.51 | 312 | medium | Pier ramp / shore connector |
| `barrel.glb` | Pirate | Wooden barrel with iron bands | 1.34×1.23×1.34 | 148 | small | Pier & camp clutter |
| `crate.glb` | Pirate | Open wooden cargo crate | 1.08×0.77×1.31 | 76 | small | Pier cargo prop |
| `chest.glb` | Pirate | Rounded treasure chest with clasp | 1.27×0.76×1.78 | 232 | small | Island / Certificates accent prop |
| `flag-high-pennant.glb` | Pirate | Tall pole with fluttering pennant | 1.76×3.60×0.40 | 118 | small-tall | Pier beacon / island marker |
| `patch-grass-foliage.glb` | Pirate | Low grass mound with tufts | 5.27×0.56×4.11 | 300 | flat wide | Ground cover dressing |
| `campfire_stones.glb` | Nature | Stone-ring campfire base (embedded color) | 0.54×0.08×0.52 | 264 | small raw | Camp detail beside tent |

## Rejected / Unused Highlights (kept in `3d/` only)
- `ship-ghost.glb`, `ship-wreck.glb`, `ship-pirate-*.glb`, `ship-large.glb`: omitted to keep bundle lean and mood bright late-afternoon rather than pirate-combat themed.
- `cannon*.glb`, `castle-*.glb`, `hole.glb`, `bottle*.glb`: off-theme or unnecessary for the island showcase.
- `cliff_*`, `bridge_*`, `flower_*`, `tree_pine*` (Nature): omitted because procedural terraced islands + Pirate palms/rocks give stronger cohesion under the draw-call/triangle budget.
