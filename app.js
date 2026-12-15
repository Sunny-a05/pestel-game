// PESTEL — screens, live sync (polling Supabase), drawing and taps.
(() => {
  const C = window.PESTEL, G = window.GAME, L = G.LETTERS;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { } }
  };

  // ?p=2 gives this tab its own player, so one laptop can test several players.
  const slot = (new URLSearchParams(location.search).get("p") || "").replace(/[^\w-]/g, "").slice(0, 12);
  const K = k => "pestel." + k + (slot ? "." + slot : "");
  let myId = store.get(K("id"));
  if (!myId) { myId = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)); store.set(K("id"), myId); }
  let code = null, state = null, version = 0, lastKey = "", busy = false, pollT = null, autoKey = "";
  let draft = {};
  let pad = null; // the drawing canvas being edited, if any
  const app = $("#app");

  // ---------------------------------------------------------------- Supabase REST
  const H = { apikey: C.SUPABASE_KEY, "Content-Type": "application/json" };
  const base = `${C.SUPABASE_URL}/rest/v1/${C.TABLE}`;
  async function getRoom(c) {
    const r = await fetch(`${base}?code=eq.${c}&select=state,version`, { headers: H, cache: "no-store" });
    if (!r.ok) throw new Error("net");
    const row = (await r.json())[0] || null;
    return row && row.state && row.state.game === "pestel" ? row : null;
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

  async function act(a, quiet) {
    if (busy) return false;
    busy = true; document.body.classList.add("busy");
    a.by = myId; a.now = Date.now();
    try {
      for (let i = 0; i < 8; i++) {
        let next;
        try { next = G.apply(state, a, C); } catch (e) { if (!quiet) toast(e.message); return false; }
        if (await saveRoom(code, next, version)) { state = next; version += 1; render(); return true; }
        const row = await getRoom(code);
        if (!row) { toast("This room no longer exists."); return false; }
        state = row.state; version = row.version;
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
  document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });

  function setOnline(ok) { const b = $("#net"); if (b) b.hidden = ok; }
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }

  // ---------------------------------------------------------------- rooms
  const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const newCode = () => Array.from({ length: 4 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join("");
  const roomLink = () => location.origin + location.pathname + "#" + code;

  async function create() {
    try {
      for (let i = 0; i < 6; i++) {
        const c = newCode();
        if (await createRoom(c, G.newRoom(myId))) { await enter(c); return; }
      }
      toast("Couldn't make a room. Try again.");
    } catch { toast("Connection problem. Check your internet."); }
  }

  async function enter(c) {
    c = String(c || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (c.length !== 4) { toast("Room codes have 4 letters."); return; }
    let row;
    try { row = await getRoom(c); } catch { toast("Connection problem. Check your internet."); return; }
    if (!row) { toast(`No room called ${c}.`); renderHome(); return; }
    code = c; state = row.state; version = row.version; lastKey = ""; draft = {};
    if (location.hash.slice(1) !== c) history.replaceState(null, "", "#" + c);
    buildRoom();
    render();
    if (!G.P(state, myId) && state.phase === "lobby") await act({ type: "join" });
    poll();
  }

  function leave() {
    code = null; state = null; clearTimeout(pollT);
    history.replaceState(null, "", location.pathname + location.search);
    renderHome();
  }

  // ---------------------------------------------------------------- pieces
  const avOf = id => { const p = G.P(state, id); return p ? G.av(p) : ["🙂", "Player"]; };
  const avatar = (id, cls = "") => { const [e, n] = avOf(id); return `<span class="av ${cls}" title="${esc(n)}"><span class="e">${e}</span><small>${esc(n)}${id === myId ? " · you" : ""}</small></span>`; };
  const tile = (i, cls = "") => `<span class="tile ${cls}" style="--c:${L[i].color}">${L[i].k}</span>`;
  const logo = cls => `<span class="logo ${cls}" aria-label="PESTEL">${L.map((x, i) => tile(i)).join("")}</span>`;
  function qr(text) {
    try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
    catch { return ""; }
  }
  const because = r => `<span class="because">Because of <b class="e">${esc(r.idea.e)}</b>, our product…</span>`;
  const clock = (ends, total) => `<div class="clock" data-ends="${ends}" data-total="${total * 1000}"><b></b><i><s></s></i></div>`;

  // ---------------------------------------------------------------- home
  function renderHome() {
    const hashCode = location.hash.slice(1).toUpperCase();
    app.innerHTML = `
    <section class="home">
      ${logo("big")}
      <p class="lead">Future products, one emoji at a time.</p>
      <div class="homeact">
        <button id="h-create" class="btn">New room</button>
        <div class="joinrow">
          <input id="h-code" maxlength="4" autocapitalize="characters" autocomplete="off" value="${esc(hashCode)}" placeholder="CODE" aria-label="Room code">
          <button id="h-join" class="btn ghost">Join</button>
        </div>
      </div>
      <button id="h-rules" class="link">How to play</button>
    </section>`;
    $("#h-join").onclick = () => enter($("#h-code").value);
    $("#h-code").onkeydown = e => { if (e.key === "Enter") $("#h-join").click(); };
    $("#h-create").onclick = create;
    $("#h-rules").onclick = openRules;
  }

  // ---------------------------------------------------------------- room skeleton
  function buildRoom() {
    app.innerHTML = `
    <div class="room">
      <header class="top">
        <button class="brand" id="leave" title="Leave room">${logo("sm")}</button>
        <span class="sp"></span>
        <button id="codeBtn" class="code" title="Show the join QR code"></button>
        <button id="rulesBtn" class="q" aria-label="How to play">?</button>
      </header>
      <p id="net" class="net" hidden>Reconnecting…</p>
      <div id="ctx" class="ctx" hidden></div>
      <nav id="track" class="track" aria-label="Rounds"></nav>
      <main class="stagewrap"><div id="status" class="status"></div><div id="stage" class="stage"></div></main>
    </div>
    <button id="fab" class="fab" hidden><small>⏰ Time's up</small><b></b></button>
    <dialog id="qrDlg" class="qrdlg"><div class="qrbox"></div><p class="bigcode"></p><button class="btn ghost sm" id="qrClose">Close</button></dialog>`;
    $("#leave").onclick = () => { if (confirmLeave()) leave(); };
    $("#rulesBtn").onclick = openRules;
    $("#codeBtn").onclick = () => {
      const d = $("#qrDlg"); $(".qrbox", d).innerHTML = qr(roomLink()); $(".bigcode", d).textContent = code;
      if (d.showModal) d.showModal(); else d.setAttribute("open", "");
    };
    $("#qrClose").onclick = () => { const d = $("#qrDlg"); if (d.close) d.close(); else d.removeAttribute("open"); };
    $("#stage").addEventListener("click", onStageClick);
    $("#fab").onclick = onFab;
    $("#stage").addEventListener("input", onStageInput);
  }
  let leaveArm = 0;
  function confirmLeave() {
    if (Date.now() - leaveArm < 2500) return true;
    leaveArm = Date.now(); toast("Tap again to leave. You can come back with the code."); return false;
  }

  // ---------------------------------------------------------------- render
  function role() {
    const me = G.P(state, myId);
    if (!me) return "new";
    return state.hostId === myId ? "host" : "player";
  }

  function render() {
    if (!code || !state) return renderHome();
    const s = state, r = role();
    $("#codeBtn").textContent = code;
    renderCtx(s);
    renderTrack(s);
    renderStatus(s, r);
    const key = [s.phase, s.li, s.stage, s.hostId, r, s.mode, s.drawer,
      s.product ? s.product.name + s.product.e : "", s.driver ? s.driver.n : "",
      s.phase === "lobby" || r === "new" ? s.players.map(p => p.id + p.av).join() : "",
      s.phase === "write" ? (s.subs[myId] ? "sent" : "draft") : "",
      s.phase === "pitch" ? s.pi + "/" + s.order.join() : "",
      s.phase === "end" ? s.layers.length : ""].join("|");
    if (key !== lastKey) { lastKey = key; renderStage(); }
  }

  function renderCtx(s) {
    const el = $("#ctx");
    el.hidden = !s.product;
    el.innerHTML = (s.product ? `<span class="pchip"><span class="e">${esc(s.product.e)}</span><b>${esc(s.product.name)}</b></span>` : "")
      + (s.driver ? `<button class="dchip" data-t="${esc(s.driver.t)}" title="Random Driver: ${esc(s.driver.t)}"><span class="e">${esc(s.driver.e)}</span><small>${esc(s.driver.t)}</small></button>` : "");
    const d = $(".dchip", el); if (d) d.onclick = () => toast("🎲 " + d.dataset.t);
  }

  function renderTrack(s) {
    const el = $("#track");
    const playing = !["lobby", "product", "sketch", "driver"].includes(s.phase);
    el.hidden = !playing;
    if (!playing) return;
    el.innerHTML = L.map((x, i) => {
      const r = s.rounds[i];
      const now = s.phase !== "end" && i === s.li;
      return `<div class="tr ${now ? "now" : ""} ${r && r.feature ? "done" : ""}" style="--c:${x.color}">
        ${tile(i)}<span class="tri">${r && r.idea ? esc(r.idea.e) : now ? (s.stage === "idea" ? "💡" : "") : ""}</span><span class="trf">${r && r.feature ? esc(r.feature.e.join("")) : now && s.stage === "sol" ? "🛠️" : ""}</span>
      </div>`;
    }).join("");
  }

  function renderStatus(s, r) {
    const el = $("#status");
    let h = "";
    if (s.phase === "write") {
      h += clock(s.ends, s.stage === "idea" ? C.IDEA_SECONDS : C.FEATURE_SECONDS);
      h += `<div class="who">${G.pitchers(s).map(p => `<span class="${s.subs[p.id] ? "ok" : ""}" title="${esc(G.av(p)[1])}">${G.av(p)[0]}</span>`).join("")}</div>`;
    }
    if (s.phase === "pitch" && s.pi < s.order.length) h += clock(s.ends, C.PITCH_SECONDS);
    if (s.phase === "draw") h += clock(s.ends, C.DRAW_SECONDS);
    if (s.phase === "sketch") h += clock(s.ends, C.SKETCH_SECONDS);
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
    tick();
  }

  function tick() {
    const now = Date.now();
    for (const el of $$(".clock")) {
      const ends = +el.dataset.ends, total = +el.dataset.total;
      const left = Math.max(0, Math.ceil((ends - now) / 1000));
      $("b", el).textContent = left > 59 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : left;
      $("s", el).style.width = Math.max(0, Math.min(100, (ends - now) / total * 100)) + "%";
      el.classList.toggle("low", left <= 5 && left > 0);
      el.classList.toggle("over", left === 0);
    }
    autoAdvance(now);
    updateFab(now);
  }
  setInterval(tick, 250);

  // When a clock runs out and the game is waiting for a tap, a big button appears in the middle of the screen.
  function fabAction(now) {
    const s = state; if (!s || !code) return null;
    const me = G.P(s, myId); if (!me || !s.ends || now < s.ends) return null;
    if (s.phase === "pitch" && s.pi < s.order.length) return { act: "next", label: s.pi + 1 < s.order.length ? "Next ▶" : "Done ▶" };
    if (s.mode === "paper" && s.phase === "draw" && (s.hostId === myId || s.creator === myId)) return { act: "drawDone", label: "✓ Done" };
    if (s.mode === "paper" && s.phase === "sketch") return { act: "sketchDone", label: "✓ Done" };
    return null;
  }
  function updateFab(now) {
    const b = $("#fab"); if (!b) return;
    const f = fabAction(now);
    b.hidden = !f;
    if (f) { b.dataset.act = f.act; $("b", b).textContent = f.label; }
  }
  async function onFab() {
    const f = fabAction(Date.now()); if (!f) return;
    const b = $("#fab"); b.hidden = true;
    if (f.act === "next") await act({ type: "next", at: state.pi }, true);
    else await act({ type: f.act }, true);
  }

  // When a clock runs out, one phone moves the game on. The Host goes first; anyone else after a few seconds.
  function autoAdvance(now) {
    const s = state; if (!s || !code || busy) return;
    const me = G.P(s, myId); if (!me) return;
    const lead = s.hostId === myId || (!s.hostId && s.creator === myId);
    if (s.phase === "write" && s.ends && now > s.ends + (lead ? 300 : 4000)) {
      const k = "close" + s.ends;
      if (autoKey !== k) { autoKey = k; act({ type: "close" }, true); }
    }
    if (s.mode === "app" && (s.phase === "draw" || s.phase === "sketch") && s.drawer === myId && s.ends && now > s.ends + 2000) {
      const k = s.phase + s.li + s.ends;
      if (autoKey !== k) { autoKey = k; finishDrawing(); }
    }
  }

  // ---------------------------------------------------------------- drawing
  function paint(ctx, layers, W, Hh) {
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const ly of layers) for (const st of ly.strokes) stroke(ctx, st, W, Hh);
  }
  function stroke(ctx, st, W, Hh) {
    const p = st.p;
    ctx.strokeStyle = st.c; ctx.lineWidth = [0, 0.005, 0.009, 0.016][st.w] * W;
    ctx.beginPath(); ctx.moveTo(p[0] * W / 1000, p[1] * Hh / 1000);
    if (p.length === 2) ctx.lineTo(p[0] * W / 1000 + 0.5, p[1] * Hh / 1000);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * W / 1000, p[i + 1] * Hh / 1000);
    ctx.stroke();
  }

  // A 4:3 sheet of paper. Editable sheets keep their own strokes until they're sent.
  function mountSheet(el, layers, opts = {}) {
    const cv = document.createElement("canvas");
    el.appendChild(cv);
    const ctx = cv.getContext("2d");
    const mine = opts.strokes || [];
    let cur = null;
    function size() {
      const w = el.clientWidth || 300, dpr = Math.min(3, window.devicePixelRatio || 1);
      cv.width = Math.round(w * dpr); cv.height = Math.round(w * 0.75 * dpr);
      cv.style.height = Math.round(w * 0.75) + "px";
      redraw();
    }
    function redraw() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      paint(ctx, layers, cv.width, cv.height);
      paint(ctx, [{ strokes: mine }], cv.width, cv.height);
    }
    if (opts.edit) {
      cv.classList.add("edit");
      const pt = e => { const b = cv.getBoundingClientRect(); return [Math.round((e.clientX - b.left) / b.width * 1000), Math.round((e.clientY - b.top) / b.height * 1000)]; };
      cv.addEventListener("pointerdown", e => {
        e.preventDefault(); cv.setPointerCapture(e.pointerId);
        cur = { c: opts.pen(), w: 2, p: pt(e) }; mine.push(cur); redraw();
      });
      cv.addEventListener("pointermove", e => {
        if (!cur) return;
        const [x, y] = pt(e), n = cur.p.length;
        if (Math.abs(x - cur.p[n - 2]) + Math.abs(y - cur.p[n - 1]) < 5) return;
        if (cur.p.length >= 1200) { cur = { c: cur.c, w: cur.w, p: [cur.p[n - 2], cur.p[n - 1]] }; mine.push(cur); }
        cur.p.push(x, y);
        const W = cv.width, Hh = cv.height, m = cur.p.length;
        ctx.lineCap = "round"; ctx.strokeStyle = cur.c; ctx.lineWidth = [0, 0.005, 0.009, 0.016][cur.w] * W;
        ctx.beginPath(); ctx.moveTo(cur.p[m - 4] * W / 1000, cur.p[m - 3] * Hh / 1000); ctx.lineTo(x * W / 1000, y * Hh / 1000); ctx.stroke();
      });
      const end = () => { cur = null; };
      cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    }
    const ro = "ResizeObserver" in window ? new ResizeObserver(size) : null;
    if (ro) ro.observe(el); else size();
    size();
    return { strokes: mine, redraw, undo() { mine.pop(); redraw(); }, clear() { mine.length = 0; redraw(); } };
  }

  async function finishDrawing() {
    const s = state;
    const type = s.phase === "sketch" ? "sketchDone" : "drawDone";
    const strokes = pad && s.drawer === myId ? pad.strokes : [];
    if (await act({ type, strokes }, true)) { pad = null; draft.draw = null; }
  }

  function savePicture() {
    const cv = document.createElement("canvas"); cv.width = 1600; cv.height = 1200;
    const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 1600, 1200);
    paint(ctx, state.layers, 1600, 1200);
    const a = document.createElement("a");
    a.download = `pestel-${(state.product ? state.product.name : "product").replace(/[^\w]+/g, "-").toLowerCase()}.png`;
    a.href = cv.toDataURL("image/png"); a.click();
  }

  // ---------------------------------------------------------------- emoji picker
  function picker(stage, li) {
    const tabs = stage === "idea" ? [["L" + li, L[li].k, L[li].color]] : [["F", "✨", "#111"]].concat(L.map((x, i) => ["L" + i, x.k, x.color]));
    const cur = draft.tab && tabs.some(t => t[0] === draft.tab) ? draft.tab : tabs[0][0];
    const set = cur === "F" ? G.FEATURES : L[+cur.slice(1)].set;
    return `<div class="picker">
      ${tabs.length > 1 ? `<div class="tabs">${tabs.map(t => `<button class="tab ${t[0] === cur ? "on" : ""}" style="--c:${t[2]}" data-act="tab" data-t="${t[0]}">${t[1]}</button>`).join("")}</div>` : ""}
      <div class="grid">${set.map(e => `<button class="em ${draft.sel.includes(e) ? "on" : ""}" data-act="em" data-e="${esc(e)}">${e}</button>`).join("")}</div>
      <label class="kb"><span>⌨️</span><input id="kbIn" data-kb="1" inputmode="text" autocomplete="off" placeholder="Any emoji from your keyboard" aria-label="Type any emoji"></label>
    </div>`;
  }
  function addEmoji(e) {
    const max = state.stage === "idea" ? 1 : C.MAX_FEATURE_EMOJIS;
    if (max === 1) draft.sel = [e];
    else if (draft.sel.length < max) draft.sel.push(e);
    else { toast(`Up to ${max} emojis. Tap one above to remove it.`); return; }
  }

  // ---------------------------------------------------------------- stages
  function renderStage() {
    const s = state, r = role(), el = $("#stage");
    const host = s.hostId;
    const hostAv = host ? avOf(host) : ["👑", "Host"];
    const lt = L[s.li];
    const round = s.rounds[s.li];
    const isRunner = r === "host" || s.creator === myId;
    pad = null;
    let h = "";

    if (r === "new" && s.phase !== "lobby") {
      h = `<div class="panel center">
        <h2>Who are you?</h2>
        <p class="soft">This game has started. Were you already playing? Tap your animal.</p>
        <div class="avs">${s.players.map(p => `<button class="avbtn" data-act="claim" data-id="${esc(p.id)}">${avatar(p.id)}</button>`).join("")}</div>
        <button class="btn ghost" data-act="join">➕ I'm new</button>
      </div>`;
    }

    else if (s.phase === "lobby") {
      h = `<div class="panel center">
        <div class="qr">${qr(roomLink())}</div>
        <p class="bigcode">${esc(code)}</p>
        <p class="soft">Scan to join</p>
        <div class="avs">${s.players.map(p => `<div class="avwrap">${avatar(p.id, p.id === myId ? "me" : "")}
          ${p.id === myId ? `<button class="mini" data-act="avatar" aria-label="Change my animal">🔀</button>` : `<button class="mini" data-act="remove" data-id="${esc(p.id)}" aria-label="Remove ${esc(G.av(p)[1])}">×</button>`}</div>`).join("")}</div>
        <p class="lbl">Drawing on</p>
        <div class="seg"><button class="${s.mode === "paper" ? "on" : ""}" data-act="mode" data-m="paper">✏️ Paper</button><button class="${s.mode === "app" ? "on" : ""}" data-act="mode" data-m="app">📱 Phone</button></div>
        <button class="btn" data-act="start" ${r === "new" ? "disabled" : ""}>▶ Start</button>
      </div>`;
    }

    else if (s.phase === "product") {
      const pr = s.product;
      h = `<div class="panel center">
        <p class="kicker">🎨 Step 1</p>
        <h2>Draw a product you have</h2>
        <p class="soft">…or a startup you've worked on.</p>
        ${pr ? `<div class="prodcard"><span class="e">${esc(pr.e)}</span><b>${esc(pr.name)}</b><small>${pr.own ? "ours" : "dealt"}</small></div>` : ""}
        ${draft.own ? `<div class="ownform">
            <input id="o-e" data-f="ownE" maxlength="16" value="${esc(draft.ownE || "")}" placeholder="📦" aria-label="Product emoji" class="emin">
            <input id="o-n" data-f="ownN" maxlength="40" value="${esc(draft.ownN || "")}" placeholder="Product name" aria-label="Product name">
            <button class="btn sm" data-act="ownSave">Save</button></div>`
          : `<div class="two"><button class="btn ghost" data-act="own">🏠 We have one</button><button class="btn ghost" data-act="deal">🎲 ${pr && !pr.own ? "Deal again" : "Give us one"}</button></div>`}
        <button class="btn" data-act="sketch" ${pr ? "" : "disabled"}>✏️ Draw it</button>
      </div>`;
    }

    else if (s.phase === "sketch") {
      const drawer = s.drawer === myId;
      h = `<div class="panel center">
        <div class="hero">${avatar(s.drawer, "xl")}</div>
        <h2>${drawer ? "You draw" : `${esc(avOf(s.drawer)[1])} draws`} the product</h2>
        <div class="prodcard sm"><span class="e">${esc(s.product.e)}</span><b>${esc(s.product.name)}</b></div>
        ${s.mode === "paper" ? `<p class="hint">✏️ On paper, in the middle of the table. Leave room around it.</p><button class="btn" data-act="sketchDone">✓ Done</button>`
          : drawer ? sheetEditor("#111111") + `<button class="btn" data-act="finish">✓ Done</button>`
          : `<p class="hint">👀 Watch, and help with ideas.</p>${s.creator === myId ? `<button class="btn ghost sm" data-act="sketchDone">Skip</button>` : ""}`}
      </div>`;
    }

    else if (s.phase === "driver") {
      h = `<div class="panel center">
        <div class="flip"><div class="dcard"><small>🎲 Random Driver</small><span class="e">${esc(s.driver.e)}</span><p>${esc(s.driver.t)}</p></div></div>
        <p class="soft">What does this mean for ${esc(s.product.e)} ${esc(s.product.name)}?</p>
        <button class="btn" data-act="driverGo">▶ Start with ${tile(0, "inl")}</button>
      </div>`;
    }

    else if (s.phase === "host") {
      const idea = s.stage === "idea";
      h = `<div class="panel center">
        <div class="lcard" style="--c:${lt.color}"><b>${lt.k}</b><span>${lt.name}</span><small>${idea ? "💡 Idea" : "🛠️ Solution"}</small></div>
        ${idea ? "" : `<p class="big">${because(round)}</p>`}
        <div class="hero crown">${avatar(host, "xl")}</div>
        <h2>${r === "host" ? "👑 You're the Host" : `👑 ${esc(hostAv[1])} is Host`}</h2>
        <p class="soft">${r === "host" ? (idea ? "Listen, then lock in your favourite idea." : "Listen, pick a feature, then draw it.") : idea ? lt.q : "Turn the idea into a product feature."}</p>
        <button class="btn" data-act="go">▶ Go</button>
        <button class="link" data-act="rehost">🔄 Host is away? Swap</button>
      </div>`;
    }

    else if (s.phase === "write" && r === "player" && !s.subs[myId]) {
      const k = s.li + s.stage;
      if (draft.k !== k) { draft.k = k; draft.sel = []; draft.tab = null; }
      const idea = s.stage === "idea";
      const slots = idea ? 1 : C.MAX_FEATURE_EMOJIS;
      h = `<div class="panel center">
        ${idea ? `<div class="lcard sm" style="--c:${lt.color}"><b>${lt.k}</b><span>${lt.name}</span></div><p class="big">${esc(lt.q)}</p>`
          : `<p class="big">${because(round)}</p>`}
        <div class="slots">${Array.from({ length: slots }, (_, i) => `<button class="slot ${draft.sel[i] ? "on" : ""}" data-act="unsel" data-i="${i}" aria-label="${draft.sel[i] ? "Remove" : "Empty"}">${draft.sel[i] ? esc(draft.sel[i]) : ""}</button>`).join("")}</div>
        ${idea ? `<p class="hint">🃏 Stuck? Flip a Noun + an Impact card.</p>` : ""}
        ${picker(s.stage, s.li)}
        <button class="btn stick" data-act="send" ${draft.sel.length ? "" : "disabled"}>Send ${draft.sel.length ? esc(draft.sel.join("")) : ""}</button>
      </div>`;
    }

    else if (s.phase === "write" && r === "player") {
      h = `<div class="panel center">
        <p class="kicker">✓ Sent</p>
        <div class="bigemo">${esc(s.subs[myId].e.join(""))}</div>
        <p class="soft">Get your 30-second pitch ready.</p>
        <button class="btn ghost sm" data-act="unsend">✏️ Change</button>
      </div>`;
    }

    else if (s.phase === "write") {
      h = `<div class="panel center">
        <div class="hero crown">${avatar(host, "xl")}</div>
        <h2>${r === "host" ? "You're the Host" : `${esc(hostAv[1])} is Host`}</h2>
        ${s.stage === "idea" ? `<p class="big">${esc(lt.q)}</p>` : `<p class="big">${because(round)}</p>`}
        <p class="soft">The others are choosing…</p>
        ${isRunner ? `<button class="btn ghost sm" data-act="close">⏭ Reveal now</button>` : ""}
      </div>`;
    }

    else if (s.phase === "pitch" && s.pi < s.order.length) {
      const id = s.order[s.pi], sub = s.subs[id];
      h = `<div class="panel center">
        ${s.stage === "idea" ? `<div class="lcard sm" style="--c:${lt.color}"><b>${lt.k}</b><span>${lt.name}</span></div>` : `<p class="big">${because(round)}</p>`}
        <p class="kicker">🎤 Pitch ${s.pi + 1} of ${s.order.length}</p>
        <div class="spot">${avatar(id, "lg")}<div class="bigemo">${esc(sub.e.join(""))}</div></div>
        <div class="queue">${s.order.map((o, i) => `<span class="${i < s.pi ? "past" : i === s.pi ? "cur" : ""}">${avOf(o)[0]}</span>`).join("")}</div>
        <button class="btn" data-act="next">${s.pi + 1 < s.order.length ? "Next ▶" : "Done ▶"}</button>
      </div>`;
    }

    else if (s.phase === "pitch") {
      const idea = s.stage === "idea";
      h = `<div class="panel center">
        ${idea ? `<div class="lcard sm" style="--c:${lt.color}"><b>${lt.k}</b><span>${lt.name}</span></div>` : `<p class="big">${because(round)}</p>`}
        <h2>${r === "host" ? (idea ? "👑 Lock in your favourite" : "👑 Pick the feature") : `👑 ${esc(hostAv[1])} is choosing`}</h2>
        <div class="cards">${s.order.filter(id => s.subs[id]).map(id => `<button class="pcard ${draft.pick === id ? "on" : ""}" data-act="choose" data-id="${esc(id)}" ${r === "host" ? "" : "disabled"}>
          <span class="bigemo">${esc(s.subs[id].e.join(""))}</span><span class="by">${avOf(id)[0]}</span></button>`).join("")}</div>
        ${r === "host" ? `<button class="btn" data-act="pick" ${draft.pick && s.subs[draft.pick] ? "" : "disabled"}>🔒 Lock it</button>` : ""}
      </div>`;
    }

    else if (s.phase === "draw") {
      const me = s.drawer === myId;
      h = `<div class="panel center">
        <div class="feat" style="--c:${lt.color}">${tile(s.li)}<span class="e">${esc(round.idea.e)}</span><span class="arr">→</span><span class="e">${esc(round.feature.e.join(""))}</span></div>
        <h2>${me ? "✏️ Draw it onto the product" : `✏️ ${esc(hostAv[1])} draws it`}</h2>
        ${s.mode === "paper" ? `<p class="hint">On the paper product. 30 seconds!</p>${isRunner ? `<button class="btn" data-act="drawDone">✓ Done</button>` : ""}`
          : me ? sheetEditor(lt.color) + `<button class="btn" data-act="finish">✓ Done</button>`
          : `<div class="sheet" data-sheet="view"></div><p class="soft">You'll see it when the time's up.</p>${s.creator === myId ? `<button class="btn ghost sm" data-act="drawDone">Skip</button>` : ""}`}
      </div>`;
    }

    else if (s.phase === "end") {
      h = `<div class="panel center">
        <p class="kicker">🏁 The future of</p>
        <div class="prodcard"><span class="e">${esc(s.product.e)}</span><b>${esc(s.product.name)}</b></div>
        <p class="soft">🎲 ${esc(s.driver.e)} ${esc(s.driver.t)}</p>
        ${s.mode === "app" && s.layers.length ? `<div class="sheet" data-sheet="view"></div><button class="btn ghost sm" data-act="save">⬇ Save picture</button>` : ""}
        <ol class="summary">${s.rounds.map((x, i) => `<li style="--c:${L[i].color}">${tile(i)}<span class="e">${esc(x.idea.e)}</span><span class="arr">→</span><span class="e">${esc(x.feature.e.join(""))}</span></li>`).join("")}</ol>
        <h3>Talk it over</h3>
        <ul class="talk"><li><span class="e">🥇</span>Which feature would you build first?</li><li><span class="e">😨</span>Which future worries you most?</li><li><span class="e">🔁</span>What would you change about the product today?</li></ul>
        <button class="btn ghost" data-act="again">🔁 Play again</button>
      </div>`;
    }

    el.innerHTML = h;
    // mount drawings
    for (const sh of $$("[data-sheet]", el)) {
      if (sh.dataset.sheet === "edit") {
        if (!draft.draw || draft.draw.k !== s.phase + s.li) draft.draw = { k: s.phase + s.li, strokes: [], pen: sh.dataset.pen };
        pad = mountSheet(sh, s.layers, { edit: true, strokes: draft.draw.strokes, pen: () => draft.draw.pen });
      } else mountSheet(sh, s.layers);
    }
    const kb = $("#kbIn"); if (kb) kb.addEventListener("change", onKeyboardEmoji);
  }

  function sheetEditor(color) {
    const pens = color === "#111111" ? ["#111111"] : [color, "#111111"];
    const cur = draft.draw && draft.draw.pen && pens.includes(draft.draw.pen) ? draft.draw.pen : pens[0];
    return `<div class="sheet" data-sheet="edit" data-pen="${cur}"></div>
      <div class="tools">${pens.length > 1 ? pens.map(p => `<button class="pen ${p === cur ? "on" : ""}" style="--c:${p}" data-act="pen" data-c="${p}" aria-label="Pen colour"></button>`).join("") : ""}
      <button class="btn ghost sm" data-act="undo">↩ Undo</button><button class="btn ghost sm" data-act="clear">🗑 Clear</button></div>`;
  }

  // ---------------------------------------------------------------- input
  function onStageInput(e) {
    const f = e.target.dataset.f; if (f) draft[f] = e.target.value;
    if (e.target.dataset.kb) {
      const got = G.emojis([e.target.value], 3);
      if (got.length) { e.target.value = ""; got.forEach(addEmoji); renderStage(); setTimeout(() => { const k = $("#kbIn"); if (k) k.focus(); }, 0); }
    }
  }
  function onKeyboardEmoji(e) { if (e.target.value && !G.emojis([e.target.value], 1).length) { toast("That isn't an emoji."); e.target.value = ""; } }

  async function onStageClick(e) {
    const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
    const a = b.dataset.act;
    switch (a) {
      case "join": return act({ type: "join" });
      case "claim": return act({ type: "claim", target: b.dataset.id });
      case "avatar": return act({ type: "avatar" });
      case "remove": return act({ type: "remove", target: b.dataset.id });
      case "mode": return act({ type: "mode", mode: b.dataset.m });
      case "start": return act({ type: "start" });
      case "own": draft.own = true; renderStage(); setTimeout(() => { const n = $("#o-n"); if (n) n.focus(); }, 0); return;
      case "ownSave": if (await act({ type: "product", own: true, name: draft.ownN, e: draft.ownE })) { draft.own = false; renderStage(); } return;
      case "deal": return act({ type: "product" });
      case "sketch": return act({ type: "sketch" });
      case "sketchDone": return act({ type: "sketchDone" });
      case "finish": return finishDrawing();
      case "pen": draft.draw.pen = b.dataset.c; $$(".pen").forEach(x => x.classList.toggle("on", x === b)); return;
      case "undo": if (pad) pad.undo(); return;
      case "clear": if (pad) pad.clear(); return;
      case "driverGo": return act({ type: "driverGo" });
      case "go": return act({ type: "go" });
      case "rehost": return act({ type: "rehost" });
      case "tab": draft.tab = b.dataset.t; return renderStage();
      case "em": {
        const x = b.dataset.e, i = draft.sel.indexOf(x);
        if (i >= 0 && state.stage !== "idea") draft.sel.splice(i, 1); else addEmoji(x);
        return renderStage();
      }
      case "unsel": draft.sel.splice(+b.dataset.i, 1); return renderStage();
      case "send": return act({ type: "submit", e: draft.sel });
      case "unsend": {
        const sub = state.subs[myId]; if (sub) draft.sel = sub.e.slice();
        draft.k = state.li + state.stage;
        return act({ type: "unsubmit" });
      }
      case "close": return act({ type: "close" });
      case "next": return act({ type: "next", at: state.pi }, true);
      case "choose": draft.pick = b.dataset.id; $$(".pcard").forEach(x => x.classList.toggle("on", x === b)); { const l = $("[data-act=pick]"); if (l) l.disabled = false; } return;
      case "pick": if (await act({ type: "pick", target: draft.pick })) draft.pick = null; return;
      case "drawDone": return act({ type: "drawDone" });
      case "save": return savePicture();
      case "again": return act({ type: "again" });
    }
  }

  // ---------------------------------------------------------------- rules
  function openRules() { const d = $("#rules"); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
  const closeRules = () => { const d = $("#rules"); if (d.close) d.close(); else d.removeAttribute("open"); };
  $("#rulesClose").onclick = closeRules;
  $("#rulesX").onclick = closeRules;
  $("#rules").addEventListener("click", e => { if (e.target.id === "rules") closeRules(); });

  window.addEventListener("hashchange", () => {
    const c = location.hash.slice(1).toUpperCase();
    if (c && c !== code) enter(c);
  });

  // boot: scanning the QR opens the room straight away, no name needed
  const start = location.hash.slice(1).toUpperCase();
  if (start.length === 4) enter(start); else renderHome();
})();
