// Real-click UI test over the Chrome DevTools Protocol: two phone pages play by tapping, two bots fill the other seats.
// Usage: node test/ui.mjs <output folder> [paper|app]
import { spawn } from "node:child_process"; import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { fileURLToPath } from "node:url";
const out = process.argv[2], MODE = process.argv[3] || "app";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..").replace(/\\/g, "/");
const URL0 = `file:///${dir.replace(/ /g, "%20")}/index.html`;
fs.mkdirSync(out, { recursive: true });
const ctx = { window: {}, console, Intl }; vm.createContext(ctx);
for (const f of ["config.js", "game.js"]) vm.runInContext(fs.readFileSync(`${dir}/${f}`, "utf8"), ctx);
const C = ctx.window.PESTEL, G = ctx.window.GAME;
const H = { apikey: C.SUPABASE_KEY, "Content-Type": "application/json" }, base = `${C.SUPABASE_URL}/rest/v1/${C.TABLE}`;
const get = async c => (await (await fetch(`${base}?code=eq.${c}&select=state,version`, { headers: H })).json())[0];
async function bot(code, by, a) {
  for (let i = 0; i < 10; i++) {
    a.by = by; a.now = Date.now();
    const row = await get(code), next = G.apply(row.state, a, C);
    const r = await fetch(`${base}?code=eq.${code}&version=eq.${row.version}`, { method: "PATCH", headers: { ...H, Prefer: "return=representation" }, body: JSON.stringify({ state: next, version: row.version + 1 }) });
    if ((await r.json()).length) return;
  }
  throw new Error("bot gave up");
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T0 = Date.now(); const log = (...a) => console.log(`[${Math.round((Date.now() - T0) / 1000)}s]`, ...a);
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=9334", `--user-data-dir=${out}/cdp-prof`, "--no-first-run", "--hide-scrollbars", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "about:blank"], { stdio: "ignore" });
let ws;
for (let i = 0; i < 40; i++) { try { const j = await (await fetch("http://127.0.0.1:9334/json/version")).json(); ws = new WebSocket(j.webSocketDebuggerUrl); break; } catch { await sleep(250); } }
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(), errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a => a.value || a.description).join(" ")); };
const send = (method, params = {}, sessionId) => Promise.race([new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); }), sleep(20000).then(() => { throw new Error("CDP timeout: " + method + " " + JSON.stringify(params).slice(0, 120)); })]);
const overflows = [];
async function page(name, w, h) {
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Runtime.enable", {}, sessionId); await send("Page.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true }, sessionId);
  await send("Emulation.setTouchEmulationEnabled", { enabled: false }, sessionId);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
  const P = {
    name,
    go: async url => { await send("Page.navigate", { url }, sessionId); await sleep(2500); },
    js: async expr => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }, sessionId); if (r.result?.exceptionDetails) throw new Error(expr + " → " + r.result.exceptionDetails.exception?.description); return r.result?.result?.value; },
    has: sel => P.js(`!!document.querySelector(${JSON.stringify(sel)})`),
    click: async (sel, wait = 1200) => {
      for (let t = 0; t < 30; t++) {
        const ok = await P.js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e||e.disabled) return false; e.click(); return true})()`);
        if (ok) { await sleep(wait); return; }
        await sleep(250);
      }
      throw new Error(`${name}: no clickable ${sel}`);
    },
    type: async (sel, v) => { await P.js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); e.value=${JSON.stringify(v)}; e.dispatchEvent(new Event('input',{bubbles:true}));})()`); },
    draw: async (shape) => {
      await send("Page.bringToFront", {}, sessionId);
      const r = await P.js(`(()=>{const c=document.querySelector('canvas.edit'); c.scrollIntoView({block:'center'}); const b=c.getBoundingClientRect(); return {x:b.left,y:b.top,w:b.width,h:b.height}})()`);
      for (const line of shape) {
        const pts = line.map(([u, v]) => [r.x + u * r.w, r.y + v * r.h]);
        await send("Input.dispatchMouseEvent", { type: "mousePressed", x: pts[0][0], y: pts[0][1], button: "left", buttons: 1, clickCount: 1 }, sessionId);
        for (const [x, y] of pts.slice(1)) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "left", buttons: 1 }, sessionId);
        const l = pts[pts.length - 1];
        await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: l[0], y: l[1], button: "left", buttons: 0, clickCount: 1 }, sessionId);
      }
    },
    shot: async file => {
      await send("Page.bringToFront", {}, sessionId); await sleep(300);
      const hgt = await P.js("document.documentElement.scrollHeight");
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(hgt, 3000), deviceScaleFactor: 2, mobile: true }, sessionId); await sleep(400);
      const r = await send("Page.captureScreenshot", { format: "png" }, sessionId);
      fs.writeFileSync(`${out}/${file}.png`, Buffer.from(r.result.data, "base64"));
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true }, sessionId);
      if (await P.js("document.documentElement.scrollWidth > window.innerWidth + 1")) overflows.push(`${name}:${file}`);
    }
  };
  return P;
}
const circle = (cx, cy, rad, n = 24) => [Array.from({ length: n + 1 }, (_, i) => [cx + rad * Math.cos(i / n * 2 * Math.PI), cy + rad * 0.9 * Math.sin(i / n * 2 * Math.PI)])];
const box = [[[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7], [0.3, 0.3]], [[0.3, 0.3], [0.5, 0.15], [0.7, 0.3]]];

