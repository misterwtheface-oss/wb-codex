# Wanderburg Codex — PLAN

Phases from `PRD.md` § 3. Tick items as they land; log details in `Progress.md`.

## P0 — live baseline
- [ ] P0.1 Extract side: `_wb_extract/tools/build_app_data.py` → `data/app/*.json` (vehicles, bonusSheets, modules,
      upgrades, artifacts + effects table, enemies, bosses, biomes, quests, unlockables, tags, mechanics)
- [ ] P0.2 App data build: `tools/build_data.py --strict` (Shipper art, provenance, data.js, precache, stamp)
- [ ] P0.3 Skeleton: index.html, styles.css (game UI frames, Atkinson), app.js router + overlays + Back, sw.js
- [ ] P0.4 Indexes: list + detail for every entity kind; search; deep links
- [ ] P0.5 Planner: vehicle + rank + A/B, slots → module overlay, upgrades with rarity + rolled stats, artifacts,
      live stats, saved builds
- [ ] P0.6 Checks: phone screenshots (`tools/app/shot.py`), flow/back check, offline check (`pwa_check.mjs`)
- [ ] P0.7 Repo + Pages deploy (auto on push), pre-commit stamp hook

## P1 — fidelity and associations
- [ ] Captain effects (code read of captain components)
- [ ] Amplifiers, typed damage per projectile type, homing exception, luck odds readout, boost-time stats
- [ ] Association edges (synergy-graph skill) and cross-links in detail cards
- [ ] Mechanics appendix (tables first, prose toggle)

## P2
- [ ] DPS estimates; draft helper; languages; audio
