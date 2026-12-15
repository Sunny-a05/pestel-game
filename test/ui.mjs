// Real-click UI test over the Chrome DevTools Protocol: a Table screen + two phones play by tapping, one bot fills a seat.
// Usage: node test/ui.mjs <output folder> [letters, e.g. 203]
import { spawn } from "node:child_process"; import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { fileURLToPath } from "node:url";
const out = process.argv[2], LET = (process.argv[3] || "203").split("").map(Number);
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
async function page(name, w, h, mobile = true) {
  const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Runtime.enable", {}, sessionId); await send("Page.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile }, sessionId);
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
      if (!/^0[0-5]/.test(file)) await P.js("(()=>{const a=document.getElementById('alert'); if(a) a.hidden=true; return 1})()");
      const hgt = await P.js("document.documentElement.scrollHeight");
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: Math.min(hgt, 3000), deviceScaleFactor: mobile ? 2 : 1, mobile }, sessionId); await sleep(400);
      const r = await send("Page.captureScreenshot", { format: "png" }, sessionId);
      fs.writeFileSync(`${out}/${file}.png`, Buffer.from(r.result.data, "base64"));
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile }, sessionId);
      if (await P.js("document.documentElement.scrollWidth > window.innerWidth + 1")) overflows.push(`${name}:${file}`);
    }
  };
  return P;
}

const st = async c => (await get(c)).state;
async function until(c, pred, ms = 15000) { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await st(c); if (pred(s)) return s; await sleep(400); } throw new Error("timeout waiting; phase " + (s && s.phase)); }
const noAlert = P => P.js("(()=>{const a=document.getElementById('alert'); a.hidden=true; return 1})()");

