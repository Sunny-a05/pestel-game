// FUTURE FRAMES rules test: loads game.js into a Node VM, plays many random full games with
// invariants checked after every action, then runs named edge-case tests.
// Run from the pestel-web folder:  node test/sim.mjs     (SEED=123 GAMES=300 to vary)
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ctx = { window: {}, Intl, Math, JSON, Date, Array, String, Object, Error, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, "game.js"), "utf8"), ctx, { filename: "game.js" });
const G = ctx.window.GAME;
const cfg = { MAX_PLAYERS: 12, MAX_FEATURE_EMOJIS: 3 };

// seeded Math.random (game.js shares this Math object) so failures reproduce
const SEED = +process.env.SEED || 20240607;
const GAMES = +process.env.GAMES || 300;
{
  let a = SEED >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const int = n => Math.floor(Math.random() * n);
const chance = p => Math.random() < p;
const pickOne = a => a[int(a.length)];
const shuf = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = int(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const EM = ["🔥", "🌊", "🚀", "💡", "🧊", "🌱", "⚡", "🏛️", "📈", "🤖", "🧬", "🚗"];
const NAMES = ["Ana", "Bo", "Cy", "Di", "Ed", "Flo", "Gus", "Hal"];
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

// ============================================================ random full games
const rfails = [];
const MAX_BYTES = 60 * 1024;

function inv(prev, s, a, bad) {
  const stage = s.stage === "idea" ? 1 : cfg.MAX_FEATURE_EMOJIS;
  if (["pick", "write", "pitch", "choose", "draw"].includes(s.phase) && (!s.hostId || !G.P(s, s.hostId))) bad(`no valid host in ${s.phase} after ${a.type}`);
  if (s.phase === "write") {
    if (s.hostId && s.subs[s.hostId]) bad("host has a sub in write");
    if (s.order.length) bad("order is non-empty during write");
    for (const [id, sub] of Object.entries(s.subs)) {
      if (!G.P(s, id)) bad("sub for unknown player " + id);
      if (sub.e.length > stage) bad("sub has too many emojis");
      if (sub.done && !sub.e.length) bad("done sub without emoji");
    }
  }
  const seen = new Set();
  for (const id of s.order) {
    if (seen.has(id)) bad("duplicate in order"); seen.add(id);
    const sub = s.subs[id];
    if (!sub || !sub.done) bad("order contains unfinished/missing sub " + id);
    if (!G.P(s, id)) bad("order contains non-player " + id);
    if (id === s.hostId) bad("host in order");
  }
  if (new Set(s.played).size !== s.played.length) bad("played has duplicates");
  if (s.li != null && !s.played.includes(s.li)) bad("li not in played");
  if (new Set(s.players.map(p => p.av)).size !== s.players.length) bad("duplicate avatars");
  if (new Set(s.players.map(p => p.id)).size !== s.players.length) bad("duplicate player ids");
  if (JSON.stringify(s).length >= MAX_BYTES) bad("state too big " + JSON.stringify(s).length);
  const n = s.players.length;
  // host rotation: every time a new host is chosen it is somebody else
  const entersPick = s.phase === "pick" && prev.phase !== "pick";
  const entersSol = s.phase === "write" && s.stage === "sol" && prev.phase !== "write";
  if ((entersPick || entersSol) && prev.hostId && n >= 2 && s.hostId === prev.hostId) bad(`same host twice in a row (${a.type} -> ${s.phase}/${s.stage})`);
  if (a.type === "rehost") {
    if (s.hostId === prev.hostId) bad("rehost kept the same host");
    if (prev.prevHost && s.hostId === prev.prevHost) bad("rehost picked the previous host");
  }
  if (s.phase === "write" && s.stage === "sol" && n >= 2) {
    const r = s.rounds[s.li];
    if (r && r.ideaHost === s.hostId) bad("feature half hosted by the idea-half host");
  }
  if (s.phase === "pick" || s.phase === "end") {
    for (const li of s.played) {
      const r = s.rounds[li];
      if (!r || !r.idea || !r.idea.e) { bad(`round ${li} lacks idea`); continue; }
      if (!r.feature || !r.feature.e || !r.feature.e.length || r.feature.e.length > cfg.MAX_FEATURE_EMOJIS) bad(`round ${li} lacks/overlong feature`);
      if (n >= 2 && r.solHost === r.ideaHost) bad(`round ${li}: same host for both halves`);
      if (!r.votedAt) bad(`round ${li} never voted/closed`);
      if (r.voters > 0 && !(r.x >= 1 && r.x <= 4 && r.y >= 1 && r.y <= 4)) bad(`round ${li}: x,y out of range ${r.x},${r.y}`);
    }
  }
}

function randomGame(g) {
  const n = 3 + int(6);
  const ids = Array.from({ length: n }, (_, i) => "p" + i);
  const T = "T";
  let s = G.newRoom(T, 1e12), t = 1e12, last = "(none)", rehosted = false;
  const tag = `game ${g} (n=${n})`;
  const bad = m => rfails.push(`${tag}: ${m} [last: ${last}]`);
  const A = (by, a) => { last = `${by}:${a.type}`; const prev = s; s = G.apply(prev, Object.assign({ by, now: (t += 1000) }, a), cfg); inv(prev, s, a, bad); return s; };
  const refuse = (by, a, why) => {
    try { G.apply(s, Object.assign({ by, now: t + 1 }, a), cfg); bad("should have been refused: " + why); }
    catch (e) { if (e.name !== "Error") bad(`engine crash (${e.name}: ${e.message}) on ${why}`); }
  };
  const emoArr = () => shuf(EM).slice(0, 1 + int(4));

  try {
    // lobby
    const avs = shuf([...Array(16).keys()]).slice(0, n);
    ids.forEach((id, i) => A(id, { type: "join", av: avs[i], name: chance(.5) ? pickOne(NAMES) : "" }));
    refuse("zz", { type: "join", av: avs[0] }, "duplicate avatar");
    refuse(T, { type: "join", av: 15 }, "table joins");
    let drv = null;
    if (chance(.5)) A("admin", { type: "admin", coneAfter: chance(.8) ? "feature" : "idea" });
    if (chance(.4)) { drv = int(10); A("admin", { type: "admin", drv }); }
    refuse(ids[0], { type: "start" }, "player starts");
    A(T, { type: "start" });
    if (chance(.5)) { A(pickOne([T, ...ids]), { type: "product", own: true, name: "Thing " + g, e: "🚀" }); if (!s.product.own) bad("own product"); }
    else { A(pickOne([T, ...ids]), { type: "product" }); if (chance(.4)) A(pickOne(ids), { type: "product" }); }
    A(T, { type: "sketch" });
    if (!ids.includes(s.drawer)) bad("drawer not a player");
    refuse(ids.find(i => i !== s.drawer), { type: "sketchDone" }, "non-drawer sketchDone");
    A(chance(.5) ? T : s.drawer, { type: "sketchDone" });
    if (drv != null && (s.driver.n !== drv || !s.driver.picked)) bad(`driver ${s.driver.n} != admin drv ${drv}`);
    if (drv == null && s.driver.picked) bad("driver marked picked without drv");
    refuse("admin", { type: "admin", drv: 1 }, "drv after reveal");
    A(T, { type: "driverGo" });

    const voting = () => {
      const li = s.li, r = s.rounds[li];
      refuse("admin", { type: "admin", coneAfter: "idea" }, "coneAfter during vote");
      refuse(T, { type: "vote", x: 1, y: 1, done: true }, "table votes");
      const exp = {};
      const all = chance(.5);
      const voters = all ? shuf(ids) : shuf(ids).slice(0, int(n));
      const rest = ids.filter(id => !voters.includes(id));
      voters.forEach((id, i) => {
        const x = 1 + int(4), y = 1 + int(4);
        if (chance(.3)) {
          A(id, { type: "vote", x });
          refuse(id, { type: "vote", done: true }, "done with only x");
          A(id, { type: "vote", y, done: true });
        } else A(id, { type: "vote", x, y, done: true });
        exp[id] = { x, y };
        if (i < voters.length - 1 && chance(.2)) { const x2 = 1 + int(4); A(id, { type: "vote", x: x2, y, done: true }); exp[id] = { x: x2, y }; }
      });
      if (all) { if (s.phase === "vote") bad("vote did not auto-close when everyone voted"); }
      else {
        if (s.phase !== "vote") bad("vote closed early");
        for (const id of rest) {
          const k = int(3);
          if (k === 1) A(id, { type: "vote", x: 1 + int(4) });
          if (k === 2) { const x = 1 + int(4), y = 1 + int(4); A(id, { type: "vote", x, y }); exp[id] = { x, y }; }
        }
        if (chance(.3)) refuse(s.hostId, { type: "voteClose" }, "host voteClose from phone"); A(T, { type: "voteClose" });
      }
      const ev = Object.values(exp);
      if (s.rounds[li].voters !== (ev.length || undefined)) bad(`voters ${s.rounds[li].voters} != ${ev.length}`);
      if (ev.length) {
        const mx = ev.reduce((a, v) => a + v.x, 0) / ev.length, my = ev.reduce((a, v) => a + v.y, 0) / ev.length;
        if (Math.abs(s.rounds[li].x - mx) > 1e-9 || Math.abs(s.rounds[li].y - my) > 1e-9) bad(`vote mean wrong ${s.rounds[li].x},${s.rounds[li].y} vs ${mx},${my}`);
      }
    };

    const writeHalf = stage => {
      const maxE = stage === "idea" ? 1 : cfg.MAX_FEATURE_EMOJIS;
      const sel = id => { const e = emoArr(); A(id, { type: "sel", e }); if (s.subs[id].e.length !== Math.min(e.length, maxE)) bad(`sel kept ${s.subs[id].e.length} of ${e.length} (max ${maxE})`); };
      let pre = null;
      if (chance(.04)) {
        const first = pickOne(ids.filter(id => id !== s.hostId)); sel(first);
        A(pickOne([T, ...ids]), { type: "rehost" }); rehosted = true;
        if (s.subs[first]) pre = first; // survives unless it became the host
      }
      const H = s.hostId;
      const pit = ids.filter(id => id !== H);
      refuse(H, { type: "sel", e: ["🔥"] }, "host sel");
      refuse(H, { type: "done", e: ["🔥"] }, "host done");
      if (chance(.5)) {
        const order = shuf(pit);
        order.forEach((id, i) => {
          if (chance(.6) || !s.subs[id]) sel(id);
          A(id, chance(.3) ? { type: "done", e: emoArr() } : { type: "done" });
          if (i < order.length - 1 && chance(.25)) {
            A(id, { type: "undone" }); if (s.subs[id].done) bad("undone left done");
            refuse(H, { type: "sel", e: ["🔥"] }, "host sel again");
            if (chance(.5)) sel(id);
            A(id, { type: "done" });
          }
        });
        if (s.phase !== "pitch") bad("did not auto-advance to pitch when all done");
        if (!sameSet(s.order, pit)) bad("order != all pitchers");
      } else {
        const ch = pit.map(id => ({ id, k: int(3) }));
        if (ch.every(c => c.k === 0)) ch[0].k = 1;
        if (ch.every(c => c.k === 2)) ch[0].k = 1;
        const exp = pre ? [pre] : [];
        for (const c of ch) {
          if (c.k === 0 || c.id === pre) continue;
          sel(c.id); exp.push(c.id);
          if (c.k === 2) { A(c.id, { type: "done" }); if (chance(.3)) A(c.id, { type: "undone" }); }
        }
        if (s.phase !== "write") bad("advanced to pitch though someone was unfinished");
        if (chance(.3)) refuse(H, { type: "force" }, "host force from phone"); A(T, { type: "force" });
        if (s.phase !== "pitch") bad("force did not advance");
        if (!sameSet(s.order, exp)) bad(`force order ${s.order} != selected ${exp}`);
      }
      // pitch
      let guard = 0;
      while (s.phase === "pitch") {
        if (guard++ > 60) { bad("pitch loop"); break; }
        if (s.pi > 0 && chance(.1)) { if (chance(.3)) refuse(s.hostId, { type: "back" }, "host back from phone"); A(T, { type: "back" }); continue; }
        const bystanders = ids.filter(id => id !== s.order[s.pi]);
        if (bystanders.length && chance(.2)) refuse(pickOne(bystanders), { type: "next", at: s.pi }, "bystander next");
        if (s.hostId !== s.order[s.pi] && chance(.2)) refuse(s.hostId, { type: "next", at: s.pi }, "host next from phone");
        const by = pickOne([T, s.order[s.pi]]), at = s.pi;
        A(by, { type: "next", at });
        if (chance(.2)) refuse(by, { type: "next", at }, "stale next");
      }
      if (s.phase !== "choose") bad("pitch did not end in choose");
      if (chance(.15)) { A(T, { type: "back" }); if (s.phase !== "pitch" || s.pi !== s.order.length - 1) bad("back from choose"); A(pickOne([T, s.order[s.pi]]), { type: "next", at: s.pi }); }
      refuse(pickOne(ids.filter(id => id !== s.hostId)), { type: "pick", target: s.order[0] }, "non-host pick");
      refuse(T, { type: "pick", target: s.order[0] }, "table pick");
      // pick
      const target = pickOne(s.order), want = s.subs[target].e.slice(), li = s.li, ordLen = s.order.length;
      A(s.hostId, { type: "pick", target });
      const r = s.rounds[li];
      if (stage === "idea") {
        if (r.idea.who !== target || r.idea.e !== want[0]) bad("idea record mismatch");
        if (r.ideas.length !== ordLen) bad("ideas list size");
      } else {
        if (r.feature.who !== target || r.feature.e.join("") !== want.join("")) bad("feature record mismatch");
        if (r.feats.length !== ordLen) bad("feats list size");
      }
    };

    const k = 1 + int(6), letters = shuf([0, 1, 2, 3, 4, 5]).slice(0, k);
    for (const li of letters) {
      if (s.phase !== "pick") { bad("expected pick phase, got " + s.phase); break; }
      if (chance(.1)) A("admin", { type: "admin", coneAfter: chance(.5) ? "feature" : "idea" });
      if (chance(.04)) { A(pickOne([T, ...ids]), { type: "rehost" }); rehosted = true; }
      refuse(pickOne(ids.filter(id => id !== s.hostId)), { type: "pickLetter", li }, "non-host pickLetter");
      A(chance(.5) ? T : s.hostId, { type: "pickLetter", li });
      if (s.phase !== "write" || s.stage !== "idea") bad("pickLetter did not start idea write");
      if (s.rounds[li].ideaHost !== s.hostId) bad("ideaHost");
      const cone = s.coneAfter;
      writeHalf("idea");
      if (cone === "idea") { if (s.phase !== "vote") bad("no vote after idea"); voting(); }
      else if (s.phase !== "write" || s.stage !== "sol") bad("no sol write after idea (cone feature)");
      if (s.phase !== "write") { bad("expected sol write, got " + s.phase); break; }
      writeHalf("sol");
      if (s.phase !== "draw" || s.drawer !== s.hostId) bad("draw phase/drawer");
      refuse(pickOne(ids.filter(id => id !== s.hostId)), { type: "drawDone" }, "non-host drawDone");
      A(chance(.5) ? T : s.hostId, { type: "drawDone" });
      if (cone === "feature") { if (s.phase !== "vote") bad("no vote after feature"); voting(); }
      if (s.phase !== "pick") bad("expected pick after letter, got " + s.phase);
      refuse(ids.find(id => id !== s.hostId), { type: "finish" }, "non-host finish");
    }
    A(chance(.5) ? T : s.hostId, { type: "finish" });
    if (s.phase !== "end" || s.hostId !== null) bad("finish");
    if (s.rounds && Object.keys(s.rounds).length !== k) bad("round count");
    // balance and rotation
    const seq = [], counts = Object.fromEntries(ids.map(i => [i, 0]));
    for (const li of letters) { const r = s.rounds[li]; seq.push(r.ideaHost, r.solHost); counts[r.ideaHost]++; counts[r.solHost]++; }
    for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) bad(`host sequence repeats at ${i}: ${seq.join(",")}`);
    const v = Object.values(counts), spread = Math.max(...v) - Math.min(...v);
    if (chance(.3)) {
      const coneKeep = s.coneAfter, ps = s.players.map(p => p.id + p.av + p.name);
      A(T, { type: "again" });
      if (s.phase !== "lobby" || s.table !== T || s.coneAfter !== coneKeep || !sameSet(s.players.map(p => p.id + p.av + p.name), ps) || s.players.some(p => p.hosted !== 0)) bad("again");
    }
    return { spread, rehosted, n, k };
  } catch (e) {
    rfails.push(`${tag}: UNEXPECTED ERROR after ${last}: ${e.message}`);
    return null;
  }
}

// ============================================================ edge-case tests
let nPass = 0, nFail = 0;
const observations = [];
const assert = (c, m) => { if (!c) throw new Error(m || "assertion failed"); };
const eq = (a, b, m) => assert(JSON.stringify(a) === JSON.stringify(b), `${m || "eq"}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
const test = (name, fn) => { try { fn(); nPass++; console.log("PASS", name); } catch (e) { nFail++; console.log("FAIL", name, "-", e.message); } };
const observe = (name, fn) => { try { fn(); console.log("OK  ", name); } catch (e) { observations.push(`${name}: ${e.message}`); console.log("OBS ", name, "-", e.message); } };

function room(n = 4, cone) {
  const R = { s: G.newRoom("T", 1e12), t: 1e12, ids: Array.from({ length: n }, (_, i) => "p" + i) };
  R.A = (by, a) => (R.s = G.apply(R.s, Object.assign({ by, now: (R.t += 1000) }, a), cfg));
  R.T = a => R.A("T", a);
  R.msg = (by, a) => { try { G.apply(R.s, Object.assign({ by, now: R.t + 1 }, a), cfg); return null; } catch (e) { return e.message; } };
  R.ids.forEach((id, i) => R.A(id, { type: "join", av: i, name: "N" + i }));
  if (cone) R.A("admin", { type: "admin", coneAfter: cone });
  return R;
}
const toPick = R => { R.T({ type: "start" }); R.T({ type: "product" }); R.T({ type: "sketch" }); R.T({ type: "sketchDone" }); R.T({ type: "driverGo" }); return R; };
const toWrite = (R, li = 0) => { toPick(R); R.T({ type: "pickLetter", li }); return R; };
const pit = R => R.ids.filter(id => id !== R.s.hostId);
const writeAll = (R, e = ["🔥"]) => { for (const id of pit(R)) { R.A(id, { type: "sel", e }); R.A(id, { type: "done" }); } };
const pitchThrough = R => { while (R.s.phase === "pitch") R.T({ type: "next", at: R.s.pi }); };
const halfDone = R => { writeAll(R); pitchThrough(R); R.A(R.s.hostId, { type: "pick", target: R.s.order[0] }); };
const voteAll = R => { for (const id of R.ids) R.A(id, { type: "vote", x: 2, y: 3, done: true }); };
const letter = (R, li) => { R.T({ type: "pickLetter", li }); halfDone(R); if (R.s.phase === "vote") voteAll(R); halfDone(R); R.T({ type: "drawDone" }); if (R.s.phase === "vote") voteAll(R); };

test("start refused with 2 players, allowed with 3", () => {
  const R = room(2); assert(/at least 3/.test(R.msg("T", { type: "start" })), "2 players: " + R.msg("T", { type: "start" }));
  const R3 = room(3); assert(R3.msg("p0", { type: "start" }), "player cannot start"); R3.T({ type: "start" }); eq(R3.s.phase, "product");
});
test("table cannot join; duplicate avatar refused", () => {
  const R = room(3);
  assert(/Table screen/.test(R.msg("T", { type: "join", av: 9 })), "table join");
  assert(/already has that animal/.test(R.msg("dev", { type: "join", av: 0 })), "dup avatar new device");
  assert(/already has that animal/.test(R.msg("p1", { type: "join", av: 0 })), "dup avatar existing player");
  assert(R.msg("dev", { type: "join", av: 9 }) === null, "free avatar ok");
});
test("finish refused before any letter, allowed after 1", () => {
  const R = toPick(room(3));
  assert(/at least one letter/i.test(R.msg("T", { type: "finish" })), "finish at 0 letters");
  letter(R, 0); eq(R.s.phase, "pick");
  R.T({ type: "finish" }); eq(R.s.phase, "end"); eq(R.s.hostId, null);
});
test("picking an already-played letter refused", () => {
  const R = toPick(room(4)); letter(R, 2);
  assert(/already played/.test(R.msg("T", { type: "pickLetter", li: 2 })), "replayed letter");
  assert(/No such letter/.test(R.msg("T", { type: "pickLetter", li: 9 })), "bad letter");
  assert(/Only the Table screen or the Host/.test(R.msg(R.ids.find(i => i !== R.s.hostId), { type: "pickLetter", li: 0 })), "non-host pickLetter");
});
test("stale next (same `at` twice) advances only once", () => {
  const R = toWrite(room(4)); writeAll(R); eq(R.s.phase, "pitch");
  R.T({ type: "next", at: 0 }); eq(R.s.pi, 1);
  assert(/Already moved on/.test(R.msg("T", { type: "next", at: 0 })), "stale next");
  assert(/Already moved on/.test(R.msg(R.s.order[1], { type: "next", at: 0 })), "stale next by the pitcher");
  const by = R.ids.find(i => i !== R.s.hostId && i !== R.s.order[R.s.pi]);
  assert(/Only the person pitching/.test(R.msg(by, { type: "next", at: R.s.pi })), "bystander can't skip a pitch");
  eq(R.s.pi, 1);
});
test("force with nobody selected throws; with one unfinished selection sends it", () => {
  const R = toWrite(room(4));
  eq(R.msg("T", { type: "force" }), "Nobody has picked anything yet.");
  R.A(pit(R)[1], { type: "sel", e: ["not an emoji"] });
  eq(R.msg("T", { type: "force" }), "Nobody has picked anything yet.", "invalid-only selection");
  const who = pit(R)[0];
  R.A(who, { type: "sel", e: ["🌊"] });
  assert(/Table screen/.test(R.msg(who, { type: "force" })), "player cannot force");
  assert(/Table screen/.test(R.msg(R.s.hostId, { type: "force" })), "host phone cannot force");
  R.T({ type: "force" });
  eq(R.s.phase, "pitch"); eq(R.s.order, [who]); eq(R.s.subs[who].e, ["🌊"]); eq(R.s.subs[who].done, true);
});
test("sel after done refused; undone then sel works", () => {
  const R = toWrite(room(4)); const p = pit(R)[0];
  R.A(p, { type: "sel", e: ["🔥"] }); R.A(p, { type: "done" });
  assert(/already tapped Done/.test(R.msg(p, { type: "sel", e: ["🌊"] })), "sel after done");
  R.A(p, { type: "undone" }); R.A(p, { type: "sel", e: ["🌊"] });
  eq(R.s.subs[p].e, ["🌊"]); eq(R.s.subs[p].done, false);
  R.A(p, { type: "done" }); eq(R.s.subs[p].done, true);
  assert(/Host doesn't play/.test(R.msg(R.s.hostId, { type: "sel", e: ["🔥"] })), "host sel");
  assert(/Pick an emoji/.test(R.msg(pit(R)[1], { type: "done" })), "done without emoji");
});
test("non-host and table can't pick; host can", () => {
  const R = toWrite(room(4)); halfDone; writeAll(R); pitchThrough(R); eq(R.s.phase, "choose");
  const tgt = R.s.order[0];
  eq(R.msg(pit(R)[0], { type: "pick", target: tgt }), "Only the Host picks.");
  eq(R.msg("T", { type: "pick", target: tgt }), "Only the Host picks.");
  eq(R.msg(R.s.hostId, { type: "pick", target: R.s.hostId }), "That one is gone.");
  R.A(R.s.hostId, { type: "pick", target: tgt }); assert(R.s.rounds[0].idea.who === tgt, "idea recorded");
});
test("feature half allows 3 emojis, idea half truncates to 1", () => {
  const R = room(4, "feature"); toWrite(R);
  const four = ["🔥", "🌊", "🚀", "💡"], p = pit(R)[0];
  R.A(p, { type: "sel", e: four }); eq(R.s.subs[p].e, ["🔥"], "idea sel");
  R.A(p, { type: "sel", e: ["🔥🌊🚀"] }); eq(R.s.subs[p].e, ["🔥"], "idea sel one string");
  R.A(p, { type: "done", e: four }); eq(R.s.subs[p].e, ["🔥"], "idea done");
  R.A(p, { type: "undone" });
  halfDone(R); eq(R.s.stage, "sol"); eq(R.s.phase, "write");
  const q = pit(R)[0];
  R.A(q, { type: "sel", e: four }); eq(R.s.subs[q].e, ["🔥", "🌊", "🚀"], "feature sel");
  R.A(q, { type: "sel", e: ["🔥🌊🚀🧊"] }); eq(R.s.subs[q].e.length, 3, "feature one string");
  R.A(q, { type: "done", e: ["🔥", "🌊"] }); eq(R.s.subs[q].e, ["🔥", "🌊"], "feature done 2");
});
test("claim moves a seat (host, sub, order, vote, drawer, prevHost)", () => {
  // host + sub in write
  let R = toWrite(room(4)); const H = R.s.hostId, p = pit(R)[0];
  R.A(p, { type: "sel", e: ["🔥"] });
  R.A("devA", { type: "claim", target: H });
  assert(R.s.hostId === "devA" && G.P(R.s, "devA") && !G.P(R.s, H), "host seat moved");
  R.A("devB", { type: "claim", target: p });
  assert(R.s.subs.devB && !R.s.subs[p] && R.s.subs.devB.e[0] === "🔥", "sub moved");
  assert(/already in/.test(R.msg(R.ids.find(i => i !== H && i !== p), { type: "claim", target: "p1" })), "seated player claims");
  assert(/already in/.test(R.msg("T", { type: "claim", target: "p2" })), "table claims");
  assert(/isn't available/.test(R.msg("devC", { type: "claim", target: "nobody" })), "unknown seat");
  // order in pitch
  R = toWrite(room(4)); writeAll(R); const o0 = R.s.order[0];
  R.A("devD", { type: "claim", target: o0 }); eq(R.s.order[0], "devD"); assert(R.s.subs.devD && !R.s.subs[o0], "order/sub remap");
  // votes in vote phase + prevHost after a letter
  R = room(4, "idea"); toWrite(R); halfDone(R); eq(R.s.phase, "vote");
  R.A("p1", { type: "vote", x: 2, y: 2, done: true });
  R.A("devE", { type: "claim", target: "p1" }); assert(R.s.votes.devE && !R.s.votes.p1, "vote moved");
  R = room(4, "idea"); toPick(R); letter(R, 0);
  const ph = R.s.prevHost; assert(ph, "prevHost set");
  R.A("devF", { type: "claim", target: ph }); eq(R.s.prevHost, "devF", "prevHost remapped");
  // drawer in sketch
  R = room(4); R.T({ type: "start" }); R.T({ type: "product" }); R.T({ type: "sketch" });
  const d = R.s.drawer; R.A("devG", { type: "claim", target: d }); eq(R.s.drawer, "devG", "drawer remapped");
});
observe("claim after a finished letter keeps round records pointing at a live seat", () => {
  const R = room(4, "idea"); toPick(R); letter(R, 0);
  const r0 = R.s.rounds[0], target = r0.ideaHost;
  R.A("devH", { type: "claim", target });
  const r = R.s.rounds[0];
  const ids = [r.ideaHost, r.solHost, r.idea.who, r.feature.who];
  const ghosts = ids.filter(id => !G.P(R.s, id));
  assert(!ghosts.length, `rounds[0] still references old id ${ghosts.join(",")} (not remapped by claim)`);
});
test("admin drv refused after driver revealed; coneAfter refused during vote", () => {
  const R = room(3); R.A("admin", { type: "admin", drv: 4 });
  R.T({ type: "start" }); R.T({ type: "product" }); R.T({ type: "sketch" }); R.T({ type: "sketchDone" });
  eq(R.s.driver.n, 4); assert(R.s.driver.picked, "picked flag");
  assert(/already revealed/.test(R.msg("admin", { type: "admin", drv: 2 })), "drv after reveal");
  assert(/Admin only/.test(R.msg("T", { type: "admin", drv: 2 })), "non-admin");
  R.T({ type: "driverGo" });
  const V = room(4, "idea"); toWrite(V); halfDone(V); eq(V.s.phase, "vote");
  assert(/vote is finished/.test(V.msg("admin", { type: "admin", coneAfter: "feature" })), "coneAfter in vote");
  voteAll(V); assert(V.msg("admin", { type: "admin", coneAfter: "feature" }) === null, "coneAfter after vote");
});
test("coneAfter feature: vote after drawDone, then pick", () => {
  const R = room(4, "feature"); toWrite(R);
  halfDone(R); eq([R.s.phase, R.s.stage], ["write", "sol"], "no vote after idea");
  halfDone(R); eq(R.s.phase, "draw");
  R.T({ type: "drawDone" }); eq(R.s.phase, "vote");
  assert(/Tap both/.test(R.msg("p0", { type: "vote", x: 1, done: true }) || ""), "done needs x and y");
  voteAll(R); eq(R.s.phase, "pick"); eq(R.s.played, [0]); eq(R.s.li, null);
  const r = R.s.rounds[0]; eq([r.x, r.y, r.voters], [2, 3, 4]);
});
test("coneAfter idea: vote after the idea pick, none after drawDone", () => {
  const R = room(4, "idea"); toWrite(R);
  halfDone(R); eq(R.s.phase, "vote"); voteAll(R); eq([R.s.phase, R.s.stage], ["write", "sol"]);
  halfDone(R); eq(R.s.phase, "draw"); R.T({ type: "drawDone" }); eq(R.s.phase, "pick");
  const r = R.s.rounds[0]; eq([r.x, r.y, r.voters], [2, 3, 4]);
  assert(R.s.rounds[0].solHost !== R.s.rounds[0].ideaHost, "different hosts");
});
test("voteClose with nobody voting moves on without a score", () => {
  const R = room(4, "idea"); toWrite(R); halfDone(R);
  assert(R.msg(R.ids.find(i => i !== R.s.hostId), { type: "voteClose" }), "player cannot voteClose");
  assert(R.msg(R.s.hostId, { type: "voteClose" }), "host phone cannot voteClose");
  R.T({ type: "voteClose" }); eq(R.s.phase, "write"); eq(R.s.rounds[0].voters, undefined); eq(R.s.rounds[0].x, undefined);
});
test("again resets to lobby keeping players and table", () => {
  const R = room(4); toPick(R); letter(R, 0);
  assert(/Not now/.test(R.msg("T", { type: "again" })), "again before end");
  R.T({ type: "finish" });
  assert(/Table screen/.test(R.msg("p1", { type: "again" })), "player again");
  assert(R.s.players.some(p => p.hosted > 0), "hosted was counted before reset");
  R.T({ type: "again" });
  eq(R.s.phase, "lobby"); eq(R.s.table, "T"); eq(R.s.players.map(p => [p.id, p.av, p.name]), [["p0", 0, "N0"], ["p1", 1, "N1"], ["p2", 2, "N2"], ["p3", 3, "N3"]]);
  assert(R.s.players.every(p => p.hosted === 0), "hosted reset"); eq(R.s.played, []); eq(R.s.product, null);
  toPick(R); eq(R.s.phase, "pick");
});
test("rehost in write (idea): moves host, removes new host's sub, keeps counts", () => {
  const seen = new Set();
  for (let trial = 0; trial < 40; trial++) {
    const R = toWrite(room(4)); const H = R.s.hostId, prev = R.s.prevHost;
    const others = pit(R); R.A(others[0], { type: "sel", e: ["🔥"] }); R.A(others[1], { type: "sel", e: ["🌊"] }); R.A(others[2], { type: "sel", e: ["🚀"] });
    const hosted = Object.fromEntries(R.s.players.map(p => [p.id, p.hosted]));
    R.A(pickOne(["T", ...R.ids]), { type: "rehost" });
    const N = R.s.hostId; seen.add(N);
    assert(N !== H && N !== prev, `new host ${N} old ${H} prev ${prev}`);
    assert(!R.s.subs[N], "new host's sub removed"); eq(R.s.phase, "write");
    eq(R.s.rounds[0].ideaHost, N, "ideaHost");
    eq(G.P(R.s, H).hosted, hosted[H] - 1, "old host count"); eq(G.P(R.s, N).hosted, hosted[N] + 1, "new host count");
    assert(!R.msg(H, { type: "sel", e: ["🔥"] }), "old host can now play");
  }
  assert(seen.size >= 2, "rehost picks vary");
});
test("rehost in feature half never picks the idea host; refused in pitch", () => {
  for (let trial = 0; trial < 15; trial++) {
    const R = room(3, "feature"); toWrite(R); halfDone(R); eq(R.s.stage, "sol");
    const ih = R.s.rounds[0].ideaHost, H = R.s.hostId;
    R.T({ type: "rehost" });
    assert(R.s.hostId !== ih && R.s.hostId !== H, `sol rehost ${R.s.hostId} idea ${ih} old ${H}`);
  }
  const R = toWrite(room(4)); writeAll(R); assert(/before the pitches/.test(R.msg("T", { type: "rehost" })), "rehost in pitch");
});

// ============================================================ run random games
const spreads = {}, perN = {};
let played = 0, rehostGames = 0, maxSpread = 0, letterTotal = 0;
for (let g = 0; g < GAMES; g++) {
  const r = randomGame(g);
  if (!r) continue;
  played++; letterTotal += r.k;
  if (r.rehosted) { rehostGames++; continue; }
  spreads[r.spread] = (spreads[r.spread] || 0) + 1;
  maxSpread = Math.max(maxSpread, r.spread);
  (perN[r.n] = perN[r.n] || []).push(r.spread);
}
const gamesOk = rfails.length === 0;
console.log(`\nRandom games: ${played}/${GAMES} completed, ${letterTotal} letters played, seed ${SEED}; ${gamesOk ? "no invariant failures" : rfails.length + " invariant failures"}`);
for (const m of rfails.slice(0, 25)) console.log("  FAIL:", m);
if (rfails.length > 25) console.log(`  ... ${rfails.length - 25} more`);
console.log(`Host spread (max-min half-rounds hosted per player; ${rehostGames} games with rehost excluded):`, JSON.stringify(spreads), "max", maxSpread);
const over2 = Object.entries(spreads).filter(([k]) => +k > 2).reduce((a, [, v]) => a + v, 0);
console.log(`  spread <= 2 in ${played - rehostGames - over2}/${played - rehostGames} games; > 2 in ${over2}`);
const spreadFail = maxSpread > 3;
if (spreadFail) console.log("FAIL: a game had host spread > 3");
console.log(`\nEdge tests: ${nPass} passed, ${nFail} failed. Observations (non-fatal): ${observations.length}`);
for (const o of observations) console.log("  OBS:", o);
const bad = nFail || !gamesOk || spreadFail;
console.log(bad ? "FAILED" : "all checks passed");
process.exit(bad ? 1 : 0);
