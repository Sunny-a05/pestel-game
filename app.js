// FUTURE FRAMES — screens and live sync. The device that creates a room is the Table screen; phones are players.
(() => {
  const C = window.PESTEL, G = window.GAME, L = G.LETTERS;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { } }
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ?p=2 gives this tab its own player, so one laptop can test several players.
  const slot = (new URLSearchParams(location.search).get("p") || "").replace(/[^\w-]/g, "").slice(0, 12);
  const K = k => "pestel." + k + (slot ? "." + slot : "");
  let myId = store.get(K("id"));
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2);
  if (!myId) { myId = uid(); store.set(K("id"), myId); }
  // Being the Table screen belongs to one browser tab, not the whole browser: another tab (or the same
  // phone later) that types the code becomes a player. It survives a refresh of that tab.
  const tabStore = {
    get: k => { try { return sessionStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { } }
  };
  let tableId = tabStore.get(K("table"));
  const newTableId = () => { tableId = "table-" + uid(); tabStore.set(K("table"), tableId); return tableId; };
  let code = null, state = null, version = 0, busy = false, pollT = null;
  const app = $("#app");

  // ---------------------------------------------------------------- Supabase REST
  const H = { apikey: C.SUPABASE_KEY, "Content-Type": "application/json" };
  const base = `${C.SUPABASE_URL}/rest/v1/${C.TABLE}`;
  async function getRoom(c) {
    const r = await fetch(`${base}?code=eq.${c}&select=state,version`, { headers: H, cache: "no-store" });
    if (!r.ok) throw new Error("net");
    return (await r.json())[0] || null;
  }
  async function createRoom(c, st) {
    const r = await fetch(base, { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ code: c, state: st, version: 1 }) });
    if (r.status === 409) return false;
    if (!r.ok) throw new Error("net");
    return true;
  }
  async function saveRoom(c, st, v) {
    const r = await fetch(`${base}?code=eq.${c}&version=eq.${v}&select=version`, {
      method: "PATCH", headers: { ...H, Prefer: "return=representation" },
      body: JSON.stringify({ state: st, version: v + 1, updated_at: new Date().toISOString() })
    });
    if (!r.ok) throw new Error("net");
    return (await r.json()).length > 0;
  }

  // Actions run one after another, so a quick tap is never dropped.
  let queue = Promise.resolve();
  function act(a, quiet) { const p = queue.then(() => run(a, quiet)); queue = p.catch(() => { }); return p; }
  async function run(a, quiet) {
    if (!state) return false;
    busy = true; document.body.classList.add("busy");
    a.by = a.type === "table" ? (tableId || newTableId()) : (isTable() ? tableId : myId); a.now = Date.now();
    try {
      for (let i = 0; i < 8; i++) {
        let next;
        try { next = G.apply(state, a, C); } catch (e) { if (!quiet) toast(e.message); return false; }
        if (await saveRoom(code, next, version)) { state = next; version += 1; render(); return true; }
        const row = await getRoom(code);
        if (!row) { toast("This room no longer exists."); return false; }
        state = row.state; version = row.version;
        await sleep(40 + Math.random() * 120);
      }
      if (!quiet) toast("The room is busy. Try again.");
      return false;
    } catch { if (!quiet) toast("Connection problem. Try again."); return false; }
    finally { busy = false; document.body.classList.remove("busy"); }
  }

  async function poll() {
    clearTimeout(pollT);
    if (!code) return;
    try {
      const r = await fetch(`${base}?code=eq.${code}&select=version`, { headers: H, cache: "no-store" });
      if (!r.ok) throw new Error("net");
      const v = ((await r.json())[0] || {}).version;
      setOnline(true);
      if (v && v !== version && !busy) {
        const row = await getRoom(code);
        if (row && row.version !== version && !busy) { state = row.state; version = row.version; render(); }
      }
    } catch { setOnline(false); }
    pollT = setTimeout(poll, document.hidden ? 5000 : C.POLL_MS);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { poll(); wake(); } });

  function setOnline(ok) { const b = $("#net"); if (b) b.hidden = ok; }
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }
  let lock = null;
  async function wake() { try { if (navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); } } catch { } }
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch { } };

  // ---------------------------------------------------------------- rooms
  const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const newCode = () => Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join("");
  // Phones must reach the real website, even if this Table screen was opened from a file or localhost.
  const onWeb = /^https?:$/.test(location.protocol) && !/^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname);
  const siteUrl = () => onWeb ? location.origin + location.pathname : C.GAME_URL;
  // The code goes in twice: some QR and chat apps drop the "#…" part of a link.
  const roomLink = () => siteUrl() + "?r=" + code + "#" + code;

  async function create() {
    try {
      for (let i = 0; i < 6; i++) {
        const c = newCode();
        if (await createRoom(c, G.newRoom(newTableId(), Date.now()))) { await enter(c); return; }
      }
      toast("Couldn't make a room. Try again.");
    } catch { toast("Connection problem. Check your internet."); }
  }

  async function enter(c) {
    c = String(c || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (c.length !== 4) { toast("Room codes have 4 letters."); return; }
    let row;
    try { row = await getRoom(c); } catch { toast("Connection problem. Check your internet."); return; }
    if (!row || !row.state || row.state.game !== "pestel") { toast(`No room called ${c}.`); renderHome(); return; }
    if (row.state.v !== 2) { toast(`Room ${c} is from the old version. Start a new one.`); renderHome(); return; }
    code = c; state = row.state; version = row.version; lastHtml = ""; draft = null; vdraft = null;
    seenAlert = +(store.get(K("alert." + c)) || 0) || Date.now() - 4000;
    if (location.hash.slice(1) !== c) history.replaceState(null, "", "#" + c);
    render();
    poll();
  }

  function leave() {
    code = null; state = null; clearTimeout(pollT);
    history.replaceState(null, "", location.pathname + (slot ? "?p=" + slot : ""));
    renderHome();
  }

  // ---------------------------------------------------------------- pieces
  const me = () => state && G.P(state, myId);
  const isTable = () => !!(state && tableId && state.table === tableId);
  const avE = p => p ? G.av(p)[0] : "🙂";
  const nm = p => esc(G.label(p));
  const byId = id => G.P(state, id);
  const PLATES = ["#FFFFFF", "#C9B3FF", "#FFD23F", "#7FE0C2", "#8FD3FF", "#FFB3D1", "#B8F05A", "#FF8A1F"];
  function plateFor(e, n) {
    let h = n || 0; for (const ch of String(e)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return PLATES[h % PLATES.length];
  }
  const plate = (e, cls = "", n) => `<span class="plate ${cls}" style="--pl:${plateFor(e, n)}"><span class="emo">${esc(e)}</span></span>`;
  const tile = (i, cls = "") => `<span class="tile ${cls}" style="--c:${L[i].color};--t:${L[i].ink}">${L[i].k}${L[i].mark ? `<i>${L[i].mark}</i>` : ""}</span>`;
  const logo = cls => `<span class="logo ${cls}">FUTURE<br>FRAMES</span>`;
  function qr(text, cell = 6) {
    try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true }); }
    catch { return ""; }
  }
  const productName = () => state.product ? esc(state.product.name) : "your product";
  const because = (r, big) => r && r.idea ? `<p class="because ${big ? "big" : ""}">Because of ${plate(r.idea.e, "xs")}…, <b>${productName()}</b>…</p>` : "";
  const cur = () => state.li != null ? state.rounds[state.li] : null;
  const chip = (p, extra = "", cls = "") => `<span class="chip ${cls}"><span class="ce">${avE(p)}</span><small>${nm(p)}</small>${extra}</span>`;
  const coneName = x => G.CONE[Math.max(0, Math.min(3, Math.round(x) - 1))];
  const potName = y => G.POTENTIAL[Math.max(0, Math.min(3, Math.round(y) - 1))];

  function frameCard(i, cls = "") {
    const F = L[i];
    return `<div class="fcard ${cls}" style="--c:${F.color};--t:${F.ink}">
      <span class="fl">${F.k}</span>${F.mark ? `<span class="fmark">${F.mark}</span>` : ""}
      <b class="fn">${esc(F.name)}</b><p class="fq">${esc(F.q)}</p></div>`;
  }
  function wordCard(pair, kind, i) {
    const F = L[i];
    return `<div class="wcard ${kind}" style="--c:${F.color};--t:${F.ink}">${plate(pair[0], "md", kind === "n" ? 1 : 2)}<b>${esc(pair[1])}</b><small>${kind === "n" ? "Noun" : "Impact"}</small></div>`;
  }
  function driverCard(cls = "") {
    const d = state.driver; if (!d) return "";
    const [title, line] = G.driverParts(d.t);
    return `<div class="dcard ${cls}"><span class="demo">${esc(d.e)}</span><b>${esc(title)}</b>${line ? `<p>${esc(line)}</p>` : ""}<small>Future driver</small></div>`;
  }
  const progress = () => `<span class="dots">${L.map((F, i) => `<i class="${state.played.includes(i) ? "on" : ""} ${state.li === i ? "now" : ""}" style="--c:${F.color}"></i>`).join("")}</span>`;

  // The X/Y chart: how possible (the futures cone) × how much potential for the product.
  function coneChart(opts = {}) {
    const W = 660, Hh = 400, pad = 56, pl = 96;
    const X = x => pl + (x - 0.5) / 4 * (W - pl - 16);
    const Y = y => Hh - pad - (y - 0.5) / 4 * (Hh - pad - 16);
    const bands = G.CONE.map((n, k) => `<rect x="${X(k + 0.5)}" y="16" width="${(W - pl - 16) / 4}" height="${Hh - pad - 16}" fill="${["#FFF9EC", "#FFF1D6", "#FFE6BD", "#FFD9A3"][k]}"/>
      <text x="${X(k + 1)}" y="${Hh - pad + 22}" text-anchor="middle" class="cx">${n}</text>`).join("");
    const pots = G.POTENTIAL.map((n, k) => `<text x="${pl - 8}" y="${Y(k + 1) + 5}" text-anchor="end" class="cx">${n}</text>`).join("");
    const cone = `<path d="M${X(0.5)},${Y(2.5)} L${X(4.5)},${Y(4.45)} L${X(4.5)},${Y(0.55)} Z" fill="none" stroke="#1C0A0C" stroke-width="2" stroke-dasharray="6 6" opacity=".35"/>`;
    const pts = [], placed = [];
    for (const li of state.played) {
      const r = state.rounds[li];
      if (!r || !r.idea || !r.x || (opts.only != null && opts.only !== li)) continue;
      // ideas with the same score sit side by side instead of on top of each other
      let px = X(r.x), py = Y(r.y), k = 0;
      while (placed.some(q => Math.hypot(q[0] - px, q[1] - py) < 50) && k < 12) { k++; px = X(r.x) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 54; }
      placed.push([px, py]);
      pts.push(`<g class="pt" transform="translate(${px},${py})"><circle r="27" fill="${L[li].color}" stroke="#1C0A0C" stroke-width="3"/><circle r="19" fill="#fff"/><text y="8" text-anchor="middle" class="pe">${esc(r.idea.e)}</text><text x="20" y="-18" class="pl">${L[li].k}</text></g>`);
    }
    return `<svg class="cone" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Possibility and potential chart">
      ${bands}${cone}${pots}
      <text x="${(W + pl) / 2}" y="${Hh - 6}" text-anchor="middle" class="ax">How possible? →</text>
      <text transform="translate(22,${(Hh - pad) / 2}) rotate(-90)" text-anchor="middle" class="ax">Potential →</text>
      ${pts.join("")}</svg>`;
  }

  // ---------------------------------------------------------------- render
  let lastHtml = "", pending = false;
  function typing() { const a = document.activeElement; return a && app.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); }
  function paint(html) {
    if (html === lastHtml) return;
    if (typing()) { pending = true; return; }
    const keep = {};
    app.querySelectorAll("[data-scroll]").forEach(el => { keep[el.dataset.scroll] = el.scrollTop; });
    app.innerHTML = html; lastHtml = html; pending = false;
    app.querySelectorAll("[data-scroll]").forEach(el => { if (keep[el.dataset.scroll]) el.scrollTop = keep[el.dataset.scroll]; });
  }
  app.addEventListener("focusout", () => setTimeout(() => { if (pending && !typing()) render(); }, 0));

  function render() {
    if (!code || !state) return renderHome();
    document.body.classList.toggle("is-table", isTable());
    paint(isTable() ? tableView() : phoneView());
    showAlert();
    syncDraft();
  }

  // ---------------------------------------------------------------- home
  function renderHome() {
    document.body.classList.remove("is-table");
    const hashCode = location.hash.slice(1).toUpperCase();
    lastHtml = "";
    app.innerHTML = `
    <section class="home">
      <div class="covercards">${[0, 1, 2, 3, 4, 5].map(i => tile(i, "deal d" + i)).join("")}</div>
      ${logo("big")}
      <p class="lead">Your product, in six possible futures.</p>
      <div class="homeact">
        <div class="joinrow">
          <input id="h-code" maxlength="4" autocapitalize="characters" autocomplete="off" value="${esc(hashCode)}" placeholder="CODE" aria-label="Room code">
          <button id="h-join" class="btn">Join</button>
        </div>
        <p class="hint">(or scan the QR on the Table screen)</p>
        <button id="h-create" class="btn ghost">📺 Start a Table screen</button>
        <p class="hint">(the laptop or phone in the middle of the table)</p>
      </div>
      <button id="h-rules" class="link">How to play</button>
    </section>`;
    $("#h-join").onclick = () => enter($("#h-code").value);
    $("#h-code").onkeydown = e => { if (e.key === "Enter") $("#h-join").click(); };
    $("#h-create").onclick = create;
    $("#h-rules").onclick = openRules;
  }

  // ================================================================= TABLE SCREEN
  function tableView() {
    const s = state;
    const top = `<header class="ttop">
      <button class="roompill" data-ui="qr" title="Show the join QR">Room ${esc(code)} <span>▦</span></button>
      ${s.product ? `<button class="ctxchip" data-ui="editProduct" title="Click to rename">${esc(s.product.e)} <b>${esc(s.product.name)}</b> <span class="pen">✎</span></button>` : ""}
      ${s.driver ? `<span class="ctxchip drv">${esc(s.driver.e)} ${esc(G.driverParts(s.driver.t)[0])}</span>` : ""}
      <span class="sp"></span>${s.phase !== "lobby" ? progress() : ""}
      <button class="q" data-ui="rules" aria-label="How to play">?</button>
    </header><p id="net" class="net" hidden>Reconnecting…</p>`;
    let body = "";
    switch (s.phase) {
      case "lobby": body = tLobby(); break;
      case "product": body = tProduct(); break;
      case "sketch": body = tSketch(); break;
      case "driver": body = tDriver(); break;
      case "pick": body = tPick(); break;
      case "write": body = tWrite(); break;
      case "pitch": body = tPitch(); break;
      case "choose": body = tChoose(); break;
      case "vote": body = tVote(); break;
      case "draw": body = tDraw(); break;
      case "end": body = tEnd(); break;
    }
    const side = ["pick", "write", "pitch", "choose", "vote", "draw"].includes(s.phase) ? board(false) : "";
    return `<div class="table phase-${s.phase}">${top}<main class="tmain">${body}</main>${side}</div>`;
  }

  function people(mark) {
    return `<div class="people">${state.players.map(p => chip(p, mark ? mark(p) : "", p.id === state.hostId ? "host" : "")).join("")}</div>`;
  }

  function tLobby() {
    const n = state.players.length;
    return `<section class="lobby">
      <div class="joinbox"><div class="qrbig">${qr(roomLink(), 8)}</div>
        <p class="bigcode">${esc(code)}</p><p class="hint">Scan to join, or open <b>${esc(siteUrl().replace(/^https?:\/\//, ""))}</b> and type the code</p></div>
      <div class="lobbyright">
        <h1 class="disp">Who's playing?</h1>
        <div class="people big">${state.players.map(p => `<span class="chip pop"><span class="ce">${avE(p)}</span><small>${nm(p)}</small><button class="x" data-a="remove" data-target="${esc(p.id)}" aria-label="Remove">×</button></span>`).join("") || `<p class="hint">(waiting for phones…)</p>`}</div>
        <button class="btn big" data-a="start" ${n < G.MIN_PLAYERS ? "disabled" : ""}>Start ▶</button>
        <p class="hint">${n < G.MIN_PLAYERS ? `Need ${G.MIN_PLAYERS - n} more (3 players or more)` : `${n} players`}</p>
      </div></section>`;
  }

  function tProduct() {
    const p = state.product;
    return `<section class="center">
      <h1 class="disp">What's your product?</h1>
      <p class="sub">A product you have, or a startup you've worked on.</p>
      <div class="prodrow"><input id="t-prod" maxlength="40" placeholder="e.g. Bike-sharing app" value="${p && p.own ? esc(p.name) : ""}">
        <button class="btn" data-ui="setProduct">Use this</button></div>
      <button class="btn ghost" data-a="product">🎲 Give us one</button>
      ${p ? `<div class="pcard deal">${plate(p.e, "lg")}<b>${esc(p.name)}</b></div>
        <button class="btn big" data-a="sketch">Next: draw it ▶</button>` : ""}
    </section>`;
  }

  function tSketch() {
    const d = byId(state.drawer);
    return `<section class="center">
      <div class="pcard">${plate(state.product.e, "lg")}<b>${productName()}</b></div>
      <h1 class="disp">🖍️ ${d ? nm(d) : "Someone"} draws it!</h1>
      <p class="sub">Draw the product big in the middle of the paper. Everyone helps.</p>
      <button class="btn big" data-a="sketchDone">Done drawing ▶</button></section>`;
  }

  function tDriver() {
    return `<section class="center">
      <p class="kicker">The world just changed</p>
      ${driverCard("flip big")}
      <p class="sub">Keep this future in mind all game.</p>
      <button class="btn big" data-a="driverGo">Let's go ▶</button></section>`;
  }

  function tPick() {
    const h = byId(state.hostId), n = state.played.length;
    const nudge = n >= 3 ? `<div class="nudge">🔥 ${n} frames done. A good amount: wrap up, or keep scanning.${h ? ` (${nm(h)} can decide.)` : ""}</div>` : "";
    return `<section class="pick">
      ${nudge}
      <h1 class="disp">${n ? "Next frame?" : "Pick a frame"}</h1>
      <p class="sub">Any order. Tap one here, or ${h ? `👑 ${avE(h)} ${nm(h)}` : "the Host"} picks on their phone.</p>
      <div class="frames">${L.map((F, i) => state.played.includes(i)
        ? `<div class="fcard mini done" style="--c:${F.color};--t:${F.ink}"><span class="fl">${F.k}</span>${F.mark ? `<span class="fmark">${F.mark}</span>` : ""}<b class="fn">${esc(F.name)}</b><span class="tick">✓</span></div>`
        : `<button class="fcard mini" data-a="pickLetter" data-li="${i}" style="--c:${F.color};--t:${F.ink}"><span class="fl">${F.k}</span>${F.mark ? `<span class="fmark">${F.mark}</span>` : ""}<b class="fn">${esc(F.name)}</b></button>`).join("")}</div>
      <div class="row">${n ? `<button class="btn ${n >= 3 ? "" : "ghost"}" data-a="finish">We're done ✓</button>` : ""}
        <button class="link" data-a="rehost">Swap Host</button></div>
    </section>`;
  }

  function statusMark(p) {
    if (p.id === state.hostId) return `<i class="st host">👑</i>`;
    const x = state.subs[p.id];
    if (x && x.done) return `<i class="st ok">✓</i>`;
    if (x && x.e && x.e.length) return `<i class="st mid">✎</i>`;
    return `<i class="st wait">⏳</i>`;
  }

  function tWrite() {
    const s = state, F = L[s.li], r = cur(), h = byId(s.hostId);
    const waiting = G.pitchers(s).filter(p => !(s.subs[p.id] && s.subs[p.id].done));
    const anyPicked = G.pitchers(s).some(p => s.subs[p.id] && s.subs[p.id].e && s.subs[p.id].e.length);
    const force = waiting.length && anyPicked ? `<button class="btn ghost" data-a="force">Continue without ${waiting.map(avE).join(" ")}</button><p class="hint">(what they picked so far is sent)</p>` : "";
    const who = `${people(statusMark)}<p class="hint">👑 ${h ? nm(h) : "Host"} listens this half · ✓ done · ✎ picking · ⏳ thinking</p>`;
    if (s.stage === "idea") {
      const n = F.n[s.deal.n], i = F.i[s.deal.i];
      return `<section class="write">
        <div class="wtop">${frameCard(s.li, "deal")}
          <div class="dealt"><p class="kicker">Inspiration</p><div class="pair">${wordCard(n, "n", s.li)}<span class="x">×</span>${wordCard(i, "i", s.li)}</div>
          <div class="words"><p><b>Nouns</b> ${F.n.map(w => `<span class="w">${esc(w[0])} ${esc(w[1])}</span>`).join("")}</p>
          <p><b>Impacts</b> ${F.i.map(w => `<span class="w">${esc(w[0])} ${esc(w[1])}</span>`).join("")}</p></div></div></div>
        <h2 class="disp">Pick ONE emoji: what could happen?</h2>${who}${force}</section>`;
    }
    return `<section class="write">
      <div class="wtop">${frameCard(s.li, "small")}${r && r.idea ? `<div class="chosenbig">${plate(r.idea.e, "lg")}<small>${esc(F.name)} idea${r.x ? ` · ${coneName(r.x)} · ${potName(r.y)} potential` : ""}</small></div>` : ""}</div>
      <h2 class="disp">Fix the future!</h2>${because(r, true)}
      <p class="sub">Each player adds 1 to 3 emojis: a new feature.</p>${who}${force}</section>`;
  }

  function cardFor(id, cls = "") {
    const x = state.subs[id], p = byId(id); if (!x) return "";
    return `<div class="ecard ${cls}" style="--c:${L[state.li].color}"><div class="ef">${x.e.map((e, k) => plate(e, x.e.length > 1 ? "sm" : "md", k)).join("")}</div><div class="es">${avE(p)} ${nm(p)}</div></div>`;
  }

  function tPitch() {
    const s = state, id = s.order[s.pi], p = byId(id), r = cur();
    return `<section class="pitch">
      <p class="phones">📵 Phones down. Listen.</p>
      ${s.stage === "sol" ? because(r) : `<p class="kicker">${tile(s.li, "sm")} ${esc(L[s.li].name)} ideas</p>`}
      <div class="spot">${cardFor(id, "spotlight deal")}</div>
      <h1 class="disp">${p ? `${avE(p)} ${nm(p)}` : ""}, sell it!</h1>
      <div class="queue">${s.order.map((x, k) => `<span class="${k === s.pi ? "on" : k < s.pi ? "past" : ""}">${avE(byId(x))}</span>`).join("")}</div>
      <div class="row"><button class="btn ghost" data-a="back" ${s.pi === 0 ? "disabled" : ""}>◀</button>
        <button class="btn big" data-a="next" data-at="${s.pi}">${s.pi + 1 >= s.order.length ? "Done pitching ▶" : `Next: ${avE(byId(s.order[s.pi + 1]))} ▶`}</button></div>
      <p class="hint">(the person pitching can also tap Done on their phone)</p>
    </section>`;
  }

  function tChoose() {
    const s = state, h = byId(s.hostId), r = cur();
    return `<section class="choose">
      ${s.stage === "sol" ? because(r) : ""}
      <h1 class="disp">🤔 ${h ? `${avE(h)} ${nm(h)}` : "The Host"} is deciding…</h1>
      <p class="sub">The Host picks on their phone. Talk it over!</p>
      <div class="hand">${s.order.map((id, k) => cardFor(id, "deal d" + k)).join("")}</div>
      <button class="link" data-a="back">◀ Back to pitching</button></section>`;
  }

  function tVote() {
    const s = state, r = cur();
    const voted = s.players.filter(p => s.votes[p.id] && s.votes[p.id].done).length;
    const mark = p => { const v = s.votes[p.id]; return v && v.done ? `<i class="st ok">✓</i>` : v && (v.x || v.y) ? `<i class="st mid">✎</i>` : `<i class="st wait">⏳</i>`; };
    return `<section class="vote">
      <div class="vleft"><p class="kicker">${tile(s.li, "sm")} ${esc(L[s.li].name)}: the chosen future</p>
        <div class="chosenbig">${plate(r.idea.e, "xl")}<small>by ${avE(byId(r.idea.who))} ${nm(byId(r.idea.who))}</small></div>
        ${r.feature ? `<p class="sub">Feature: ${r.feature.e.map(e => plate(e, "xs")).join("")}</p>` : ""}
        <h2 class="disp">Where is this future?</h2>
        <p class="sub">Everyone votes on their phone: how possible, and how much potential for <b>${productName()}</b>.</p>
        ${people(mark)}<p class="hint">${voted} of ${s.players.length} voted</p>
        <button class="btn ghost" data-a="voteClose">${voted ? `Continue without ${s.players.filter(p => !(s.votes[p.id] && s.votes[p.id].done)).map(avE).join(" ")} ▶` : "Skip the vote ▶"}</button></div>
      <div class="vright">${coneChart()}</div></section>`;
  }

  function tDraw() {
    const s = state, r = cur(), h = byId(s.hostId);
    return `<section class="center">
      ${because(r, true)}
      <div class="featbig deal">${r.feature.e.map((e, k) => plate(e, "lg", k)).join("")}<span class="crown stamp">👑</span></div>
      <h1 class="disp">✏️ ${h ? `${avE(h)} ${nm(h)}` : "The Host"} draws it on the product!</h1>
      <p class="sub">Add this feature to the paper drawing.</p>
      <button class="btn big" data-a="drawDone">Done ▶</button></section>`;
  }

  function board(full) {
    const s = state;
    const cols = (full ? s.played : L.map((x, i) => i)).map(i => {
      const r = s.rounds[i], F = L[i], played = s.played.includes(i);
      if (!played) return `<div class="bcol future" style="--c:${F.color};--t:${F.ink}"><span class="bl">${F.k}${F.mark ? `<i>${F.mark}</i>` : ""}</span><span class="qm">?</span></div>`;
      const lost = (r.ideas || []).filter(x => !r.idea || x.who !== r.idea.who).map(x => x.e).join(" ");
      return `<div class="bcol ${s.li === i ? "now" : ""}" style="--c:${F.color};--t:${F.ink}">
        <span class="bl">${F.k}${F.mark ? `<i>${F.mark}</i>` : ""}</span>
        ${full ? `<b class="bn">${esc(F.name)}</b>` : ""}
        ${r.idea ? `<div class="bi">${plate(r.idea.e, full ? "md" : "sm")}${full ? `<small>${avE(byId(r.idea.who))} ${nm(byId(r.idea.who))}</small>` : ""}</div>` : `<span class="qm">…</span>`}
        ${r.x ? `<small class="bc">${coneName(r.x)}${full ? ` · ${potName(r.y)} potential` : ""}</small>` : ""}
        ${r.feature ? `<div class="bf">${full ? "→ " : ""}${r.feature.e.map((e, k) => plate(e, "xs", k)).join("")}</div>` : ""}
        ${full && lost ? `<small class="lost">${esc(lost)}</small>` : ""}
        ${full || s.phase === "pick" ? `<input class="note" data-note="${i}" maxlength="80" placeholder="Add a note…" value="${esc(r.note || "")}">` : (r.note ? `<small class="nt">${esc(r.note)}</small>` : "")}
      </div>`;
    }).join("");
    return `<aside class="board ${full ? "full" : ""}">${cols}</aside>`;
  }

  function tEnd() {
    const s = state;
    return `<section class="end">
      <div class="endhead"><h1 class="disp">🎉 ${productName()} in the future</h1>${s.driver ? driverCard("small") : ""}</div>
      ${board(true)}
      <div class="endrow"><div class="endchart">${coneChart()}</div>
        <div class="talk"><p class="kicker">Talk it over</p><h2 class="disp">${esc(G.TALK[s.talk] || G.TALK[0])}</h2>
        <button class="link" data-a="again">Play again with the same group</button></div></div>
    </section>`;
  }

  // ================================================================= PHONE
  let draft = null, vdraft = null, joinAv = null, sentSel = "";
  function phoneView() {
    const s = state, m = me();
    const badge = m ? `<span class="you">${avE(m)} ${nm(m)}${m.id === s.hostId ? " · 👑 Host" : ""}</span>` : "";
    const top = `<header class="ptop"><button class="roomtxt" data-ui="leave">Room ${esc(code)}</button>${s.phase !== "lobby" ? progress() : ""}<span class="sp"></span>${badge}<button class="q" data-ui="rules" aria-label="How to play">?</button></header><p id="net" class="net" hidden>Reconnecting…</p>`;
    let body;
    if (!m) body = pJoin();
    else switch (s.phase) {
      case "lobby": body = pLobby(); break;
      case "product": body = pProduct(); break;
      case "sketch": body = pSketch(); break;
      case "driver": body = `<section class="pc">${driverCard("flip")}<p class="sub">Look at the Table screen.</p></section>`; break;
      case "pick": body = pPick(); break;
      case "write": body = pWrite(); break;
      case "pitch": body = pPitch(); break;
      case "choose": body = pChoose(); break;
      case "vote": body = pVote(); break;
      case "draw": body = pDraw(); break;
      case "end": body = pEnd(); break;
    }
    return `<div class="phone phase-${s.phase}">${top}<main class="pmain">${body}</main></div>`;
  }

  function pJoin() {
    const s = state, taken = new Set(s.players.map(p => p.av));
    if (joinAv == null || taken.has(joinAv)) joinAv = G.AVATARS.findIndex((a, i) => !taken.has(i));
    const back = s.players.length && s.phase !== "lobby" ? `<h2 class="disp sm">Were you playing? Tap yourself</h2>
      <div class="people">${s.players.map(p => `<button class="chip" data-a="claim" data-target="${esc(p.id)}"><span class="ce">${avE(p)}</span><small>${nm(p)}</small></button>`).join("")}</div><p class="hint">— or join as someone new —</p>` : "";
    return `<section class="pc join">${back}
      <h1 class="disp">Pick your animal</h1>
      <div class="avgrid">${G.AVATARS.map((a, i) => `<button class="av ${i === joinAv ? "sel" : ""}" data-ui="av" data-i="${i}" ${taken.has(i) ? "disabled" : ""} aria-label="${esc(a[1])}">${a[0]}</button>`).join("")}</div>
      <input id="p-name" maxlength="16" placeholder="Your name (optional)" autocomplete="off">
      <button class="btn big" data-ui="join">I'm ${G.AVATARS[joinAv] ? G.AVATARS[joinAv][0] : ""} — join</button>
      <button class="link tiny" data-a="table">Table screen closed? Make this device the Table screen</button></section>`;
  }

  function pLobby() {
    const m = me();
    return `<section class="pc"><div class="bigav pop">${avE(m)}</div><h1 class="disp">You're in!</h1>
      <p class="sub">You are <b>${nm(m)}</b>. Waiting for the Table screen to start…</p>
      ${people()}
      <details class="edit"><summary>Change animal or name</summary>
        <div class="avgrid sm">${G.AVATARS.map((a, i) => `<button class="av ${i === m.av ? "sel" : ""}" data-ui="reav" data-i="${i}" ${state.players.some(p => p.av === i && p.id !== myId) ? "disabled" : ""}>${a[0]}</button>`).join("")}</div>
        <div class="prodrow"><input id="p-rename" maxlength="16" placeholder="Your name" value="${esc(m.name || "")}"><button class="btn sm" data-ui="rename">Save</button></div>
      </details></section>`;
  }

  function pProduct() {
    const p = state.product;
    return `<section class="pc"><p class="kicker">👀 Look at the Table screen</p>
      ${p ? `<div class="pcard">${plate(p.e, "lg")}<b>${esc(p.name)}</b></div>` : `<h1 class="disp">What's your product?</h1>`}
      <p class="hint">(type it on the Table screen, or here)</p>
      <div class="prodrow"><input id="p-prod" maxlength="40" placeholder="Product name"><button class="btn sm" data-ui="setProductP">Use</button></div></section>`;
  }

  function pSketch() {
    const mine = state.drawer === myId, d = byId(state.drawer);
    return `<section class="pc"><div class="pcard">${plate(state.product.e, "lg")}<b>${productName()}</b></div>
      ${mine ? `<h1 class="disp">🖍️ You draw it!</h1><p class="sub">Draw it big in the middle of the paper.</p><button class="btn big" data-a="sketchDone">Done drawing</button>`
        : `<h1 class="disp sm">🖍️ ${nm(d)} is drawing the product</h1><p class="sub">Help them out!</p>`}</section>`;
  }

  function pPick() {
    const s = state;
    if (s.hostId !== myId) { const h = byId(s.hostId); return `<section class="pc"><div class="bigav">👑</div><h1 class="disp sm">${h ? `${avE(h)} ${nm(h)}` : "The Host"} picks the next frame</h1><p class="sub">Talk about which future to explore. Look at the Table screen.</p></section>`; }
    const n = s.played.length;
    return `<section class="pc"><p class="kicker">👑 You're the Host</p><h1 class="disp sm">Pick the next frame</h1>
      ${n >= 3 ? `<p class="nudge">🔥 ${n} frames done. A good amount. Wrap up?</p>` : ""}
      <div class="frames ph">${L.map((F, i) => `<button class="fbtn" data-a="pickLetter" data-li="${i}" style="--c:${F.color};--t:${F.ink}" ${s.played.includes(i) ? "disabled" : ""}><b>${F.k}${F.mark}</b><small>${esc(F.name)}</small></button>`).join("")}</div>
      ${n ? `<button class="btn ${n >= 3 ? "" : "ghost"}" data-a="finish">We're done ✓</button>` : ""}</section>`;
  }

  function syncDraft() {
    if (!state || state.phase !== "write") { draft = null; }
    if (!state || state.phase !== "vote") { vdraft = null; }
  }
  function draftKey() { const r = cur(); return `${state.li}.${state.stage}.${r ? r.startAt : 0}.${state.hostId}`; }
  function getDraft() {
    const k = draftKey();
    if (!draft || draft.key !== k) { const x = state.subs[myId]; draft = { key: k, e: x && x.e ? x.e.slice() : [] }; sentSel = JSON.stringify(draft.e); }
    return draft;
  }

  function pWrite() {
    const s = state, F = L[s.li], r = cur();
    if (s.hostId === myId) {
      const waiting = G.pitchers(s).filter(p => !(s.subs[p.id] && s.subs[p.id].done));
      const anyPicked = G.pitchers(s).some(p => s.subs[p.id] && s.subs[p.id].e && s.subs[p.id].e.length);
      return `<section class="pc"><p class="kicker">👑 You're the Host</p><h1 class="disp sm">${s.stage === "idea" ? "Others pick an idea" : "Others design a feature"}</h1>
        ${s.stage === "sol" ? because(r) : frameCard(s.li, "small")}
        <p class="sub">Listen to the pitches, then you choose. You don't pick an emoji this half.</p>
        ${people(statusMark)}
        ${waiting.length && anyPicked ? `<button class="btn ghost" data-a="force">Continue without ${waiting.map(avE).join(" ")}</button>` : ""}</section>`;
    }
    const sub = s.subs[myId], d = getDraft();
    const max = s.stage === "idea" ? 1 : C.MAX_FEATURE_EMOJIS;
    if (sub && sub.done) {
      const waiting = G.pitchers(s).filter(p => !(s.subs[p.id] && s.subs[p.id].done));
      return `<section class="pc"><div class="ecard sent toss-in" style="--c:${F.color}"><div class="ef">${sub.e.map((e, k) => plate(e, sub.e.length > 1 ? "sm" : "md", k)).join("")}</div><div class="es">✓ Sent</div></div>
        <h1 class="disp sm">Sent ✓</h1><p class="sub">${waiting.length ? `Waiting for ${waiting.map(avE).join(" ")}` : "Everyone's in!"}</p>
        <p class="hint">Think about how you'll pitch it.</p>
        <button class="link" data-a="undone">Change my answer</button></section>`;
    }
    const pool = s.stage === "idea" ? [...new Set([...F.n.map(x => x[0]), ...F.i.map(x => x[0]), ...F.set])] : G.FEATURES;
    const hint = s.stage === "idea" ? `<p class="hint pair">💡 ${esc(F.n[s.deal.n][0])} ${esc(F.n[s.deal.n][1])} × ${esc(F.i[s.deal.i][0])} ${esc(F.i[s.deal.i][1])}</p>` : "";
    const slots = Array.from({ length: max }, (_, k) => d.e[k] ? `<button class="slot full" data-ui="unpick" data-k="${k}">${plate(d.e[k], max > 1 ? "sm" : "md", k)}</button>` : `<span class="slot">+</span>`).join("");
    return `<section class="pc write">
      ${s.stage === "idea" ? `<p class="kicker">${tile(s.li, "sm")} ${esc(F.name)}: ${esc(F.q)}</p>${hint}` : `<p class="kicker">🛠️ Fix the future</p>${because(r)}`}
      <div class="slots ${max > 1 ? "multi" : ""}" style="--c:${F.color}">${slots}</div>
      <p class="selstate">${d.e.length ? "Selected (not sent yet)" : (max > 1 ? "Pick 1 to 3 emojis" : "Pick 1 emoji")}</p>
      <div class="grid" data-scroll="grid">${pool.map(e => `<button class="ge ${d.e.includes(e) ? "sel" : ""}" data-ui="pickE" data-e="${esc(e)}">${esc(e)}</button>`).join("")}</div>
      <input id="p-kb" class="kb" placeholder="⌨️ or type any emoji" autocomplete="off">
      <button class="btn big stick ${d.e.length ? "" : "dim"}" data-ui="done" ${d.e.length ? "" : "disabled"}>DONE ✓</button>
    </section>`;
  }

  function pPitch() {
    const s = state, id = s.order[s.pi], p = byId(id), mine = id === myId, host = s.hostId === myId;
    return `<section class="pc down">
      <div class="bigav">${mine ? "🎤" : "📵"}</div>
      <h1 class="disp">${mine ? "Your stage!" : "Put your phone down"}</h1>
      <p class="sub">${mine ? `Pitch your ${(s.subs[myId] || { e: [] }).e.join("")} to the group.` : `${p ? `${avE(p)} ${nm(p)}` : "Someone"} is pitching. Look up and listen.`}</p>
      ${mine ? `<button class="btn big" data-a="next" data-at="${s.pi}">I'm done ▶</button>` : host ? `<p class="hint">(👑 You choose after the pitches)</p>` : ""}
    </section>`;
  }

  let pickSel = null;
  function pChoose() {
    const s = state, r = cur();
    if (s.hostId !== myId) { const h = byId(s.hostId); return `<section class="pc down"><div class="bigav">🤔</div><h1 class="disp sm">${h ? nm(h) : "The Host"} is deciding…</h1><p class="sub">Last chance. Look confident.</p></section>`; }
    if (pickSel && !s.order.includes(pickSel)) pickSel = null;
    return `<section class="pc"><p class="kicker">👑 Your choice</p>${s.stage === "sol" ? because(r) : `<h1 class="disp sm">Which ${esc(L[s.li].name)} future?</h1>`}
      <div class="hand ph">${s.order.map(id => `<button class="pickcard ${pickSel === id ? "sel" : ""}" data-ui="choose" data-id="${esc(id)}">${cardFor(id)}</button>`).join("")}</div>
      <button class="btn big stick" data-ui="lock" ${pickSel ? "" : "disabled"}>${pickSel ? "👑 Pick this one" : "Tap a card"}</button></section>`;
  }

  function pVote() {
    const s = state, r = cur(), v = s.votes[myId];
    const k = `${s.li}.${r.ideaAt}`;
    if (!vdraft || vdraft.key !== k) vdraft = { key: k, x: v && v.x || 0, y: v && v.y || 0 };
    if (v && v.done) {
      const left = s.players.filter(p => !(s.votes[p.id] && s.votes[p.id].done));
      return `<section class="pc"><div class="chosenbig">${plate(r.idea.e, "lg")}</div><h1 class="disp sm">Voted ✓</h1><p class="sub">${coneName(v.x)} · ${potName(v.y)} potential</p>
        <p class="hint">${left.length ? `Waiting for ${left.map(avE).join(" ")}` : "Everyone voted!"}</p>
        ${s.hostId === myId && left.length ? `<button class="btn ghost" data-a="voteClose">Continue without ${left.map(avE).join(" ")}</button>` : ""}</section>`;
    }
    const row = (axis, names, val) => `<div class="vrow">${names.map((n, i) => `<button class="vb ${val === i + 1 ? "sel" : ""}" data-ui="vote" data-axis="${axis}" data-v="${i + 1}">${esc(n)}</button>`).join("")}</div>`;
    return `<section class="pc vote">
      <div class="chosenbig">${plate(r.idea.e, "lg")}<small>${tile(s.li, "sm")} ${esc(L[s.li].name)}</small></div>
      <h2 class="disp sm">How possible is this future?</h2>${row("x", G.CONE, vdraft.x)}
      <h2 class="disp sm">Potential for ${productName()}?</h2>${row("y", G.POTENTIAL, vdraft.y)}
      <button class="btn big" data-ui="voteDone" ${vdraft.x && vdraft.y ? "" : "disabled"}>Vote ✓</button></section>`;
  }

  function pDraw() {
    const s = state, r = cur(), host = s.hostId === myId, h = byId(s.hostId);
    return `<section class="pc">${because(r)}<div class="featbig">${r.feature.e.map((e, k) => plate(e, "md", k)).join("")}</div>
      ${host ? `<h1 class="disp sm">✏️ Draw it on the product!</h1><p class="sub">Add this feature to the paper drawing.</p><button class="btn big" data-a="drawDone">Done drawing</button>`
        : `<h1 class="disp sm">✏️ ${h ? nm(h) : "The Host"} is drawing it</h1><p class="sub">Look at the paper.</p>`}</section>`;
  }

  function pEnd() {
    const mine = state.played.map(i => state.rounds[i]).filter(r => r && ((r.idea && r.idea.who === myId) || (r.feature && r.feature.who === myId)));
    return `<section class="pc"><div class="bigav pop">🎉</div><h1 class="disp">Future saved!</h1>
      <p class="sub">Look at the Table screen: your product's future and one question to talk over.</p>
      ${mine.length ? `<p class="hint">Your picks that made it: ${mine.map(r => `${r.idea && r.idea.who === myId ? esc(r.idea.e) : ""}${r.feature && r.feature.who === myId ? esc(r.feature.e.join("")) : ""}`).join(" ")}</p>` : ""}</section>`;
  }

  // ---------------------------------------------------------------- taps
  let selT = null;
  function queueSel() { clearTimeout(selT); selT = setTimeout(flushSel, 250); }
  async function flushSel() {
    if (!draft || !state || state.phase !== "write") return;
    const j = JSON.stringify(draft.e); if (j === sentSel) return;
    sentSel = j;
    await act({ type: "sel", e: draft.e.slice() }, true);
  }
  function addEmoji(e) {
    const d = getDraft(), max = state.stage === "idea" ? 1 : C.MAX_FEATURE_EMOJIS;
    const k = d.e.indexOf(e);
    if (k >= 0) d.e.splice(k, 1);
    else if (max === 1) d.e = [e];
    else if (d.e.length < max) d.e.push(e);
    else { toast(`Up to ${max} emojis. Tap one to remove it.`); return; }
    buzz(8); render(); queueSel();
  }

  app.addEventListener("click", async e => {
    const b = e.target.closest("[data-a],[data-ui]"); if (!b || b.disabled) return;
    wake();
    const d = b.dataset;
    if (d.a) {
      const a = { type: d.a };
      if (d.li != null) a.li = +d.li;
      if (d.target) a.target = d.target;
      if (d.at != null) a.at = +d.at;
      if (d.a === "remove" && !confirm2(b)) return;
      if (d.a === "table" && !confirm2(b, "Tap again: this device becomes the Table screen (not a player)")) return;
      if (d.a === "finish" && !confirm2(b, "Tap again to finish")) return;
      if (d.a === "again" && !confirm2(b, "Tap again to restart")) return;
      await act(a, d.a === "next" && isTable());
      return;
    }
    switch (d.ui) {
      case "qr": return openQr();
      case "rules": return openRules();
      case "leave": if (confirm2(b, "Tap again to leave")) leave(); return;
      case "av": joinAv = +d.i; return render();
      case "join": return act({ type: "join", av: joinAv, name: ($("#p-name") || {}).value || "" });
      case "reav": return act({ type: "join", av: +d.i, name: me().name || "" });
      case "rename": return act({ type: "join", av: me().av, name: ($("#p-rename") || {}).value || "" });
      case "setProduct": case "setProductP": {
        const v = ($(d.ui === "setProduct" ? "#t-prod" : "#p-prod") || {}).value || "";
        if (!v.trim()) return toast("Type the product name first.");
        return act({ type: "product", own: true, name: v });
      }
      case "editProduct": {
        const v = prompt("Product name", state.product ? state.product.name : "");
        if (v && v.trim()) act({ type: "product", own: true, name: v, e: state.product && state.product.e });
        return;
      }
      case "pickE": return addEmoji(d.e);
      case "unpick": { const dr = getDraft(); dr.e.splice(+d.k, 1); render(); queueSel(); return; }
      case "done": {
        clearTimeout(selT);
        const dr = getDraft(); if (!dr.e.length) return;
        b.closest(".pc") && b.closest(".pc").classList.add("tossing");
        buzz(20);
        const ok = await act({ type: "done", e: dr.e.slice() });
        if (ok) sentSel = JSON.stringify(dr.e);
        return;
      }
      case "choose": pickSel = d.id; buzz(8); return render();
      case "lock": if (pickSel) { buzz(30); await act({ type: "pick", target: pickSel }); pickSel = null; } return;
      case "vote": {
        vdraft[d.axis] = +d.v; buzz(8); render();
        act({ type: "vote", x: vdraft.x || null, y: vdraft.y || null }, true);
        return;
      }
      case "voteDone": buzz(20); return act({ type: "vote", x: vdraft.x, y: vdraft.y, done: true });
    }
  });
  app.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset && t.dataset.note != null) act({ type: "note", li: +t.dataset.note, text: t.value }, false);
  });
  app.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "p-kb") {
      const found = G.emojis([t.value], 3);
      if (found.length) { t.value = ""; t.blur(); found.forEach(x => { if (!getDraft().e.includes(x)) addEmoji(x); }); }
    }
  });
  app.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    const t = e.target;
    if (t.id === "t-prod") { e.preventDefault(); app.querySelector('[data-ui="setProduct"]').click(); }
    if (t.id === "p-prod") { e.preventDefault(); app.querySelector('[data-ui="setProductP"]').click(); }
    if (t.id === "p-name") { e.preventDefault(); app.querySelector('[data-ui="join"]').click(); }
    if (t.dataset && t.dataset.note != null) t.blur();
  });
  const armed = new WeakMap();
  function confirm2(b, msg) {
    if (Date.now() - (armed.get(b) || 0) < 3000) return true;
    armed.set(b, Date.now()); toast(msg || "Tap again to confirm"); return false;
  }

  // ---------------------------------------------------------------- big moments
  let seenAlert = 0, alertT = null, stageKey = "";
  const FLOOD = { violet: "#7A2FF2", black: "#161616", pink: "#FF4F9A", lilac: "#C9B3FF", sun: "#FFD23F", orange: "#FF8A1F", green: "#1FA34A", blue: "#2B44D9" };
  function alertCopy(a) {
    const s = state, F = a.li != null ? L[a.li] : null;
    switch (a.k) {
      case "start": return ["🔮", "The future is coming", "Grab a pen. Your product is about to get weird.", FLOOD.violet];
      case "driver": { const [t, l] = G.driverParts(s.driver ? s.driver.t : ""); return [s.driver ? s.driver.e : "🌍", "The world just changed", l ? `${t}: ${l}` : t, FLOOD.black, "dark"]; }
      case "frame": return [F.k + (F.mark || ""), `${F.k}: ${F.name}!`, F.q, F.color, F.ink === "#fff" ? "dark" : ""];
      case "fix": return ["🛠️", "Fix the future!", `Your product needs new powers. 1 to 3 emojis.`, FLOOD.sun];
      case "pitch": return ["🗣️", "Convince the Host!", "📵 Phones down. Make your idea sound real.", FLOOD.pink];
      case "deciding": return ["🤔", "The Host is deciding…", "Last chance. Look confident.", FLOOD.lilac];
      case "picked": { const p = byId(a.who); return ["👑", a.who === myId ? "Your idea wins!" : `${p ? G.label(p) : "Someone"} takes it!`, `${a.e} · ${F ? F.name : ""} is decided.`, FLOOD.sun]; }
      case "three": return ["🔥", "3 frames done!", "A good amount. Wrap up, or keep scanning.", FLOOD.orange];
      case "end": return ["🎉", "Future saved!", "Look at the Table screen. That's your product in the future.", FLOOD.green];
      case "stage": return ["🎤", "Your stage!", "Sell it like your future depends on it.", FLOOD.orange];
    }
    return null;
  }
  function showAlert() {
    const s = state; if (!s) return;
    let a = s.alert && s.alert.ts > seenAlert && Date.now() - s.alert.ts < 20000 ? s.alert : null;
    if (a) { seenAlert = a.ts; store.set(K("alert." + code), String(a.ts)); }
    // "Your stage" is only for the phone that pitches next.
    if (!a && s.phase === "pitch" && s.order[s.pi] === myId && !isTable()) {
      const k = `${s.li}.${s.stage}.${s.pi}.${(cur() || {}).startAt}`;
      if (k !== stageKey) { stageKey = k; a = { k: "stage" }; }
    }
    if (a && a.k === "deciding" && s.hostId === myId) return; // the Host needs their screen to pick
    if (!a || typing()) return;
    const c = alertCopy(a); if (!c) return;
    const el = $("#alert");
    el.innerHTML = `<div class="al ${c[4] || ""}" style="--fl:${c[3]}">${plate(c[0], "xl")}<h2>${esc(c[1])}</h2><p>${esc(c[2])}</p><small>(tap to close)</small></div>`;
    el.hidden = false; el.classList.remove("go"); void el.offsetWidth; el.classList.add("go");
    buzz(a.k === "stage" || a.k === "picked" ? [40, 60, 40] : 30);
    clearTimeout(alertT); alertT = setTimeout(closeAlert, isTable() ? 2400 : 3000);
  }
  function closeAlert() { const el = $("#alert"); el.hidden = true; el.classList.remove("go"); }
  $("#alert").addEventListener("click", closeAlert);

  // ---------------------------------------------------------------- dialogs
  function openQr() {
    const d = $("#qrDlg"); $(".qrbox", d).innerHTML = qr(roomLink(), 8); $(".bigcode", d).textContent = code;
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }
  $("#qrClose").onclick = () => { const d = $("#qrDlg"); if (d.close) d.close(); else d.removeAttribute("open"); };
  function openRules() { const d = $("#rules"); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
  const closeRules = () => { const d = $("#rules"); if (d.close) d.close(); else d.removeAttribute("open"); };
  $("#rulesX").onclick = closeRules; $("#rulesClose").onclick = closeRules;

  window.addEventListener("hashchange", () => { const c = location.hash.slice(1).toUpperCase(); if (c && c !== code) enter(c); });
  const qp = new URLSearchParams(location.search).get("r");
  const start = location.hash.slice(1) || qp || "";
  if (start) enter(start); else renderHome();
})();