try {
  const T = await page("T", 1280, 800, false), A = await page("A", 390, 844), B = await page("B", 360, 740);
  await T.go(`${URL0}?p=t`); await T.shot("00-home");
  await T.click("#h-create", 2500);
  let code = null;
  for (let t = 0; t < 40 && !code; t++) { code = await T.js("location.hash.slice(1) || null"); if (!code) await sleep(250); }
  if (!code) throw new Error("room did not open");
  log("room", code);
  // Same browser, new tab, types the code: must become a player, not a second Table screen.
  { const T2 = await page("T2", 390, 844); await T2.go(`${URL0}?p=t`); await T2.js(`document.querySelector('#h-code').value='${code}'`); await T2.click("#h-join", 2500);
    const v = await T2.js("document.querySelector('.table') ? 'TABLE' : document.querySelector('.join') ? 'JOIN' : 'OTHER'");
    log("same-browser second tab shows:", v); if (v !== "JOIN") throw new Error("second tab became " + v);
    await T.js("location.reload()"); await sleep(3000);
    if (!(await T.has(".table"))) throw new Error("Table tab lost its role after refresh"); log("table tab keeps its role after refresh"); }
  await A.go(`${URL0}?p=a#${code}`); await A.shot("01-join-A");
  await A.type("#p-name", "Mai"); await A.click("[data-ui=join]", 1500);
  await B.go(`${URL0}?p=b#${code}`);
  await B.click("[data-ui=av][data-i='5']", 400); await B.click("[data-ui=join]", 1500);
  await bot(code, "bot-c", { type: "join", av: 9, name: "Bot" });
  const idA = await A.js("localStorage.getItem('pestel.id.a')"), idB = await B.js("localStorage.getItem('pestel.id.b')");
  const pages = { [idA]: A, [idB]: B };
  await sleep(2500);
  await T.shot("02-lobby-T"); await A.shot("02-lobby-A");
  await T.click("[data-a=start]", 2500); log("started");
  await noAlert(T);
  await T.js(`(()=>{const e=document.querySelector('#t-prod'); e.value='Bike-sharing app'})()`); await T.click("[data-ui=setProduct]", 2000);
  await T.shot("03-product-T");
  await T.click("[data-a=sketch]", 2000);
  let s = await st(code); await T.shot("04-sketch-T");
  if (pages[s.drawer]) { await pages[s.drawer].shot("04-sketch-drawer"); await pages[s.drawer].click("[data-a=sketchDone]", 2500); }
  else await T.click("[data-a=sketchDone]", 2500);
  await sleep(3200); await T.shot("05-driver-T"); await A.shot("05-driver-A");
  await T.click("[data-a=driverGo]", 2500);

  for (const [n, li] of LET.entries()) {
    s = await until(code, x => x.phase === "pick");
    if (n === 0) { await noAlert(T); await T.shot("06-pick-T"); }
    const hp = pages[s.hostId];
    if (n % 2 === 1 && hp) await hp.click(`[data-a=pickLetter][data-li='${li}']`, 2000);
    else await T.click(`[data-a=pickLetter][data-li='${li}']`, 2000);
    for (const stage of ["idea", "sol"]) {
      s = await until(code, x => x.phase === "write" && x.stage === stage);
      log(G.LETTERS[li].k, stage, "host", s.hostId.slice(0, 6));
      for (const pid of s.players.map(p => p.id).filter(x => x !== s.hostId)) {
        const pg = pages[pid];
        if (pg) {
          await pg.click(".grid .ge:nth-child(" + (2 + n) + ")", 500);
          if (stage === "sol") { await pg.click(".grid .ge:nth-child(9)", 500); await pg.click(".grid .ge:nth-child(14)", 500); }
          await sleep(800);
          if (n === 0) await pg.shot(`1${stage === "idea" ? 0 : 5}-write-${stage}-${pg.name}`);
          // B leaves letter 2's idea unfinished: the Table screen continues without them
          if (!(pg === B && n === 1 && stage === "idea")) await pg.click("[data-ui=done]", 1500);
        } else await bot(code, pid, { type: "done", e: stage === "idea" ? [G.LETTERS[li].set[n]] : ["🔋", "♻️"] });
      }
      await sleep(2000);
      s = await st(code);
      if (s.phase === "write") {
        await noAlert(T); await T.shot(`2${n}-stuck-${stage}-T`);
        log("  forcing; B selected:", JSON.stringify(s.subs[idB]));
        await T.click("[data-a=force]", 2000);
      }
      s = await until(code, x => x.phase === "pitch");
      if (s.subs[idB] && !s.order.includes(idB) && s.hostId !== idB) throw new Error("unfinished pick not sent");
      if (n === 0) { await sleep(1500); await noAlert(T); await T.shot(`1${stage === "idea" ? 1 : 6}-pitch-T`); const o = pages[s.order[0]] || A; await o.shot(`1${stage === "idea" ? 1 : 6}-pitch-${o.name}`); }
      let byPhone = 0;
      while ((await st(code)).phase === "pitch") {
        const x = await st(code), pp = pages[x.order[x.pi]];
        if (pp) { await pp.click("[data-a=next]", 1800); const y = await st(code); if (y.phase === "pitch" && y.pi !== x.pi + 1) throw new Error("pitcher's I'm done did not move on"); byPhone++; continue; }
        await T.js(`(()=>{const b=document.querySelector('[data-a=next]'); b&&b.click()})()`); await sleep(900); await T.js(`(()=>{const b=document.querySelector('[data-a=next]'); b&&b.click()})()`); await sleep(1200); const y = await st(code); if (y.phase === "pitch" && y.pi > x.pi + 1) throw new Error("double tap skipped a pitch"); }
      log("  pitches ended by the pitcher's own phone:", byPhone);
      s = await until(code, x => x.phase === "choose");
      if (n === 0) { await sleep(1200); await noAlert(T); await T.shot(`1${stage === "idea" ? 2 : 7}-choose-T`); }
      const host = pages[s.hostId];
      if (host) { await host.click(".pickcard", 600); if (n === 0) { await noAlert(host); await host.shot(`1${stage === "idea" ? 2 : 7}-choose-host-${host.name}`); } await host.click("[data-ui=lock]", 2000); }
      else await bot(code, s.hostId, { type: "pick", target: s.order[0] });
      if (stage === "idea") {
        s = await until(code, x => x.phase === "vote");
        for (const pg of [A, B]) { await pg.click("[data-ui=vote][data-axis=x][data-v='" + (1 + n) + "']", 500); await pg.click("[data-ui=vote][data-axis=y][data-v='" + (4 - n) + "']", 500); if (n === 0 && pg === A) { await noAlert(A); await A.shot("13-vote-A"); } await pg.click("[data-ui=voteDone]", 1200); }
        await sleep(1500); if (n === 0) { await noAlert(T); await T.shot("14-vote-T"); }
        await bot(code, "bot-c", { type: "vote", x: 2, y: 3, done: true });
      } else {
        s = await until(code, x => x.phase === "draw");
        if (n === 0) { await sleep(1000); await noAlert(T); await T.shot("18-draw-T"); }
        await T.click("[data-a=drawDone]", 2000);
      }
    }
  }
  s = await until(code, x => x.phase === "pick");
  await sleep(1500); await noAlert(T); await T.shot("30-pick-after3-T");
  await T.js(`const nn=document.querySelector('.note[data-note="${LET[0]}"]'); nn.value='government hides in bunkers'; nn.dispatchEvent(new Event('change',{bubbles:true}))`); await sleep(1500);
  await T.click("[data-a=finish]", 300); await T.click("[data-a=finish]", 3000);
  await sleep(2600); await T.shot("40-end-T"); await A.shot("40-end-A");
  s = await st(code);
  const hosts = s.players.map(p => p.hosted);
  log("final", s.phase, "played", s.played, "hosts", hosts, "note", JSON.stringify(s.rounds[LET[0]].note), "cone", LET.map(i => [s.rounds[i].x, s.rounds[i].y]));
  if (s.phase !== "end") throw new Error("did not end");
  console.log("ROOM", code);
} catch (e) { console.error("FAIL", e.message); process.exitCode = 1; }
finally {
  console.log("page errors:", errors.length ? errors : "none");
  console.log("overflow:", overflows.length ? overflows : "none");
  ws.close(); chrome.kill();
}
