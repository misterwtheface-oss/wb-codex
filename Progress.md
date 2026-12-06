# Wanderburg Codex — Progress

Read first in a new session: `PLAN.md` (what is next), then the newest entry below.

## 2026-12-06 — session 1
- Plan approved by the user: full codex with planner and reference indexes. PRD / SPEC / PLAN written.
- Data source: `_wb_extract` (full decompile, 386 JSON tables, six cited system docs).
- P0 built and live: https://misterwtheface-oss.github.io/wb-codex/ (repo misterwtheface-oss/wb-codex, Pages from main).
  Data: the datamine's `tools/build_app_data.py` -> `data/app/*.json` -> `tools/build_data.py --strict` (0 errors;
  data.js 413 KB; 149 icons, 19 game UI pieces, Atkinson woff2). Vehicles = the loadout catalog (Tower / Spider / Tank,
  tiers 1-4); Train and the "(Starter, Vanilla)" Tower copy are unused bodies.
- Planner math verified against the system docs' worked examples (side cannon 5 epic cooldowns 15 -> 6.667 s; size
  curve 100 pts = half-way; luck 1 odds 28.4/42.4/20.9/8.3; Tank T4 DEF/DEF/MOV 700 HP).
- Checks: phone screenshots of planner, editor and four detail views; Back closes one layer per press (flow.py).
  Fixed on the way: detail opened twice from inside overlays (detached target), shared vehicle unlock IDs (price now
  from the shop entry), skull glyph missing from the font.
- Open: P1 list in PLAN.md (damage-type bonuses first, then captains, appendix, associations).
