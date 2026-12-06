# Wanderburg Codex — PRD

Approved by the user 2026-12-06 ("Full codex with planner and reference indexes"). Source of truth for what the app is.

## 1. Purpose
A public, phone-first web codex for **Wanderburg** (Randwerk, Steam app 3624140) built entirely from the
`_wb_extract` datamine: a **planner** that computes a build's live stats with the game's own formulas, **reference
indexes** for every game entity, and a **mechanics appendix** that states the hidden rules. Every number traces to
decoded game code or data (rule A-tags-from-code); nothing is guessed from tooltips.

## 2. Users and jobs
- A player mid-run or between runs: "what does this module do at epic rarity", "which artifacts help my build",
  "how fast is my cannon after three cooldown upgrades", "what does this boss do".
- A theorycrafter: compare builds, see exact formulas, see where the in-game text is wrong.

## 3. Scope
### P0 — live baseline
- Data build from the extract with guards (unresolved refs, missing art, provenance; `--strict`).
- **Indexes** (searchable lists, detail cards, deep links): Vehicles, Modules (+ captains), Upgrades, Artifacts,
  Enemies, Bosses, Biomes, Quests & unlocks, Tags.
- **Planner (home screen)**: vehicle body + rank + A/B choices → vehicle stats; slots (front, side, back, top, crew,
  captain) → module overlay; per module the upgrade chains (cooldown / automatic / ability tiers 1–5) with rarity and
  rolled stats, legendary and special picks → live module stats (damage, cooldown, duration, ammo, size, speed per
  ability); artifacts (each once) → applied to vehicle and module stats. Saved builds in localStorage.
- Game-native look (rule A-game-ui), phone first, overlays, layer-aware Back, service worker, cache busting.
- Deployed live on GitHub Pages (`misterwtheface-oss/wb-codex`), auto-deploy on push.

### P1 — fidelity and associations
- Full stat simulation details: amplifier factors, typed-damage multipliers per projectile type, homing exception,
  luck → rarity odds readout, boost-time effects, captain effects (needs a code read of captain components).
- Association edges cited from code (what boosts what: artifact → stat → module), via the synergy-graph skill.
- **Mechanics appendix**: rarity and luck, tier weights, XP curve and level offers, damage pipeline, status effects,
  difficulty per biome, run payout, known game quirks. Tables first, prose behind a toggle (rule A-appendix-explainers).

### P2 — nice to have
- DPS estimates per module; upgrade-offer draft helper; other languages (the game ships 15); FMOD audio previews.

## 4. Non-goals
- No save editor, no mod distribution, no game code or raw data in the public repo (rule G-extract-not-in-app).
- No account or server; everything is static.

## 5. Success
- Every entity in the game data appears in an index with its real numbers and art.
- A planner build reproduces the game's numbers for cooldown, damage, size/speed and vehicle stats (worked examples in
  the system docs match exactly).
- Phone use is comfortable; no scroll jumps; Back closes one layer.

## 6. Decisions
- Name **Wanderburg Codex**; folder `wb-codex`; repo `misterwtheface-oss/wb-codex`.
- Font: the game's UI face **Atkinson Hyperlegible** for all text; the game's blackletter heading face is not used
  (rule A-sans-serif).
- Analytics beacon and installability (manifest) stay off until the user calls it a public release (rule A-analytics).
