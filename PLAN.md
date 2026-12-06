# Wanderburg Codex — PLAN

Phases from `PRD.md` § 3. Tick items as they land; log details in `Progress.md`.

## P0 — live baseline
- [x] P0.1 Extract side: `_wb_extract/tools/build_app_data.py` → `data/app/*.json` (vehicles, bonusSheets, modules,
      upgrades, artifacts + effects table, enemies, bosses, biomes, quests, unlockables, tags, mechanics)
- [x] P0.2 App data build: `tools/build_data.py --strict` (Shipper art, provenance, data.js, precache, stamp)
- [x] P0.3 Skeleton: index.html, styles.css (game UI frames, Atkinson), app.js router + overlays + Back, sw.js
- [x] P0.4 Indexes: list + detail for every entity kind; search; deep links
- [x] P0.5 Planner: vehicle + rank + A/B, slots → module overlay, upgrades with rarity + rolled stats, artifacts,
      live stats, saved builds
- [x] P0.6 Checks: phone screenshots (`tools/app/shot.py`), flow/back check. Offline check (`pwa_check.mjs`) waits for installability (manifest is off until public release)
- [x] P0.7 Repo + Pages deploy (auto on push), pre-commit stamp hook

## P1 — fidelity and associations
- [ ] Damage-type bonuses per module projectile type (cannonball / arrow / magic / melee; homing exception): the
      planner shows damage with slot boosters only and says so
- [ ] Per-upgrade picks for legendary/special gated fields (stale attributes), crew-specific stat meanings
- [ ] Captain effects (code read of captain components)
- [ ] Amplifiers, typed damage per projectile type, homing exception, luck odds readout, boost-time stats
- [ ] Association edges (synergy-graph skill) and cross-links in detail cards
- [ ] Mechanics appendix (tables first, prose toggle)

## P2
- [ ] DPS estimates; draft helper; languages; audio
