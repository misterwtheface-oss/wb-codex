/* app.js — Wanderburg Codex UI. Views: planner (home) + reference indexes; details and pickers open in one overlay
   stack (fixed size, scroll kept, Back closes one layer). Data: window.WB (data/data.js), math: window.WBCalc. */
(function () {
  "use strict";
  const WB = window.WB, C = window.WBCalc, IDX = C.IDX;
  const FEATURES = { appendix: false };                     // rule A-feature-toggle: P1 views stay hidden
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (v, d = 2) => {
    if (v === null || v === undefined || v === "") return "—";
    if (v === Infinity) return "∞";
    if (typeof v !== "number") return esc(v);
    const r = Math.round(v * 10 ** d) / 10 ** d;
    return r.toLocaleString("en-US", { maximumFractionDigits: d });
  };
  const pct = (v) => fmt(v * 100, 1) + "%";
  const img = (src, cls = "ico", alt = "") => (src ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy">` : `<span class="${cls}"></span>`);
  const RN = C.RARITY;
  const SLOT_ORDER = ["front", "side", "top", "back", "crew", "captain"];
  const SLOT_NAME = { front: "Front", side: "Side", top: "Top", back: "Back", crew: "Crew", captain: "Captain" };
  const VEH_TYPES = ["Tower", "Spider", "Tank"];
  const vehName = (type) => {
    const v = C.body(type, 0);
    return (v && IDX.unlockables[v.unlock] && IDX.unlockables[v.unlock].name) || type;
  };
  const price = (unlockId) => {
    const u = IDX.unlockables[unlockId];
    return u && u.price ? `${fmt(u.price, 0)} silver` : null;
  };

  /* ---------------------------------------------------------------- game UI pieces + font (stamped paths) */
  const root = document.documentElement;
  for (const [k, v] of Object.entries(WB.ui)) root.style.setProperty(`--ui-${k}`, `url("${v}")`);
  for (const [w, src] of [["400", WB.fonts.regular], ["700", WB.fonts.bold]]) {
    if (!src) continue;
    const f = new FontFace("Atkinson", `url("${src}") format("woff2")`, { weight: w, display: "swap" });
    f.load().then((ff) => document.fonts.add(ff)).catch(() => {});
  }

  /* ---------------------------------------------------------------- build state (localStorage) */
  const KEY = "wbc.build", SAVES = "wbc.saves";
  const fresh = () => ({ type: "Tower", rank: 0, choices: {}, slots: {}, mods: {}, artifacts: [] });
  let build;
  try { build = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || "null") || {}); } catch (e) { build = fresh(); }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(build)); } catch (e) {} };
  const saves = () => { try { return JSON.parse(localStorage.getItem(SAVES) || "{}"); } catch (e) { return {}; } };

  function slotList(veh) {
    const out = [];
    for (const s of SLOT_ORDER) for (let i = 0; i < (veh.slots[s] || 0); i++) out.push([s, i]);
    return out;
  }
  function installed() {
    const v = C.body(build.type, build.rank);
    const ids = [];
    for (const [s, i] of slotList(v)) {
      const id = (build.slots[s] || [])[i];
      if (id && IDX.modules[id]) ids.push(id);
    }
    return ids;
  }

  /* ---------------------------------------------------------------- overlay stack with layer-aware Back */
  const ovRoot = $("#overlay-root");
  const stack = [];          // [{title, render: () => html, bind?: (el) => void}]
  function openOv(layer) {
    stack.push(layer);
    history.pushState({ ov: stack.length }, "");
    drawOv();
  }
  function closeOv() { if (stack.length) history.back(); }
  addEventListener("popstate", () => {
    if (stack.length) { stack.pop(); drawOv(); }
    else route();
  });
  function drawOv(keepScroll) {
    if (!stack.length) {
      ovRoot.classList.add("hidden"); ovRoot.innerHTML = ""; ovRoot.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
      return;
    }
    const top = stack[stack.length - 1];
    const prev = keepScroll ? ($(".ovb", ovRoot) || {}).scrollTop || 0 : 0;
    ovRoot.innerHTML = `<div class="ov" role="dialog" aria-modal="true"><div class="ovh">${stack.length > 1 ? `<button class="back" data-act="back">‹ Back</button>` : ""}<h2>${top.title}</h2><button class="x" data-act="close" aria-label="Close"></button></div><div class="ovb">${top.render()}</div></div>`;
    ovRoot.classList.remove("hidden"); ovRoot.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    const b = $(".ovb", ovRoot);
    b.scrollTop = prev;
    if (top.bind) top.bind(b);
  }
  const refreshOv = () => drawOv(true);
  ovRoot.addEventListener("click", (e) => {
    if (e.target === ovRoot) { closeAll(); return; }
    const a = e.target.closest("[data-act]");
    if (a && a.dataset.act === "back") closeOv();
    if (a && a.dataset.act === "close") closeAll();
  });
  function closeAll() { const n = stack.length; if (n) history.go(-n); }
  addEventListener("keydown", (e) => { if (e.key === "Escape" && stack.length) closeOv(); });

  /* ---------------------------------------------------------------- navigation */
  const VIEWS = [["", "Planner"], ["vehicles", "Vehicles"], ["modules", "Modules"], ["upgrades", "Upgrades"],
    ["artifacts", "Artifacts"], ["enemies", "Enemies"], ["bosses", "Bosses"], ["biomes", "Biomes"], ["quests", "Quests"], ["tags", "Tags"]];
  const nav = $("#nav");
  nav.innerHTML = VIEWS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("");
  nav.addEventListener("change", () => { location.hash = "#/" + nav.value; });
  const main = $("#main");

  function route() {
    const [view, kind, id] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    nav.value = VIEWS.some(([k]) => k === view) ? view : "";
    if (!view) renderPlanner();
    else if (view === "bosses") renderList("bosses");
    else if (LISTS[view]) renderList(view);
    else renderPlanner();
    if (kind && id && DETAIL[kind] && !stack.length) openDetail(kind, id);
  }
  addEventListener("hashchange", () => { if (!stack.length) route(); });

  /* ---------------------------------------------------------------- planner */
  function renderPlanner() {
    const y = scrollY;
    const as = C.artifactSystem(build.artifacts);
    const v = C.vehicle(build, as);
    if (!v) { build = fresh(); persist(); return renderPlanner(); }
    const choiceRows = [];
    for (let st = 1; st <= build.rank; st++) {
      const sv = C.body(build.type, st);
      if (!sv || !sv.choiceA) continue;
      const a = IDX.bonus[sv.choiceA], b = IDX.bonus[sv.choiceB];
      const cur = build.choices[st] || "A";
      choiceRows.push(`<label class="row"><span class="muted">Tier ${st + 1} choice</span><select data-choice="${st}">
        <option value="A"${cur === "A" ? " selected" : ""}>${esc(a.title || "A")}: ${esc(sheetText(a))}</option>
        <option value="B"${cur === "B" ? " selected" : ""}>${esc(b.title || "B")}: ${esc(sheetText(b))}</option></select></label>`);
    }
    const slots = slotList(v).map(([s, i]) => {
      const id = (build.slots[s] || [])[i];
      const m = id && IDX.modules[id];
      if (!m) return `<button class="slot empty" data-slot="${s}:${i}"><span class="kind">${SLOT_NAME[s]}</span>+ ${SLOT_NAME[s]}</button>`;
      const ms = build.mods[id] || {};
      const lv = (ms.picks || []).length + ["legendary", "special0", "special1"].filter((k) => ms[k]).length;
      return `<button class="slot" data-slot="${s}:${i}"><span class="kind">${SLOT_NAME[s]}</span>${img(m.icon)}<span><b>${esc(m.name)}</b><br><span class="note">${m.kind === "captain" ? "Captain" : `Level ${lv + 1}`}</span></span></button>`;
    }).join("");
    const cards = installed().filter((id) => IDX.modules[id].kind !== "captain").map((id) => moduleCard(IDX.modules[id], as)).join("");
    const odds = C.rarityOdds(as.addedLuck || 0);
    const sv = saves();
    main.innerHTML = `
    <section class="panel"><div class="head">Vehicle</div>
      <div class="row">
        <select id="vtype" aria-label="Vehicle">${VEH_TYPES.map((t) => `<option value="${t}"${t === build.type ? " selected" : ""}>${esc(vehName(t))}</option>`).join("")}</select>
        <select id="vrank" aria-label="Tier">${[0, 1, 2, 3].map((r) => `<option value="${r}"${r === build.rank ? " selected" : ""}>Tier ${r + 1}</option>`).join("")}</select>
      </div>
      ${choiceRows.join("")}
      ${v.body.dataNote ? `<div class="codeNote">${esc(v.body.dataNote)}</div>` : ""}
      <div class="stats" style="margin-top:6px">
        ${stat("Max HP", fmt(v.maxHP, 0))}${stat("Top speed", fmt(v.maxVelocity, 1))}${stat("Boost speed", fmt(v.boostSpeed, 1))}
        ${stat("Max nitro", fmt(v.maxNitro, 0))}${stat("Nitro use /s", fmt(v.nitroUse, 2))}${stat("Nitro regen /s", fmt(v.nitroRegen, 2))}
        ${stat("Boost time", fmt(v.boostTime, 1) + " s")}${stat("Full refill", fmt(v.refillTime, 1) + " s")}${stat("Turn rate", fmt(v.turn, 2))}
        ${stat("Mass", fmt(v.mass, 0))}${stat("Magnet range", fmt(v.magnet, 1))}${stat("Size rank", fmt(v.sizeRank, 0))}
      </div>
    </section>
    <section class="panel"><div class="head">Slots</div><div class="slots">${slots}</div></section>
    ${cards ? `<section class="mods">${cards}</section>` : ""}
    <section class="panel"><div class="head">Artifacts <span class="sub">${build.artifacts.length}</span><span class="grow"></span><button class="btn small" id="addart">+ Add</button></div>
      <div class="arts">${build.artifacts.map((id) => { const a = IDX.artifacts[id]; return a ? `<button class="art" data-art="${esc(id)}">${img(a.icon, "", a.name)}<span>${esc(a.name)}</span></button>` : ""; }).join("") || `<span class="note">None</span>`}</div>
      <div class="note" style="margin-top:6px">Upgrade rarity odds at luck ${fmt(as.addedLuck || 0, 3)}: ${odds.map((p, i) => `<span class="r${i}">${RN[i]} ${pct(p)}</span>`).join(" · ")}</div>
    </section>
    <section class="panel flat"><div class="head">Builds</div>
      <div class="row"><input id="savename" type="text" placeholder="Name" style="flex:1;min-width:120px;background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:6px 8px">
        <button class="btn small" id="save">Save</button></div>
      <div class="row" style="margin-top:6px"><select id="saves" style="flex:1">${Object.keys(sv).length ? Object.keys(sv).map((n) => `<option>${esc(n)}</option>`).join("") : "<option value=''>No saved builds</option>"}</select>
        <button class="btn small" id="load">Load</button><button class="btn small" id="del">Delete</button><button class="btn small red" id="reset">New</button></div>
    </section>
    <footer>Numbers come from Wanderburg's decoded game code and data. Fan-made; not affiliated with Randwerk.</footer>`;
    scrollTo(0, y);
  }
  const stat = (k, v) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`;
  function sheetText(s) {
    const p = [];
    if (s.maxHP) p.push(`+${s.maxHP} HP`);
    if (s.maxVelocity) p.push(`${s.maxVelocity > 0 ? "+" : ""}${s.maxVelocity} speed`);
    if (s.addedMaxNitro) p.push(`+${s.addedMaxNitro} nitro`);
    if (s.addedNitroRegen) p.push(`+${s.addedNitroRegen} regen`);
    if (s.addedMass) p.push(`+${s.addedMass} mass`);
    if (s.magnetRange) p.push(`+${s.magnetRange} magnet`);
    return p.join(", ");
  }
  function abRows(st, both) {
    const rows = [["Damage", (x) => fmt(x.dmg, 2)], ["Cooldown", (x) => fmt(x.cdReal, 2) + " s"], ["Duration", (x) => fmt(x.dur, 2)],
      ["Ammo", (x) => fmt(x.ammo, 2)], ["Size", (x) => (x.size ? fmt(x.size, 2) : "—")], ["Speed", (x) => (x.speed ? fmt(x.speed, 2) : "—")]];
    return `<table><tr><th></th>${both.map(([n]) => `<th class="n">${n}</th>`).join("")}</tr>${rows.map(([n, f]) => `<tr><td class="muted">${n}</td>${both.map(([, x]) => `<td class="n">${x ? f(x) : "—"}</td>`).join("")}</tr>`).join("")}</table>`;
  }
  function moduleCard(m, as) {
    const r = C.module(m, build.mods[m.id] || {}, as);
    const cols = [];
    if (r.active) cols.push(["Ability", r.active]);
    if (r.auto) cols.push(["Automatic", r.auto]);
    return `<section class="panel modcard"><div class="head">${img(m.icon, "ico sm")}<span>${esc(m.name)}</span><span class="sub">${SLOT_NAME[m.slot]}</span><span class="grow"></span><button class="btn small" data-edit="${esc(m.id)}">Upgrades</button></div>${abRows(r, cols)}</section>`;
  }

  main.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "vtype") { build.type = t.value; build.choices = {}; persist(); renderPlanner(); }
    else if (t.id === "vrank") { build.rank = +t.value; persist(); renderPlanner(); }
    else if (t.dataset.choice) { build.choices[t.dataset.choice] = t.value; persist(); renderPlanner(); }
  });
  main.addEventListener("click", (e) => {
    const t = e.target.closest("button,[data-open]");
    if (!t) return;
    if (t.dataset.slot) { const [s, i] = t.dataset.slot.split(":"); pickModule(s, +i); }
    else if (t.dataset.edit) editModule(t.dataset.edit);
    else if (t.dataset.art) openDetail("artifacts", t.dataset.art, true);
    else if (t.id === "addart") pickArtifact();
    else if (t.id === "save") {
      const n = ($("#savename").value || "").trim() || `Build ${Object.keys(saves()).length + 1}`;
      const sv = saves(); sv[n] = build; localStorage.setItem(SAVES, JSON.stringify(sv)); renderPlanner();
    } else if (t.id === "load") {
      const sv = saves(), n = $("#saves").value;
      if (sv[n]) { build = Object.assign(fresh(), JSON.parse(JSON.stringify(sv[n]))); persist(); renderPlanner(); }
    } else if (t.id === "del") {
      const sv = saves(), n = $("#saves").value;
      if (sv[n]) { delete sv[n]; localStorage.setItem(SAVES, JSON.stringify(sv)); renderPlanner(); }
    } else if (t.id === "reset") { build = fresh(); persist(); renderPlanner(); }
  });
  // detail links anywhere outside the overlay (the overlay binds its own); also handles synthesised test clicks
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-open]");
    if (!t || e.composedPath().includes(ovRoot)) return;   // overlay clicks are handled (and re-rendered) by the overlay
    const i = t.dataset.open.indexOf(":");
    openDetail(t.dataset.open.slice(0, i), t.dataset.open.slice(i + 1));
  });

  /* module picker for a slot */
  function pickModule(slot, i) {
    const inUse = new Set(installed());
    const cur = (build.slots[slot] || [])[i];
    const opts = WB.modules.filter((m) => m.slot === slot && (m.id === cur || !inUse.has(m.id)));
    openOv({
      title: `${SLOT_NAME[slot]} slot`,
      render: () => `<div class="list">${cur ? `<button class="item" data-pick=""><span class="t">Empty this slot</span></button>` : ""}${opts.map((m) => `<button class="item" data-pick="${esc(m.id)}">${img(m.icon)}<span><span class="t">${esc(m.name)}</span><br><span class="d">${esc(m.desc || "")}</span></span>${price(m.unlock) ? `<span class="right">${price(m.unlock)}</span>` : ""}</button>`).join("")}</div>`,
      bind: (el) => el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-pick]");
        if (!b) return;
        build.slots[slot] = build.slots[slot] || [];
        build.slots[slot][i] = b.dataset.pick || null;
        persist(); closeOv(); renderPlanner();
      }),
    });
  }

  /* artifact picker */
  function pickArtifact() {
    let q = "";
    const draw = () => {
      const own = new Set(build.artifacts);
      const rows = WB.artifacts.filter((a) => !own.has(a.id) && (!q || (a.name + " " + (a.desc || "")).toLowerCase().includes(q)))
        .sort((a, b) => a.name.localeCompare(b.name));
      return rows.map((a) => `<button class="item" data-add="${esc(a.id)}">${img(a.icon)}<span><span class="t">${esc(a.name)}</span>${a.rare ? ` <span class="pill r2">Rare</span>` : ""}<br><span class="d">${esc(a.desc || "")}</span></span></button>`).join("") || `<p class="note">No match.</p>`;
    };
    openOv({
      title: "Add artifact",
      render: () => `<input type="search" id="aq" placeholder="Search artifacts" value="${esc(q)}"><div class="list" id="al" style="margin-top:8px">${draw()}</div>`,
      bind: (el) => {
        $("#aq", el).addEventListener("input", (e) => { q = e.target.value.toLowerCase(); $("#al", el).innerHTML = draw(); });
        el.addEventListener("click", (e) => {
          const b = e.target.closest("[data-add]");
          if (!b) return;
          build.artifacts.push(b.dataset.add); persist(); closeOv(); renderPlanner();
        });
      },
    });
  }

  /* module upgrade editor */
  const KIND_NAME = { cooldown: "Cooldown", passive: "Automatic", ultimate: "Ability" };
  function editModule(id) {
    const m = IDX.modules[id];
    const ms = (build.mods[id] = build.mods[id] || { picks: [], staleR: 0 });
    const chainPicks = (kind) => ms.picks.filter((p) => IDX.upgrades[p.u] && IDX.upgrades[p.u].kind === kind);
    const render = () => {
      const as = C.artifactSystem(build.artifacts);
      const r = C.module(m, ms, as);
      const cols = [];
      if (r.active) cols.push(["Ability", r.active]);
      if (r.auto) cols.push(["Automatic", r.auto]);
      let h = `<div class="panel flat">${abRows(r, cols)}<div class="note">Cooldowns are real seconds after slot and artifact factors (floor 0.5 s ability, 0.1 s automatic). Damage includes slot boosters; damage-type bonuses (cannonball, arrow, magic, melee) are not added yet.</div></div>`;
      for (const kind of ["cooldown", "passive", "ultimate"]) {
        const chain = m.chains[kind] || [];
        if (!chain.length) continue;
        const picks = chainPicks(kind);
        h += `<div class="chain"><h3 class="sec">${KIND_NAME[kind]} <select data-levels="${kind}" aria-label="${KIND_NAME[kind]} upgrades taken">${[...Array(chain.length + 1).keys()].map((n) => `<option value="${n}"${n === picks.length ? " selected" : ""}>${n} of ${chain.length}</option>`).join("")}</select></h3>`;
        picks.forEach((p) => {
          const u = IDX.upgrades[p.u];
          const sel = [...C.selected(u, p)];
          const rolls = u.type === "cooldown" ? "" : (u.core.length > 1 ? `<select data-core="${esc(p.u)}">${u.core.map((c) => `<option${sel.includes(c) && c === (p.core || u.core[0]) ? " selected" : ""}>${c}</option>`).join("")}</select>` : `<span class="note">${u.core[0] || ""}</span>`) +
            [...Array(Math.min(p.r, u.optional.length)).keys()].map((k) => { const curOpt = sel.filter((x) => x !== (p.core || u.core[0]))[k]; return ` <select data-opt="${esc(p.u)}:${k}">${u.optional.map((o) => `<option${o === curOpt ? " selected" : ""}>${o}</option>`).join("")}</select>`; }).join("");
          h += `<div class="upg"><span class="rar r${p.r}">${u.tier}</span><span class="lbl">${esc(u.name || u.id)} <span class="note">${rolls}</span></span><select data-rar="${esc(p.u)}">${RN.map((n, i) => `<option value="${i}"${i === p.r ? " selected" : ""}>${n}</option>`).join("")}</select></div>`;
        });
        h += `</div>`;
      }
      if (m.kind === "normal") {
        const opt = (ids, key, label) => `<label class="row" style="margin-top:6px"><span class="muted" style="min-width:90px">${label}</span><select data-flag="${key}" class="grow"><option value="">None</option>${ids.filter(Boolean).map((u) => `<option value="${esc(u)}"${ms[key] === u ? " selected" : ""}>${esc((IDX.upgrades[u] || {}).name || u)}</option>`).join("")}</select></label>`;
        h += `<h3 class="sec">Level 5 / 10 / 15 picks</h3>${opt(m.special[0], "special0", "Special (5)")}${opt(m.legendary, "legendary", "Legendary (10)")}${opt(m.special[1], "special1", "Special (15)")}
          <label class="row" style="margin-top:6px"><span class="muted" style="min-width:90px">Leftover rarity</span><select data-stale>${RN.map((n, i) => `<option value="${i}"${i === (ms.staleR || 0) ? " selected" : ""}>${n}</option>`).join("")}</select></label>
          <p class="note">In the game, legendary and special picks reuse the rarity and stats left over from the previous upgrade screen; the planner applies their cooldown part at the leftover rarity.</p>`;
      }
      h += `<p><button class="btn small" data-open="modules:${esc(m.id)}">Module details</button></p>`;
      return h;
    };
    const commit = () => { persist(); refreshOv(); renderPlanner(); };
    openOv({
      title: esc(m.name),
      render,
      bind: (el) => {
        el.addEventListener("change", (e) => {
          const t = e.target;
          if (t.dataset.levels) {
            const kind = t.dataset.levels, n = +t.value, chain = m.chains[kind];
            const keep = chainPicks(kind).slice(0, n);
            for (let k = keep.length; k < n; k++) keep.push({ u: chain[k], r: 1 });
            ms.picks = ms.picks.filter((p) => !IDX.upgrades[p.u] || IDX.upgrades[p.u].kind !== kind).concat(keep);
          } else if (t.dataset.rar) { const p = ms.picks.find((x) => x.u === t.dataset.rar); p.r = +t.value; }
          else if (t.dataset.core) { const p = ms.picks.find((x) => x.u === t.dataset.core); p.core = t.value; p.opt = (p.opt || []).filter((o) => o !== t.value); }
          else if (t.dataset.opt) {
            const [u, k] = t.dataset.opt.split(":"); const p = ms.picks.find((x) => x.u === u);
            const up = IDX.upgrades[u]; const cur = [...C.selected(up, p)].filter((x) => x !== (p.core || up.core[0]));
            cur[+k] = t.value; p.opt = [...new Set(cur)];
          } else if (t.dataset.flag) ms[t.dataset.flag] = t.value || null;
          else if ("stale" in t.dataset) ms.staleR = +t.value;
          commit();
        });
        el.addEventListener("click", (e) => { const b = e.target.closest("[data-open]"); if (b) { const j = b.dataset.open.indexOf(":"); openDetail(b.dataset.open.slice(0, j), b.dataset.open.slice(j + 1)); } });
      },
    });
  }

  /* ---------------------------------------------------------------- indexes */
  const tagHtml = (tags) => (tags || []).map((t) => { const tg = WB.tags.find((x) => x.id === t); return `<span class="tag">${tg && tg.icon ? `<img src="${esc(tg.icon)}" alt="">` : ""}${esc(tg ? tg.name : t)}</span>`; }).join(" ");
  const bossRows = () => WB.enemies.filter((e) => e.boss);
  const LISTS = {
    vehicles: { rows: () => WB.vehicles, name: (v) => `${vehName(v.type)} · Tier ${v.rank + 1}`, sub: (v) => v.desc || "", right: (v) => `${fmt(v.stats.maxHP, 0)} HP`, bar: (v) => v.stats.maxHP, sort: [["Name", null], ["Max HP", (v) => -v.stats.maxHP], ["Top speed", (v) => -v.stats.maxVelocity]] },
    modules: { rows: () => WB.modules, icon: (m) => m.icon, name: (m) => m.name, sub: (m) => `${SLOT_NAME[m.slot]}${m.kind === "normal" ? "" : " · " + m.kind} — ${m.desc || ""}`, right: (m) => price(m.unlock) || "", group: (m) => m.kind, sort: [["Name", null], ["Slot", (m) => SLOT_ORDER.indexOf(m.slot)]] },
    upgrades: { rows: () => WB.upgrades, name: (u) => u.name || u.id, sub: (u) => `${(IDX.modules[u.module] || WB.modules.find((m) => m.id === u.module) || {}).name || u.module || "?"} · ${u.kind} ${u.tier ? "T" + u.tier : ""} — ${u.desc || ""}`, right: () => "", sort: [["Module", (u) => (u.module || "") + (u.kind || "") + String(u.tier).padStart(2, "0")], ["Name", null]] },
    artifacts: { rows: () => WB.artifacts, icon: (a) => a.icon, name: (a) => a.name, sub: (a) => a.desc || "", right: (a) => [a.rare ? "Rare" : a.pool === "fallback" ? "Fallback" : a.pool === "none" ? "Not offered" : "", price(a.unlock) || ""].filter(Boolean).join(" · "), sort: [["Name", null], ["Pool", (a) => a.pool + a.name]] },
    enemies: { rows: () => WB.enemies.filter((e) => !e.boss), name: (e) => e.name, sub: (e) => `${e.kind} · ${e.side}${e.overtime ? " · overtime" : ""}`, right: (e) => `${fmt(e.maxHP, 0)} HP`, bar: (e) => e.maxHP, sort: [["Max HP", (e) => -e.maxHP], ["Name", null]] },
    bosses: { rows: bossRows, name: (e) => e.name, sub: (e) => (e.biomes || []).map((b) => `${(IDX.biomes[b.biome] || {}).name || b.biome} T${b.tier + 1}`).join(", ") || e.id, right: (e) => `${fmt(e.maxHP, 0)} HP`, bar: (e) => e.maxHP, kind: "enemies", sort: [["Max HP", (e) => -e.maxHP], ["Name", null]] },
    biomes: { rows: () => WB.biomes, name: (b) => b.name, sub: (b) => b.desc || "", right: (b) => `Difficulty ${b.skulls}/5 · silver ×${b.silverFactor}`, sort: [["Order", () => 0]] },
    quests: { rows: () => WB.quests, name: (q) => q.text || q.id, sub: (q) => [q.persistent ? "Persistent" : "One run", q.silver ? `${q.silver} silver` : "", q.unlocksItemPrefab ? "Unlocks an item" : "", q.unlocksBiome ? "Unlocks a biome" : ""].filter(Boolean).join(" · "), right: () => "", sort: [["Order", () => 0]] },
    tags: { rows: () => WB.tags, icon: (t) => t.icon, name: (t) => t.name, sub: (t) => `${WB.artifacts.filter((a) => a.tags.includes(t.id)).length} artifacts · ${WB.modules.filter((m) => (m.tags || []).includes(t.id)).length} modules`, right: () => "", sort: [["Order", () => 0]] },
  };
  const listState = {};
  function renderList(view) {
    const L = LISTS[view];
    const st = (listState[view] = listState[view] || { q: "", sort: 0 });
    const y = scrollY;
    main.innerHTML = `<div class="toolbar"><input type="search" id="q" placeholder="Search ${view}" value="${esc(st.q)}"><select id="sort" aria-label="Sort">${L.sort.map(([n], i) => `<option value="${i}"${i === st.sort ? " selected" : ""}>${n}</option>`).join("")}</select></div><div class="list" id="lst"></div>`;
    const draw = () => {
      let rows = L.rows().filter((r) => !st.q || (L.name(r) + " " + L.sub(r)).toLowerCase().includes(st.q));
      const key = L.sort[st.sort][1];
      rows = rows.slice().sort((a, b) => {
        if (key) { const x = key(a), z = key(b); if (x < z) return -1; if (x > z) return 1; }
        return String(L.name(a)).localeCompare(String(L.name(b)));
      });
      const max = L.bar ? Math.max(1, ...rows.map(L.bar)) : 0;      // A-magnitude-bars: share of the shown maximum
      $("#lst").innerHTML = rows.map((r) => `<button class="item" data-open="${L.kind || view}:${esc(r.id)}">${L.icon ? img(L.icon(r)) : ""}<span class="grow"><span class="t">${esc(L.name(r))}</span><br><span class="d">${esc(L.sub(r))}</span></span><span class="right">${esc(L.right(r))}${L.bar ? `<div class="bar"><i style="width:${(100 * L.bar(r)) / max}%"></i></div>` : ""}</span></button>`).join("") || `<p class="note">No match.</p>`;
    };
    draw();
    $("#q").addEventListener("input", (e) => { st.q = e.target.value.toLowerCase(); draw(); });
    $("#sort").addEventListener("change", (e) => { st.sort = +e.target.value; draw(); });
    scrollTo(0, y);
  }

  /* ---------------------------------------------------------------- detail overlays */
  function openDetail(kind, id) {
    const D = DETAIL[kind];
    const row = (IDX[kind] || {})[id] || (kind === "biomes" ? IDX.biomes[id] : null);
    if (!D || !row) return;
    openOv({ title: esc(D.title(row)), render: () => `<div class="detail">${D.body(row)}</div>`,
      bind: (el) => el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-open]");
        if (b) { const j = b.dataset.open.indexOf(":"); openDetail(b.dataset.open.slice(0, j), b.dataset.open.slice(j + 1)); return; }
        const rm = e.target.closest("[data-remove-art]");
        if (rm) { build.artifacts = build.artifacts.filter((x) => x !== rm.dataset.removeArt); persist(); closeOv(); renderPlanner(); }
      }) });
  }
  const link = (kind, id, text) => `<a href="javascript:void 0" data-open="${kind}:${esc(id)}">${esc(text)}</a>`;
  const FIELD = { newBaseActiveDamage: "Ability base damage (replaces)", addedFlatDamage: "Ability damage +", addedActiveDuration: "Ability duration +",
    addedActiveAmmo: "Ability ammo +", addedActiveSize: "Ability size points +", addedActiveSpeed: "Ability speed points +",
    newBasePassiveDamage: "Automatic base damage (replaces)", passiveFlatDamageAdded: "Automatic damage +", addedPassiveDuration: "Automatic duration +",
    addedPassiveAmmo: "Automatic ammo +", addedAutoSize: "Automatic size points +", addedAutoSpeed: "Automatic speed points +",
    addedCooldown: "Ability cooldown reduction +", addedPassiveCooldown: "Automatic cooldown reduction +" };
  function upgradeTable(u) {
    const rows = Object.entries(u.fields).filter(([k, v]) => FIELD[k] !== undefined);
    if (!rows.length) return `<p class="note">No numeric change (effect handled by the module's own code).</p>`;
    return `<table><tr><th></th>${RN.map((n, i) => `<th class="n r${i}">${n}</th>`).join("")}</tr>${rows.map(([k, v]) => `<tr><td>${FIELD[k]}</td>${RN.map((_, i) => `<td class="n">${Array.isArray(v) ? fmt(v[i], 3) : fmt(v, 3)}</td>`).join("")}</tr>`).join("")}</table>`;
  }
  function abTable(m) {
    const cols = [];
    if (m.active) cols.push(["Ability", m.active]);
    if (m.auto) cols.push(["Automatic", m.auto]);
    if (!cols.length) return "";
    const rows = [["Damage", "dmg"], ["Cooldown", "cd"], ["Duration", "dur"], ["Ammo", "ammo"], ["Size (base–max)", "size"], ["Speed (base–max)", "speed"]];
    return `<table><tr><th></th>${cols.map(([n]) => `<th class="n">${n}</th>`).join("")}</tr>${rows.map(([n, k]) => `<tr><td class="muted">${n}</td>${cols.map(([, x]) => `<td class="n">${Array.isArray(x[k]) ? (x[k][0] || x[k][1] ? `${fmt(x[k][0])}–${fmt(x[k][1])}` : "—") : fmt(x[k])}</td>`).join("")}</tr>`).join("")}</table>`;
  }
  const DETAIL = {
    vehicles: { title: (v) => `${vehName(v.type)} · Tier ${v.rank + 1}`, body: (v) => {
      const ranks = WB.vehicles.filter((x) => x.type === v.type);
      const keys = [["Max HP", "maxHP"], ["Top speed", "maxVelocity"], ["Max nitro", "maxNitro"], ["Nitro use /s", "nitroConsumptionRate"], ["Nitro regen /s", "nitroRegenRate"], ["Mass", "rigidBodyMass"], ["Magnet", "magnetScale"], ["Pickup radius", "collectorRadius"], ["Size rank", "vehicleSizeRank"], ["Turn rate", "rotVelocityFlatMultiplier"]];
      return `<p>${esc(v.desc || "")}</p>${v.dataNote ? `<div class="codeNote">${esc(v.dataNote)}</div>` : ""}
        <div class="sec">Stats by tier</div><table><tr><th></th>${ranks.map((r) => `<th class="n">T${r.rank + 1}</th>`).join("")}</tr>${keys.map(([n, k]) => `<tr><td class="muted">${n}</td>${ranks.map((r) => `<td class="n">${fmt(r.stats[k])}</td>`).join("")}</tr>`).join("")}</table>
        <div class="sec">Slots</div><p>${SLOT_ORDER.filter((s) => v.slots[s]).map((s) => `${SLOT_NAME[s]} ×${v.slots[s]}`).join(" · ")}</p>
        <div class="sec">Tier choices</div><table>${ranks.filter((r) => r.choiceA).map((r) => `<tr><td>T${r.rank + 1}</td><td>${["choiceA", "choiceB"].map((c) => { const s = IDX.bonus[r[c]]; return s ? `<b>${esc(s.title)}</b>: ${esc(sheetText(s))}` : "—"; }).join("<br>")}</td></tr>`).join("")}</table>
        ${price(v.unlock) ? `<p class="note">Unlock: ${price(v.unlock)}</p>` : ""}`;
    } },
    modules: { title: (m) => m.name, body: (m) => {
      const ch = Object.entries(m.chains || {}).map(([k, ids]) => `<div class="sec">${KIND_NAME[k]} upgrades</div><div class="list">${ids.map((u) => `<button class="item" data-open="upgrades:${esc(u)}"><span class="rar r0">${IDX.upgrades[u].tier}</span><span class="grow"><span class="t">${esc(IDX.upgrades[u].name || u)}</span><br><span class="d">${esc(IDX.upgrades[u].desc || "")}</span></span></button>`).join("")}</div>`).join("");
      const ex = [...m.legendary, ...m.special.flat()].filter(Boolean);
      const gate = WB.quests.find((q) => q.unlocksItem && q.unlocksItem === m.unlock);
      return `<div class="hero">${img(m.icon, "ico lg")}<div><h3>${esc(m.name)}</h3><div class="muted">${SLOT_NAME[m.slot]} · ${m.kind}</div><div class="chips">${tagHtml(m.tags)}</div></div></div>
        <p>${esc(m.desc || "")}</p>${m.dataNote ? `<div class="codeNote">${esc(m.dataNote)}</div>` : ""}${abTable(m)}${ch}
        ${ex.length ? `<div class="sec">Legendary and special</div><div class="list">${ex.map((u) => `<button class="item" data-open="upgrades:${esc(u)}"><span class="grow"><span class="t">${esc((IDX.upgrades[u] || {}).name || u)}</span><br><span class="d">${esc((IDX.upgrades[u] || {}).desc || "")}</span></span><span class="right">${(IDX.upgrades[u] || {}).kind}</span></button>`).join("")}</div>` : ""}
        ${price(m.unlock) ? `<p class="note">Unlock: ${price(m.unlock)}${gate ? ` · after quest “${esc(gate.text)}”` : ""}</p>` : ""}${m.kind === "captain" ? `<p class="note">Captain effects are coded in separate components; exact numbers are planned for a later update.</p>` : ""}`;
    } },
    upgrades: { title: (u) => u.name || u.id, body: (u) => {
      const m = WB.modules.find((x) => x.id === u.module);
      return `<p>${esc(u.desc || "")}</p><p class="muted">${m ? link("modules", m.id, m.name) : esc(u.module || "")} · ${esc(u.kind)}${u.tier ? ` · tier ${u.tier}` : ""}</p>
        ${u.core.length ? `<p class="note">Always rolls: ${u.core.join(" or ")}${u.optional.length ? ` · extra rolls (Uncommon 1, Rare 2, Epic 3) from: ${u.optional.join(", ")}` : ""}</p>` : ""}
        ${upgradeTable(u)}${u.next.length ? `<div class="sec">Unlocks next</div><p>${u.next.map((n) => link("upgrades", n, (IDX.upgrades[n] || {}).name || n)).join(", ")}</p>` : ""}`;
    } },
    artifacts: { title: (a) => a.name, body: (a) => {
      const owned = build.artifacts.includes(a.id);
      return `<div class="hero">${img(a.icon, "ico lg")}<div><h3>${esc(a.name)}</h3><div class="chips">${tagHtml(a.tags)} ${a.rare ? `<span class="pill r2">Rare</span>` : ""}</div></div></div>
        <p>${esc(a.desc || "")}</p>${a.codeNote ? `<div class="codeNote">${esc(a.codeNote)}</div>` : ""}
        ${a.effects.length ? `<div class="sec">Effect (from code)</div><table>${a.effects.map((e) => `<tr><td>${esc(e.field)}</td><td class="n">${e.op === "cut" ? "×≈" + fmt(1 - e.value, 2) + ` (floor ${e.floor})` : "+" + fmt(e.value, 3)}</td></tr>`).join("")}</table>` : ""}
        <p class="note">Offered from: ${a.pool === "common" ? `common pool (1 in ${Math.round(1 / (a.weight || 1))})` : a.pool === "rare" ? `rare pool (1 in ${Math.round(1 / (a.weight || 1))})` : a.pool === "fallback" ? "fallback when the pools run dry" : "not in any offer pool"}${price(a.unlock) ? ` · unlock ${price(a.unlock)}` : ""}</p>
        ${owned ? `<button class="btn small red" data-remove-art="${esc(a.id)}">Remove from build</button>` : ""}`;
    } },
    enemies: { title: (e) => e.name, body: (e) => {
      const where = WB.biomes.flatMap((b) => b.stages.filter((s) => s.pool.includes(e.id) || s.overtimePool.includes(e.id) || s.boss === e.id).map((s) => `${link("biomes", b.id, b.name)} ${s.endless ? "endless" : "T" + (s.tier + 1)}${s.boss === e.id ? " (boss)" : s.overtimePool.includes(e.id) && !s.pool.includes(e.id) ? " (overtime)" : ""}`));
      return `${e.nameDerived ? `<p class="note">Name taken from the game's internal object name.</p>` : ""}
        <div class="stats">${stat("Max HP", fmt(e.maxHP, 0))}${stat("Speed", fmt(e.speed, 1))}${stat("Power", fmt(e.powerValue, 0))}${stat("Absorbable", e.absorbable ? "size " + e.absorbtionSizeRank : "no")}
        ${stat("Fire res.", pct(e.fireResistance || 0))}${stat("Stun res.", pct(e.stunResistance || 0))}${stat("Slow res.", pct(e.slowResistance || 0))}${stat("Knock-up res.", pct(e.knockUpResistance || 0))}
        ${stat("Silver drop", fmt(e.silverDropCount, 0))}${stat("Gold drop", fmt(e.resDrop, 0))}</div>
        ${e.deathShockwave ? `<p class="note">On death: every enemy within ${fmt(e.deathShockwave.radius, 0)} loses ${fmt(e.deathShockwave.maxHpPct, 0)}% of its max HP.</p>` : ""}
        ${where.length ? `<div class="sec">Appears in</div><p>${where.join(", ")}</p>` : ""}`;
    } },
    biomes: { title: (b) => b.name, body: (b) => `<p>${esc(b.desc || "")}</p><p class="muted">Difficulty ${b.skulls} of 5 (shown in game; it changes nothing) · post-run silver ×${b.silverFactor}</p>
      <div class="sec">Stages</div><table><tr><th>Stage</th><th class="n">Damage taken ×</th><th class="n">Boss at</th><th class="n">Overtime</th><th>Boss</th></tr>${b.stages.map((s) => `<tr><td>${s.endless ? "Endless" : "T" + (s.tier + 1)}</td><td class="n">${fmt(s.damageMult)}</td><td class="n">${s.endless ? "—" : fmt(s.bossAt, 0) + " s"}</td><td class="n">${s.endless ? "—" : fmt(s.overtimeAt, 0) + " s"}</td><td>${!s.endless && s.boss && IDX.enemies[s.boss] ? link("enemies", s.boss, IDX.enemies[s.boss].name) : "—"}</td></tr>`).join("")}</table>
      <div class="sec">Enemies</div>${b.stages.filter((s) => !s.endless).map((s) => `<p><b>T${s.tier + 1}</b>: ${s.pool.map((e) => (IDX.enemies[e] ? link("enemies", e, IDX.enemies[e].name) : esc(e))).join(", ")}</p>`).join("")}
      ${b.quests.length ? `<div class="sec">Quests</div><p>${b.quests.map((q) => (IDX.quests[q] ? link("quests", q, IDX.quests[q].text || q) : esc(q))).join("<br>")}</p>` : ""}` },
    quests: { title: (q) => q.id, body: (q) => `<p>${esc(q.text || "")}</p><div class="stats">${stat("Goal", fmt(q.goal, 0))}${stat("Silver", fmt(q.silver, 0))}${stat("Kept between runs", q.persistent ? "yes" : "no")}</div>
      ${q.unlocksItem && IDX.unlockables[q.unlocksItem] ? `<p>Unlocks for purchase: <b>${esc(IDX.unlockables[q.unlocksItem].name || q.unlocksItemPrefab)}</b></p>` : ""}${q.unlocksBiome ? `<p>Unlocks a biome.</p>` : ""}
      ${q.sharesIdWith ? `<div class="codeNote">Shares its quest ID with ${q.sharesIdWith.map((x) => esc(x)).join(", ")}: finishing one finishes both (game data bug).</div>` : ""}` },
    tags: { title: (t) => t.name, body: (t) => `<div class="sec">Artifacts</div><div class="list">${WB.artifacts.filter((a) => a.tags.includes(t.id)).map((a) => `<button class="item" data-open="artifacts:${esc(a.id)}">${img(a.icon, "ico sm")}<span class="t">${esc(a.name)}</span></button>`).join("") || `<p class="note">None</p>`}</div>
      <div class="sec">Modules</div><div class="list">${WB.modules.filter((m) => (m.tags || []).includes(t.id)).map((m) => `<button class="item" data-open="modules:${esc(m.id)}">${img(m.icon, "ico sm")}<span class="t">${esc(m.name)}</span></button>`).join("") || `<p class="note">None</p>`}</div>
      <p class="note">Artifacts with tags are only offered when one of your installed modules carries a matching tag.</p>` },
  };
  IDX.tags = Object.fromEntries(WB.tags.map((t) => [t.id, t]));
  route();
})();
