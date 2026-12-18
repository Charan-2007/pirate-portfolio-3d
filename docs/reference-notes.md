# Reference Behaviour Notes (Phase 0 Best-Effort)

Visited via read-only browser check (10 tool calls total). Zero code, text, images, or assets were copied.

- **https://mingshendu.com** — Unreachable during check (`net::ERR_TIMED_OUT`, 10s navigation timeout). Continuing from the project spec (boat sails island-to-island, white contour water, following camera).
- **https://andreysol.in** (`https://www.andreysol.in/`) — Document title resolved, but navigation hit `OP_TIMEOUT` with no screenshot/interactive nodes available within the 10-call budget. Continuing from the project spec (grabbable/throwable physics items, floating social badges, fast eased transitions).
- **https://josesentis.com** — Loaded title (`EVAL_ISOLATED_TIMEOUT` kept the WebGL center canvas blank in headless view, so card curvature/drag inertia could not be measured). Observed behaviours from screenshots:
  - Bottom-left numbered vertical list (`01`–`10` + final entry) wraps cyclically.
  - Symmetric ~3-step horizontal indentation arc (~14px / ~28px / ~42px) peaking at the highlighted active item.
  - A single `mouse.wheel(0, 400)` rotated the active highlight forward by ~6 slots along the cyclic list.
