# Wanderburg Codex — SPEC

How the app is built. Product scope: `PRD.md`. Work order: `PLAN.md`. Game rules: `../_wb_extract/code/procedural/`.

## 1. Architecture
Static vanilla SPA (no framework, no bundler): `index.html`, `styles.css`, `app.js` (+ `js/*.js` modules if it grows),
`data/data.js` (`window.WB = {...}`, the only data file), `sw.js`, `assets/`. Hash routes `#/<view>[/<id>]`.
Phone first; desktop widens the same layout.

## 2. Data pipeline
1. **Extract side** — `_wb_extract/tools/build_app_data.py` reads `data/tables/*.json`, `data/localization/en.json`,
   `assets/sprites/_sprites.json` and writes `_wb_extract/data/app/*.json`: one file per entity kind, every field
   already resolved (names, enum names, refs to ids, sprite names). Game logic decisions live here, with the system-doc
   section they come from.
2. **App side** — `wb-codex/tools/build_data.py [--strict]` reads `../_wb_extract/data/app/*.json`, ships art through
   the kit `tools/app/assets.py` `Shipper` (lossless WebP, provenance in `data/provenance.json`), writes
   `data/data.js`, `precache-list.json`, and runs `tools/app/stamp_cache.py`. Guards: dangling ids, missing art,
   duplicate ids, data over budget → errors; `--strict` exits non-zero.

## 3. Data model (`window.WB`)
| Key | Rows | Main fields |
|---|---|---|
| `vehicles` | body × rank (Tower / Spider / Tank, ranks 0–3) | id, type, rank, name, desc, stats{maxHP, maxVelocity, maxNitro, nitroConsumptionRate, nitroRegenRate, rigidBodyMass, magnetScale, collectorRadius, vehicleSizeRank, canAbsorbVehiclesOfSizeRank, …}, choices{A,B} → bonus sheets, slots{front,side,back,top,crew,captain} |
| `bonusSheets` | 20 | id, title, desc, maxHP, maxVelocity, addedMaxNitro, addedNitroRegen, addedMass, magnetRange |
| `modules` | normal 20 (+ Laser Mage) + crew 6 + captains 14 | id (moduleID or prefab), name, desc, descActive, icon, slot, kind (normal/crew/captain), active{dmg, cd, dur, ammo, size[base,max], speed[base,max], range}, auto{…}, chains{cooldown[], passive[], ultimate[]}, legendary[2], special[[0A,0B],[1A,1B]], unlock |
| `upgrades` | 458 | id, module, type (cooldown/passive/ultimate/legendary/special), tier, name, desc, core[ids], optional[ids], fields{…arrays of 4…}, next[] |
| `artifacts` | 87 | id, name, desc (filled), descRaw, icon, tags[], rare, pool (common/rare/fallback/none), unlock, effects[{field, op, value}], codeNote (where text ≠ code) |
| `enemies` | prefab agents (vehicles, units, structures) | id, name, kind, hp, speed, damage, resistances, sizeRank, absorbable, drops, boss? |
| `bosses` | 13 used | id, name, biome, hp, phases[], deathShockwave |
| `biomes` | 9 | id, name, desc, damageMult per stage, silverFactor, unlockQuest, enemyPools |
| `quests`, `unlockables` | 58, 95 | id, text, goal, reward, gate, price |
| `tags` | InfoTag set | id, name, icon, colour |
| `mechanics` | constants | rarity base weights + luck scaling, tier weights [100,99,95,87,75], cooldown floors, size/speed curve k, XP curve, slot factors defaults, ArtifactSystem defaults |

## 4. Planner math (all from code; cite in code comments)
- Vehicle: `VM.GenerateVehicle` (01 §1.2) + A/B sheets additive (01 §1.3) + artifact deltas (01 §1.4).
- Module cooldown: `max(0.5 | 0.1, base × slotF / max(0.01, 1 + Σreduction))`, slotF not for crew/captain (02 §1.3).
- Size/speed: `base × (1 + (max/base − 1) × (1 − e^(−0.00693 × pts)))`, pts = artifact extra + upgrade points (02 §1.5).
- Damage: `(base + flat) × slotDamageFactor`, typed artifact factor by projectile type; Teleporter auto uses top
  factor; Top Mortar no slot factor (02 §1.6, 03 §1.2, 05 §9).
- Upgrade apply: table 02 §3.4; value index = rarity (0–3); core 1 + optional = rarity count.
- Artifacts: ArtifactSystem defaults from its constructor; each artifact adds its value × F (05 §6, §10).

## 5. Assets
Sprites from `_wb_extract/assets/sprites/` (cut by kit `unity_sprites.py`); UI frames from the `WanderburgUI_*`,
`Frame_Tier*`, `HPHUD_*` sprites; font Atkinson Hyperlegible (woff2 subset from the extract's `Font/`). Only art the
data references ships; every file has provenance.

## 6. UI conventions
Build-first planner home; overlays for selection (fixed size, scroll kept, Escape/Back closes one layer); indexes as
list + detail overlay; `<select>` for short choices (A-lean-selection); magnitude bars per field (A-magnitude-bars);
tabular numbers; FEATURES flags for unfinished views (A-feature-toggle).
