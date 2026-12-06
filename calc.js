/* calc.js — Wanderburg Codex planner math. Pure functions over window.WB; every formula reproduces decoded game code
   (section refs = ../_wb_extract/code/procedural/0N_*.md, addresses = GameAssembly.dll). No DOM here. */
(function () {
  "use strict";
  const WB = window.WB;
  const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));
  const IDX = {
    vehicles: byId(WB.vehicles), bonus: byId(WB.bonus), modules: byId(WB.modules), upgrades: byId(WB.upgrades),
    artifacts: byId(WB.artifacts), enemies: byId(WB.enemies), biomes: byId(WB.biomes), quests: byId(WB.quests),
    unlockables: Object.fromEntries(WB.unlockables.filter((u) => u.primary).map((u) => [u.id, u])),
  };
  const RARITY = WB.mech.rarityNames;                     // Common, Uncommon, Rare, Epic (index = value-array index)
  const SLOT_FACTOR_KEY = { front: "front", side: "side", back: "back", top: "top" };

  /* ArtifactSystem after the picked artifacts. Start = the scene object's saved values (exact decode); each artifact
     adds value × artifactFactor (05 §6). "cut" = field -= min(v, field - floor) (hourglasses, catalysts). */
  function artifactSystem(artifactIds) {
    const as = Object.assign({}, WB.mech.artifactSystem);
    for (const id of artifactIds || []) {
      const a = IDX.artifacts[id];
      if (!a) continue;
      const F = Math.max(0, a.factor ?? 1);
      for (const e of a.effects) {
        const v = Math.max(0, e.value) * F;
        if (e.op === "add") as[e.field] = (as[e.field] || 0) + v;
        else if (e.op === "cut") as[e.field] = as[e.field] - Math.min(v, as[e.field] - e.floor);
      }
    }
    return as;
  }

  function body(type, rank) {
    return WB.vehicles.find((v) => v.type === type && v.rank === rank);
  }

  /* Vehicle stats: VM.GenerateVehicle @ 1805fe8d0 (01 §1.2) + A/B sheets per stage 1..rank, additive
     (VP.ApplyVehicleChoices @ 180707d70, VM.AddBonusStats @ 1805fb040, 01 §1.3). choices[stage] = "A" | "B". */
  function vehicle(state, as) {
    const v = body(state.type, state.rank);
    if (!v) return null;
    const s = v.stats;
    const out = {
      body: v,
      maxHP: s.maxHP + (as.accumulatedExtraMaxHP || 0),
      maxVelocity: s.maxVelocity + Math.max(0, as.extraMaxSpeed || 0),
      maxNitro: s.maxNitro + Math.max(0, as.extraMaxNitro || 0),
      nitroUse: s.nitroConsumptionRate * as.boostFuelEfficiencyFactor,      // VM.BoostCheck @ 1805fbd10
      nitroRegen: s.nitroRegenRate * as.nitroRegenFactor,
      mass: s.rigidBodyMass, magnet: s.magnetScale, pickup: s.collectorRadius,
      sizeRank: s.vehicleSizeRank, absorbRank: s.canAbsorbVehiclesOfSizeRank, turn: s.rotVelocityFlatMultiplier,
      slots: v.slots, sheets: [],
    };
    for (let stage = 1; stage <= state.rank; stage++) {
      const sv = body(state.type, stage);
      const pick = (state.choices || {})[stage] || "A";
      const sheet = sv && IDX.bonus[pick === "B" ? sv.choiceB : sv.choiceA];
      if (!sheet) continue;
      out.sheets.push(sheet);
      out.maxHP += sheet.maxHP || 0;
      out.maxVelocity += sheet.maxVelocity || 0;
      out.maxNitro += sheet.addedMaxNitro || 0;
      out.nitroRegen += (sheet.addedNitroRegen || 0) * as.nitroRegenFactor;
      out.mass += sheet.addedMass || 0;
      out.magnet += sheet.magnetRange || 0;
    }
    out.boostTime = out.nitroUse > 0 ? out.maxNitro / out.nitroUse : Infinity;
    out.refillTime = out.nitroRegen > 0 ? out.maxNitro / out.nitroRegen : Infinity;
    // VM.Movement @ 180603be0 (01 §2.3): boosting target = S × 2 × extraBoostSpeedFactor, soft-capped at 2 × base maxVelocity
    // (step 11) soft cap: above 2 × maxVelocity while boosting, velocity is pulled back toward maxVelocity at ~1/s
    out.boostSpeed = out.maxVelocity * 2 * as.extraBoostSpeedFactor;
    out.boostCap = 2 * out.maxVelocity;
    return out;
  }

  /* Upgrade attributes rolled for a pick (02 §3.3): core = 1 of the core list, optional = rarity-many of the optional
     list. pick = {u, r, core, opt[]}; missing choices default to the first entries. */
  function selected(u, pick) {
    if (u.type !== "passive" && u.type !== "ultimate") return new Set();
    const core = pick.core && u.core.includes(pick.core) ? pick.core : u.core[0];
    const n = Math.min(pick.r, u.optional.length);
    let opt = (pick.opt || []).filter((x) => u.optional.includes(x)).slice(0, n);
    for (const x of u.optional) if (opt.length < n && !opt.includes(x)) opt.push(x);
    return new Set([core, ...opt].filter(Boolean));
  }

  const val = (arr, r) => (Array.isArray(arr) ? arr[r] ?? 0 : 0);

  /* Live module stats. m = module row, ms = {picks: [{u, r, core, opt}], legendary, special0, special1, staleR}.
     Upgrade arithmetic: Module2.UpgradeModule @ 180748e30 (02 §3.4); cooldown RecalculateCooldowns @ 180746400
     (02 §1.3); size/speed RecalculateSize/Speed @ 180746670/180746900 (02 §1.5); damage 02 §1.6. */
  function module(m, ms, as) {
    const A = m.active ? { dmg: m.active.dmg, flat: 0, cd: m.active.cd, red: 0, dur: m.active.dur, ammo: m.active.ammo,
      size: m.active.size, speed: m.active.speed, sizePts: 0, speedPts: 0 } : null;
    const P = m.auto ? { dmg: m.auto.dmg, flat: 0, cd: m.auto.cd, red: 0, dur: m.auto.dur, ammo: m.auto.ammo,
      size: m.auto.size, speed: m.auto.speed, sizePts: 0, speedPts: 0 } : null;
    const applied = [];
    const apply = (u, r, sel) => {
      const f = u.fields;
      const s = (i) => sel.has(i);
      if (A) {
        if (s("damage") && f.replacesBaseActiveDamage) A.dmg = f.newBaseActiveDamage;
        if (s("damage") && f.addsFlatDamage) A.flat += val(f.addedFlatDamage, r);
        if (s("duration") && f.improvesActiveDuration) A.dur += val(f.addedActiveDuration, r);
        if (s("ammo") && f.addsActiveAmmo) A.ammo += val(f.addedActiveAmmo, r);
        if (s("size") && f.addsActiveSize) A.sizePts += val(f.addedActiveSize, r);
        if (s("speed") && f.addsActiveSpeed) A.speedPts += val(f.addedActiveSpeed, r);
      }
      if (P) {
        if (s("damage") && f.replacesBasePassiveDamage) P.dmg = f.newBasePassiveDamage;
        if (s("damage") && f.addsPassiveFlatDamage) P.flat += val(f.passiveFlatDamageAdded, r);
        if (s("duration") && f.improvesPassiveDuration) P.dur += val(f.addedPassiveDuration, r);
        if (s("ammo") && f.addsPassiveAmmo) P.ammo += val(f.addedPassiveAmmo, r);
        if (s("size") && f.improvesAutoSize) P.sizePts += val(f.addedAutoSize, r);
        if (s("speed") && f.improvesAutoSpeed) P.speedPts += val(f.addedAutoSpeed, r);
      }
      if (f.changesCooldown) {                    // no attribute gate
        if (A) A.red += val(f.addedCooldown, r);
        if (P) P.red += val(f.addedPassiveCooldown, r);
      }
      applied.push({ u, r, sel: [...sel] });
    };
    for (const p of ms.picks || []) {
      const u = IDX.upgrades[p.u];
      if (u) apply(u, p.r, selected(u, p));
    }
    // Legendary / special picks reuse the rarity and attributes left over from the previous normal screen (02 §4);
    // the planner applies the ungated part (cooldown) at the chosen leftover rarity and lists the rest.
    const extra = [];
    if (ms.legendary) extra.push(ms.legendary);
    if (ms.special0) extra.push(ms.special0);
    if (ms.special1) extra.push(ms.special1);
    for (const id of extra) {
      const u = IDX.upgrades[id];
      if (u) apply(u, ms.staleR ?? 0, new Set());
    }
    const crewLike = m.kind !== "normal";
    const slotF = crewLike ? 1 : Math.max(0, as[SLOT_FACTOR_KEY[m.slot] + "SlotCooldownFactor"] ?? 1);
    const curve = (base, max, pts) => {
      if (!(base > 0) || !(max > 0)) return 0;
      return base * (1 + (max / base - 1) * (1 - Math.exp(-0.00693 * Math.max(0, pts))));
    };
    const dmgF = (which) => {
      if (crewLike) return 1;
      if (m.id === "top_mortar") return 1;                                     // Module2TopMortar: no slot factor
      if (m.id === "front_teleporter" && which === "auto") return as.topSlotDamageFactor;   // 02 §1.6 anomaly
      return as[SLOT_FACTOR_KEY[m.slot] + "SlotDamageFactor"] ?? 1;
    };
    const tick = 1 + (as.coolDownFactor || 0);          // VM.RefreshCooldownFactor @ 180607050 (not boosting)
    const autoRate = Math.max(0, as.autoAttackFactor) * (m.slot === "crew" ? Math.max(0, as.extraCrewSpeed) : 1);
    const out = { applied, slotF };
    if (A) {
      const cd = Math.max(0.5, Math.max(0, A.cd) * slotF / Math.max(0.01, 1 + A.red));
      out.active = { dmg: (A.dmg + A.flat) * dmgF("active"), base: A.dmg, flat: A.flat, cd, cdReal: cd / tick, red: A.red,
        dur: A.dur, ammo: A.ammo, size: curve(A.size[0], A.size[1], (as.extraModuleSizeStat || 0) + A.sizePts),
        speed: curve(A.speed[0], A.speed[1], (as.extraModuleSpeedStat || 0) + A.speedPts), sizePts: A.sizePts, speedPts: A.speedPts };
    }
    if (P) {
      const cd = Math.max(0.1, Math.max(0, P.cd) * (crewLike ? 1 : slotF) / Math.max(0.01, 1 + P.red));
      out.auto = { dmg: (P.dmg + P.flat) * dmgF("auto"), base: P.dmg, flat: P.flat, cd, cdReal: autoRate > 0 ? cd / autoRate : Infinity,
        red: P.red, dur: P.dur, ammo: P.ammo, size: curve(P.size[0], P.size[1], (as.extraModuleSizeStat || 0) + P.sizePts),
        speed: curve(P.speed[0], P.speed[1], (as.extraModuleSpeedStat || 0) + P.speedPts), sizePts: P.sizePts, speedPts: P.speedPts };
    }
    return out;
  }

  /* Rarity chances for a luck value: ModuleSelection.CalculateLuckWeights @ 1805e0360 (02 §3.2). */
  function rarityOdds(luck) {
    const M = WB.mech, B = M.luckBaseWeights;
    let w;
    if (luck >= 0) {
      const eff = (1 - Math.exp(-luck / Math.max(0.01, M.positiveLuckRamp))) * luck;
      w = B.map((b, i) => (eff * M.positiveLuckScaling[i] + 1) * b);
    } else {
      const a = -luck;
      w = B.map((b, i) => (i === 0 ? (a * M.negativeLuckScaling[0] + 1) * b : b / (a * M.negativeLuckScaling[i] + 1)));
    }
    const t = w.reduce((x, y) => x + y, 0);
    return w.map((x) => x / t);
  }

  /* Gold needed for player level L (GM.CheckProgress @ 1805c7040, 04 §4.4). */
  function levelGold(L) {
    if (L <= 5) return [30, 50, 70, 85, 100][L - 1];
    if (L <= 12) return 110 + 10 * (L - 6);
    if (L <= 37) return 180 + 5 * (L - 13);
    if (L <= 57) return 310 + 10 * (L - 38);
    return 500;
  }

  window.WBCalc = { IDX, RARITY, artifactSystem, vehicle, module, selected, rarityOdds, levelGold, body };
})();