try {
  const A = await page("A", 390, 844), B = await page("B", 360, 740);
  await A.go(`${URL0}?p=a`); await A.shot("01-home");
  await A.click("#h-create", 2500);
  let code = null;
  for (let t = 0; t < 40 && !code; t++) { code = await A.js("(document.querySelector('#codeBtn')||{}).textContent || null"); if (!code) await sleep(250); }
  if (!code) throw new Error("room did not open");
  console.log("room", code);
  await B.go(`${URL0}?p=b#${code}`); await sleep(1500);
  await bot(code, "bot-c", { type: "join" }); await bot(code, "bot-d", { type: "join" });
  const idA = await A.js("localStorage.getItem('pestel.id.a')"), idB = await B.js("localStorage.getItem('pestel.id.b')");
  const pages = { [idA]: A, [idB]: B };
  await sleep(2500);
  await B.click("[data-act=avatar]");
  if (MODE === "app") await A.click("[data-act=mode][data-m=app]");
  await sleep(1500);
  await A.shot("02-lobby");
  log("lobby done"); await A.click("[data-act=start]", 2500); log("started");
  await A.click("[data-act=deal]", 2000); await A.shot("03-product-dealt");
  await B.click("[data-act=own]"); await B.type("#o-e", "🤖"); await B.type("#o-n", "Harbour.Space study buddy bot"); await B.shot("04-product-own-form");
  await B.click("[data-act=ownSave]", 2000);
  await A.click("[data-act=sketch]", 2500);
  let s = (await get(code)).state;
  const sketcher = pages[s.drawer];
  if (sketcher) {
    await sleep(1500);
    if (MODE === "app") { await sketcher.draw(box); await sketcher.shot("05-sketch-drawer"); await sketcher.click("[data-act=finish]", 2500); }
    else { await sketcher.shot("05-sketch-paper"); await sketcher.click("[data-act=sketchDone]", 2500); }
  } else {
    await A.shot("05-sketch-watch");
    await bot(code, s.drawer, { type: "sketchDone", strokes: [{ c: "#111111", w: 2, p: [300, 300, 700, 300, 700, 700, 300, 700, 300, 300] }] });
  }
  await sleep(2500);
  await A.shot("06-driver");
  await A.click("[data-act=driverGo]", 2500);

  for (let li = 0; li < 6; li++) {
    for (const stage of ["idea", "sol"]) {
      s = (await get(code)).state;
      log(G.LETTERS[li].k, stage, "phase", s.phase, "host", s.hostId.slice(0, 6));
      if (s.phase !== "host") throw new Error(`expected host phase, got ${s.phase} at ${li} ${stage}`);
      if (li === 0) { await A.shot(`1${stage === "idea" ? 0 : 5}-host-${stage}`); }
      await A.click("[data-act=go]", 2500);
      s = (await get(code)).state;
      for (const pid of s.players.map(p => p.id).filter(x => x !== s.hostId)) {
        const pg = pages[pid];
        if (pg) {
          if (stage === "idea") await pg.click(".grid .em:nth-child(" + (3 + li) + ")", 600);
          else { await pg.click("[data-act=tab][data-t=F]", 600); await pg.click(".grid .em:nth-child(2)", 500); await pg.click(".grid .em:nth-child(9)", 500); }
          if (li === 0) await pg.shot(`1${stage === "idea" ? 1 : 6}-write-${stage}-${pg.name}`);
          await pg.click("[data-act=send]", 1500);
        } else if (pid === "bot-c" || li !== 1) {
          await bot(code, pid, { type: "submit", e: stage === "idea" ? [G.LETTERS[li].set[li + 1]] : ["🔋", "♻️"] });
        }
      }
      await sleep(2000);
      s = (await get(code)).state;
      if (s.phase === "write") {
        // one bot sat out: wait for the clock, the Host's phone (or anyone's) should close it
        const wait = s.ends - Date.now() + 6000;
        console.log(`  waiting ${Math.round(wait / 1000)}s for auto-close at ${G.LETTERS[li].k} ${stage}`);
        if (li === 1 && stage === "idea") { await sleep(Math.max(0, s.ends - Date.now() - 3000)); await A.shot("12-write-clock-low"); }
        await sleep(Math.max(0, s.ends - Date.now() + 6000));
        s = (await get(code)).state;
        if (s.phase !== "pitch") throw new Error("auto-close did not happen: " + s.phase);
      }
      await sleep(2000);
      if (li === 0) await A.shot(`1${stage === "idea" ? 2 : 7}-pitch-${stage}`);
      if (li === 0 && stage === "idea") {
        // let the first pitch clock run out: the big centre button must appear, and tapping it moves on exactly one pitch
        s = (await get(code)).state;
        await sleep(Math.max(0, s.ends - Date.now() + 1500));
        const shown = await B.js("!document.querySelector('#fab').hidden && document.querySelector('#fab').textContent");
        log("  centre button on B after time-up:", JSON.stringify(shown));
        if (!shown) throw new Error("centre Next button did not appear");
        await A.shot("12b-timeup-centre-button");
        const before = (await get(code)).state.pi;
        await A.js("document.querySelector('#fab').click(); document.querySelector('#fab') && 1");
        await B.js("document.querySelector('#fab').click(); 1");
        await sleep(2500);
        const after = (await get(code)).state.pi;
        log("  pi before/after two taps:", before, after);
        if (after !== before + 1) throw new Error("two taps did not move exactly one pitch");
        if (!(await A.js("document.querySelector('#fab').hidden"))) throw new Error("centre button stayed after Next");
      }
      while ((await get(code)).state.pi < s.order.length) await A.click("[data-act=next]", 1300);
      await sleep(1500);
      s = (await get(code)).state;
      const hostPage = pages[s.hostId];
      log("  choosing; host is", hostPage ? hostPage.name : "bot");
      if (hostPage) {
        await hostPage.click(".pcard", 400);
        if (li === 0 || !hostPage.shotPick) { await hostPage.shot(`1${stage === "idea" ? 3 : 8}-choose-${stage}-host`); hostPage.shotPick = 1; }
        await hostPage.click("[data-act=pick]", 2500);
      } else {
        if (li === 0) await A.shot(`1${stage === "idea" ? 3 : 8}-choose-${stage}-watch`);
        await bot(code, s.hostId, { type: "pick", target: s.order[0] });
        await sleep(2500);
      }
    }
    s = (await get(code)).state;
    if (s.phase !== "draw") throw new Error("expected draw, got " + s.phase);
    const dp = pages[s.drawer];
    if (dp && MODE === "app") {
      await sleep(800);
      await dp.draw(circle(0.2 + li * 0.12, 0.2 + (li % 3) * 0.25, 0.06));
      if (!dp.shotDraw) { await dp.shot(`19-draw-${dp.name}`); dp.shotDraw = 1; }
      await dp.click("[data-act=finish]", 2500);
    } else if (dp) {
      if (!dp.shotDraw) { await dp.shot(`19-draw-paper-${dp.name}`); dp.shotDraw = 1; }
      await dp.click("[data-act=drawDone]", 2500);
    } else {
      if (li === 2) {
        // let this bot's clock run out: nothing should break while others wait
        await A.shot("20-draw-watch");
      }
      await bot(code, s.drawer, { type: "drawDone", strokes: [{ c: G.LETTERS[li].color, w: 2, p: [100 + li * 120, 800, 200 + li * 120, 900] }] });
      await sleep(2500);
    }
    if (li === 2) { const ADM = await page("ADM", 1280, 900); await ADM.go(`${URL0.replace("index.html", "admin.html")}#${code}`); await sleep(2500); await ADM.shot("25-admin-midgame"); globalThis.ADM = ADM; }
    console.log(`  ${G.LETTERS[li].k} done: hosts so far`, JSON.stringify((await get(code)).state.players.map(p => p.hosted)));
  }
  await sleep(2500);
  s = (await get(code)).state;
  console.log("final phase:", s.phase, "rounds:", s.rounds.length, "layers:", s.layers.length, "state bytes:", JSON.stringify(s).length);
  await A.shot("30-end-A"); await B.shot("31-end-B");
  await sleep(3500); await globalThis.ADM.shot("33-admin-end");
  log("admin rows/cards:", await globalThis.ADM.js("document.querySelectorAll('.rc').length"), "detail rounds:", await globalThis.ADM.js("document.querySelectorAll('.detail tbody tr').length"));
  // seat recovery: a fresh profile opens the room mid-game
  const N = await page("N", 390, 844);
  await N.go(`${URL0}?p=n#${code}`); await sleep(1500); await N.shot("32-seat-chooser");
  console.log("overflow:", overflows.length ? overflows : "none");
  console.log("page errors:", errors.length ? errors : "none");
  await fetch(`${base}?code=eq.${code}`, { method: "DELETE", headers: H });
} catch (e) { console.log("TEST FAILED:", e.message); console.log("page errors:", errors); }
ws.close(); chrome.kill();
