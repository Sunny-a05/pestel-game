// Plays full PESTEL games through game.js in a Node VM and checks the rules.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ctx = { window: {}, Intl, Math, JSON, Date, Array, String, Object, Error, console };
vm.createContext(ctx);
for (const f of ["config.js", "game.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
const G = ctx.window.GAME, C = ctx.window.PESTEL;

let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log("FAIL:", msg); } };
const throws = (fn, msg) => { try { fn(); fails++; console.log("FAIL (no error):", msg); } catch { } };

function play(n, mode) {
  const ids = Array.from({ length: n }, (_, i) => "p" + i);
  let s = G.newRoom(ids[0]);
  let t = 1e12;
  const A = (by, a) => { s = G.apply(s, Object.assign({ by, now: (t += 1000) }, a), C); return s; };
  for (const id of ids.slice(1)) A(id, { type: "join" });
  ok(new Set(s.players.map(p => p.av)).size === n, "unique avatars");
  A(ids[1], { type: "avatar" });
  ok(new Set(s.players.map(p => p.av)).size === n, "unique avatars after shuffle");
  A(ids[0], { type: "mode", mode });
  throws(() => G.apply(s, { by: "zz", type: "start" }, C), "stranger cannot start");
  A(ids[0], { type: "start" });
  ok(s.phase === "product", "product phase");
  throws(() => A(ids[0], { type: "sketch" }), "sketch needs a product");
  throws(() => A(ids[0], { type: "product", own: true, name: "  " }), "own product needs a name");
  A(ids[1], { type: "product" });
  const first = s.product.name;
  A(ids[1], { type: "product" });
  ok(s.product.name !== first, "redeal gives another product");
  A(ids[2 % n], { type: "product", own: true, name: "Harbour bot", e: "🤖 extra" });
  ok(s.product.e === "🤖" && s.product.own, "own product with emoji");
  A(ids[0], { type: "sketch" });
  ok(s.phase === "sketch" && s.drawer, "sketch phase has a drawer");
  A(s.drawer, { type: "sketchDone", strokes: [{ c: "#111111", w: 2, p: [0, 0, 500, 500, 1200, -5] }] });
  ok(s.phase === "driver" && s.driver && s.driver.t, "random driver revealed");
  if (mode === "app") ok(s.layers.length === 1 && s.layers[0].strokes[0].p[4] === 1000 && s.layers[0].strokes[0].p[5] === 0, "strokes clamped");
  A(ids[0], { type: "driverGo" });

  const hosts = [];
  for (let li = 0; li < 6; li++) {
    for (const stage of ["idea", "sol"]) {
      ok(s.phase === "host" && s.stage === stage && s.li === li, `host phase ${li} ${stage}`);
      if (li === 2 && stage === "idea") { const before = s.hostId; A(ids[0], { type: "rehost" }); ok(s.hostId !== before || n === 1, "rehost swaps host"); }
      hosts.push(s.hostId);
      ok(hosts.length < 2 || hosts[hosts.length - 1] !== hosts[hosts.length - 2], "no same host twice in a row");
      A(ids[0], { type: "go" });
      ok(s.phase === "write", "write phase");
      const others = ids.filter(id => id !== s.hostId);
      throws(() => A(s.hostId, { type: "submit", e: ["🔥"] }), "host cannot submit");
      if (stage === "idea") {
        throws(() => A(others[0], { type: "submit", e: ["hello"] }), "text is not an emoji");
        A(others[0], { type: "submit", e: ["🔥🌊"] });
        ok(s.subs[others[0]].e.length === 1, "idea keeps 1 emoji");
      } else {
        A(others[0], { type: "submit", e: ["🧊", "🚚", "📱", "💡"] });
        ok(s.subs[others[0]].e.length === 3, "feature keeps 3 emojis");
      }
      // late timer: one player never answers when n > 3
      const answer = n > 3 ? others.slice(1, -1) : others.slice(1);
      for (const id of answer) A(id, { type: "submit", e: ["👨‍👩‍👧", "🏳️‍🌈"] });
      if (s.phase === "write") {
        throws(() => G.apply(s, { by: others[1] || others[0], type: "close", now: s.ends - 5000 }, C), "non-host cannot close early");
        s = G.apply(s, { by: others[0], type: "close", now: s.ends + 1 }, C);
      }
      ok(s.phase === "pitch" && s.order.length === (n > 3 ? others.length - 1 : others.length), "pitch order has everyone who answered");
      ok(s.subs[others[1] || others[0]].e[0] === (others[1] ? "👨‍👩‍👧" : s.subs[others[0]].e[0]), "family emoji kept whole");
      throws(() => A(ids[0], { type: "next", at: s.pi + 1 }), "stale Next is refused");
      for (let i = 0; i < s.order.length; i++) A(ids[0], { type: "next", at: s.pi });
      ok(s.ends === 0, "pitches done");
      throws(() => A(others[0], { type: "pick", target: others[0] }), "only host picks");
      A(s.hostId, { type: "pick", target: s.order[0] });
    }
    ok(s.phase === "draw" && s.drawer === s.hostId, "draw phase");
    const r = s.rounds[li];
    ok(r.idea && r.idea.e && r.feature && r.feature.e.length, "round recorded");
    A(s.hostId, { type: "drawDone", strokes: [{ c: G.LETTERS[li].color, w: 3, p: [10, 10, 20, 20] }] });
  }
  ok(s.phase === "end", "game ends after L");
  ok(s.rounds.length === 6, "six rounds");
  ok(s.t0 && s.endAt && s.rounds.every(r => r.ideaAt && r.solAt && r.doneAt), "timestamps recorded");
  if (mode === "app") ok(s.layers.length === 7, "product + 6 feature drawings");
  const counts = ids.map(id => hosts.filter(h => h === id).length);
  const size = JSON.stringify(s).length;
  A(ids[1], { type: "again" });
  ok(s.phase === "lobby" && s.players.length === n, "play again keeps players");
  return { counts, size };
}

// Empty write phase extends the clock instead of moving on.
{
  let s = G.newRoom("a"); s = G.apply(s, { by: "b", type: "join" }, C); s = G.apply(s, { by: "c", type: "join" }, C);
  s = G.apply(s, { by: "a", type: "start" }, C); s = G.apply(s, { by: "a", type: "product" }, C);
  s = G.apply(s, { by: "a", type: "sketch", now: 1 }, C); s = G.apply(s, { by: "a", type: "sketchDone" }, C);
  s = G.apply(s, { by: "a", type: "driverGo" }, C); s = G.apply(s, { by: "a", type: "go", now: 1000 }, C);
  s = G.apply(s, { by: "a", type: "close", now: 999999 }, C);
  ok(s.phase === "write" && s.ends > 999999, "empty round extends the timer");
  // seat claim
  const host = s.hostId;
  s = G.apply(s, { by: "new-device", type: "claim", target: host }, C);
  ok(s.hostId === "new-device" && !G.P(s, host), "claim moves the seat and the Host role");
}

const spread = [];
for (let g = 0; g < 200; g++) {
  const n = 3 + (g % 5);
  const { counts, size } = play(n, g % 2 ? "app" : "paper");
  spread.push(Math.max(...counts) - Math.min(...counts));
  if (size > 900000) { fails++; console.log("FAIL: state too big", size); }
}
const hist = {};
spread.forEach(x => { hist[x] = (hist[x] || 0) + 1; });
console.log("host spread (max-min hosts per player) over 200 games:", hist);
console.log(fails ? `${fails} checks failed` : "all checks passed");
process.exit(fails ? 1 : 0);
