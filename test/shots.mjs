// Screenshots of the Table screen in every phase at several screen sizes, using a fake room (no database writes).
// Usage: node test/shots.mjs <absolute out dir>
import { spawn } from "node:child_process"; import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { fileURLToPath } from "node:url";
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..").replace(/\\/g, "/");
const URL0 = `file:///${dir.replace(/ /g, "%20")}/index.html`;
const ctx = { window: {}, console, Intl }; vm.createContext(ctx);
for (const f of ["config.js", "game.js"]) vm.runInContext(fs.readFileSync(`${dir}/${f}`, "utf8"), ctx);
const C = ctx.window.PESTEL, G = ctx.window.GAME;
const sleep = ms => new Promise(r => setTimeout(r, ms));
// ---- build one state per phase
const snaps = {}; let s = G.newRoom("TBL", Date.now()); const A = (a) => { a.now = Date.now() - 60000; s = G.apply(s, a, C); };
const names = ["Mai", "", "Ploy", "Tonkla", "", "Nam"];
names.forEach((n, i) => A({ type: "join", by: "p" + i, av: i * 2, name: n }));
snaps.lobby = s;
A({ type: "start", by: "TBL" }); snaps.product0 = s;
A({ type: "product", by: "TBL", own: true, name: "Harbour.Space study buddy bot" }); snaps.product = s;
A({ type: "sketch", by: "TBL" }); snaps.sketch = s;
A({ type: "admin", by: "admin", drv: 5 }); A({ type: "sketchDone", by: "TBL" }); snaps.driver = s;
A({ type: "driverGo", by: "TBL" }); snaps.pick0 = s;
function letter(li, half) {
  A({ type: "pickLetter", by: "TBL", li });
  const ps = () => G.pitchers(s);
  ps().forEach((p, k) => { if (k < ps().length - 1) A({ type: "done", by: p.id, e: [G.LETTERS[li].set[k]] }); else A({ type: "sel", by: p.id, e: [G.LETTERS[li].set[k]] }); });
  if (half === "write") return;
  A({ type: "force", by: "TBL" }); if (half === "pitch") return;
  while (s.phase === "pitch") A({ type: "next", by: "TBL", at: s.pi }); if (half === "choose") return;
  A({ type: "pick", by: s.hostId, target: s.order[0] });
  s.players.slice(0, 4).forEach((p, k) => A({ type: "vote", by: p.id, x: 1 + (k + li) % 4, y: 1 + (k * 3 + li) % 4, done: true })); if (half === "vote") return;
  A({ type: "voteClose", by: "TBL" });
  ps().forEach((p, k) => A({ type: "done", by: p.id, e: [G.FEATURES[k], G.FEATURES[k + 7], G.FEATURES[k + 13]].slice(0, 1 + k % 3) }));
  if (half === "solwrite") return;
  while (s.phase === "pitch") A({ type: "next", by: "TBL", at: s.pi }); if (half === "solchoose") return;
  A({ type: "pick", by: s.hostId, target: s.order[0] }); if (half === "draw") return;
  A({ type: "drawDone", by: "TBL" });
}
const base = JSON.parse(JSON.stringify(s));
for (const [k, half] of [["write", "write"], ["pitch", "pitch"], ["choose", "choose"], ["vote", "vote"], ["solwrite", "solwrite"], ["solchoose", "solchoose"], ["draw", "draw"]]) { s = JSON.parse(JSON.stringify(base)); letter(1, half); snaps[k] = s; }
s = JSON.parse(JSON.stringify(base)); letter(1); letter(4); letter(3);
A({ type: "note", by: "TBL", li: 1, text: "government hides in bunkers" }); snaps.pick3 = s;
A({ type: "finish", by: "TBL" }); snaps.end = s;
for (const v of Object.values(snaps)) v.alert = null;
// ---- browser
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=9335", `--user-data-dir=${out}/prof`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
let ws; for (let i = 0; i < 40; i++) { try { const j = await (await fetch("http://127.0.0.1:9335/json/version")).json(); ws = new WebSocket(j.webSocketDebuggerUrl); break; } catch { await sleep(250); } }
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(); const errs = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description); };
const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
const SIZES = (process.argv[3] || "phone:390x844:m,tablet:820x1180:m,laptop:1366x768,hd:1920x1080").split(",").map(x => { const [n, wh, m] = x.split(":"); const [w, h] = wh.split("x").map(Number); return { n, w, h, m: m === "m" }; });
const only = process.argv[4] ? process.argv[4].split(",") : null;
const report = [];
const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
await send("Runtime.enable", {}, sessionId); await send("Page.enable", {}, sessionId);
let scriptId = null;
for (const [phase, st] of Object.entries(snaps)) {
  if (only && !only.includes(phase)) continue;
  if (scriptId) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: scriptId }, sessionId);
  const stub = `localStorage.setItem('pestel.id','PLAYERX'); sessionStorage.setItem('pestel.table','TBL'); localStorage.setItem('pestel.alert.ROOM', String(Date.now()+9e9));
    const __st=${JSON.stringify(st)};
    window.fetch=async(u,o)=>{ const body= String(u).includes('select=version')&&!String(u).includes('state')?[{version:5}]:[{state:__st,version:5}]; return {ok:true,status:200,json:async()=>body}; };`;
  scriptId = (await send("Page.addScriptToEvaluateOnNewDocument", { source: stub }, sessionId)).result.identifier;
  for (const z of SIZES) {
    await send("Emulation.setDeviceMetricsOverride", { width: z.w, height: z.h, deviceScaleFactor: 1, mobile: z.m }, sessionId);
    await send("Page.navigate", { url: URL0 + "?v=" + phase + z.n + "#ROOM" }, sessionId); await sleep(z === SIZES[0] ? 2500 : 1500);
    const m = (await send("Runtime.evaluate", { expression: `(()=>{const d=document.documentElement; const bad=[]; document.querySelectorAll('#app *').forEach(e=>{const r=e.getBoundingClientRect(); if(r.width&&(r.right>innerWidth+2||r.left<-2)) bad.push((e.className||e.tagName)+':'+Math.round(r.left)+'..'+Math.round(r.right))}); return {sh:d.scrollHeight,sw:d.scrollWidth,bad:[...new Set(bad)].slice(0,6)}})()`, returnByValue: true }, sessionId)).result.result.value;
    report.push(`${phase.padEnd(10)} ${z.n.padEnd(6)} ${z.w}x${z.h} height ${m.sh}${m.sh > z.h ? " (scrolls " + (m.sh - z.h) + ")" : ""}${m.sw > z.w ? " WIDE " + m.sw : ""} ${m.bad.length ? "OFFSCREEN " + m.bad.join(" | ") : ""}`);
    const r = await send("Page.captureScreenshot", { format: "png" }, sessionId);
    fs.writeFileSync(`${out}/${phase}-${z.n}.png`, Buffer.from(r.result.data, "base64"));
  }
}
console.log(report.join("\n")); console.log("errors:", errs.length ? errs : "none");
ws.close(); chrome.kill();
