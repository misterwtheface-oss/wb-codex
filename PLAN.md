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

## Next steps (in order; written 2026-12-06 at the end of session 1)
1. **Damage-type bonuses** (biggest accuracy gap; the planner says it is missing).
   - Extract side: per module, the projectile type of its ability and automatic attack. Source: each module's
     `activeEffectPrefab` / `passiveAbilityPrefab` → that prefab's `ProjectileV2.myProjectileType` (cannonBall 0,
     arrow 1, magic 2, mine 3, melee 4, fire 5) in `data/tables/ProjectileV2.json`; also flag homing projectiles
     (03_combat §1.2–1.4: homing damage is booked at launch and skips the typed multipliers). Add `ptype` + `homing`
     to `active` / `auto` in `tools/build_app_data.py`; upgrades that replace the effect prefab can change the type.
   - App side: `calc.js` `module()` multiplies by `extra<Type>DamageFactor` (melee: speed + melee factor; mine and
     fire: none) unless homing; remove the "not added yet" note in `app.js`.
   - Check: a cannon with Iron Bullet shows ×1.15; a homing module (e.g. Crew Cannon) does not.
2. **Captain effects.** Read the 14 captain prefabs' extra components in `code/decomp/` (start from their
   prefab YAML in the extract: list every MonoBehaviour script on each captain), write a short `07_captains.md` system
   doc with cited numbers, then show the effect on each captain's detail card and apply stat effects in the planner.
3. **Mechanics appendix** (FEATURES.appendix, rule A-appendix-explainers): tables first, prose behind a toggle.
   Rarity + luck table (`calc.rarityOdds`), tier weights, XP curve (`calc.levelGold`) with new-module levels 3/12/24
   and specials 5/10/15, damage pipeline, status effects (burn / slow / stun numbers in 03 §4), biome damage
   multipliers, run payout (04 §4.6, 06 §2.1), and a "known game quirks" list gathered from the six system docs.
4. **Upgrade editor depth:** legendary/special fields that depend on leftover stats (02 §4), crew stat meanings
   (Merchants / Carpenters "ammo" = what?), amplifier artifacts (Next / Last Amplifier double the neighbour's factor).
5. **Associations** (synergy-graph skill, rule A-synergy-graph): artifact → stat → module edges from the effects table
   + module tags; "boosts this build" hints on artifact and module cards.
6. **P2:** DPS estimate per module (damage × ammo ÷ cooldown, per type), upgrade-offer draft helper (tier weights
   [100, 99, 95, 87, 75] + rarity odds), other languages (15 shipped; rerun the UnityPy string-table pass), FMOD audio.
7. **Public release** (only when the user says so): Cloudflare beacon on (index.html comment), installability
   (manifest + icons via `tools/app/pwa.py`), then `pwa_check.mjs` for the offline check.

How to work a step: rebuild data with `python ../_wb_extract/tools/build_app_data.py` then
`python tools/build_data.py --strict`; screenshots `python ../tools/app/shot.py . out.png --width 390`; Back check
`../tools/app/flow.py`; commit (the hook stamps the cache) and push: Pages redeploys by itself.

## P1 — fidelity and associations
- [ ] Damage-type bonuses per module projectile type (next step 1)
- [ ] Captain effects (next step 2)
- [ ] Mechanics appendix (next step 3)
- [ ] Upgrade editor depth: stale-attribute legendary/special fields, crew stat meanings, amplifiers (next step 4)
- [ ] Association edges and cross-links (next step 5)

## P2
- [ ] DPS estimates; draft helper; languages; audio (next step 6)
