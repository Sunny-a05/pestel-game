// PESTEL — game content and rules. Everything the game does to the shared state is in apply().
(function () {
  const LETTERS = [
    { k: "P", name: "Political", color: "#e63946", q: "What could governments do?",
      set: "🏛️ 🗳️ ⚖️ 📜 🚫 🛂 🤝 🪖 🕊️ 👑 📢 🔒 🌍 🚨 🧾 🪧 🔨 🧱 💣 🏴 🎖️ 🗺️ 💼 🤐" },
    { k: "E", name: "Economic", color: "#f08c00", q: "What could happen to money and markets?",
      set: "💰 📈 📉 🪙 💸 🏦 🛒 💳 🏭 💎 🧾 📦 🏷️ ⛽ 🏠 💼 🤑 😱 🔥 🧊 🚢 🥇 🎰 🪫" },
    { k: "S", name: "Social", color: "#d6336c", q: "How could people and culture change?",
      set: "👥 👶 🧓 ❤️ 🎓 🧘 🎉 📱 🤳 🏘️ 🍔 🥗 😷 🧠 🙏 👨‍👩‍👧 💬 🎮 🎵 ✈️ 🏃 😴 😡 🫂" },
    { k: "T", name: "Technological", color: "#1c7ed6", q: "What could technology make possible?",
      set: "🤖 💻 📱 🛰️ 🔋 ⚡ 🧬 🕶️ 🚗 🚁 🖨️ 🔗 📡 🔐 ☁️ 🦾 🔬 💾 🛸 🧪 ⌚ 🎧 📷 🧠" },
    { k: "E", name: "Environmental", color: "#2b8a3e", q: "What could happen to nature and climate?",
      set: "🌍 🌡️ 🌊 🔥 🌪️ ☀️ 🌧️ ❄️ 🌱 🌳 ♻️ 🐝 🐟 🏭 🛢️ 🚲 💧 🌋 🍃 🦠 ⛈️ 🏝️ 🌾 🐻‍❄️" },
    { k: "L", name: "Legal", color: "#7048e8", q: "What new law or rule could appear?",
      set: "⚖️ 📜 🧑‍⚖️ 🚫 ✅ 🔒 🪪 📝 🔞 ©️ 🏛️ 🚔 ⛓️ 🧾 📑 🛑 🕵️ 🔍 📋 ✍️ 💼 🏷️ 🔐 ⏳" }
  ].map(x => Object.assign(x, { set: x.set.split(" ") }));

  const FEATURES = "📱 🔔 🗺️ 🛒 🔒 🤖 💬 🎁 🏷️ ⭐ 🧩 🔋 ☀️ ♻️ 🌐 🧭 📦 🚚 🎮 🏆 👥 💳 🪙 🎧 📷 🧠 ⏱️ 🔁 🛡️ 🌙 💡 🧊 🔥 💧 🌱 🎓 🩺 🍽️ 🚲 🏠".split(" ");

  const AVATARS = [
    ["🦊", "Fox"], ["🐼", "Panda"], ["🐸", "Frog"], ["🦁", "Lion"], ["🐙", "Octopus"], ["🦉", "Owl"],
    ["🐧", "Penguin"], ["🐯", "Tiger"], ["🐨", "Koala"], ["🦄", "Unicorn"], ["🐝", "Bee"], ["🐳", "Whale"]
  ];

  // Dealt when the team has no product of their own.
  const PRODUCTS = [
    ["🚲", "Bike-sharing app"], ["🍶", "Reusable water bottle"], ["🍕", "Food delivery app"], ["🎒", "Smart backpack"],
    ["🗣️", "Language-learning app"], ["☕", "Neighbourhood coffee shop"], ["💘", "Dating app"], ["⌚", "Fitness tracker"],
    ["🏢", "Coworking space"], ["👕", "Second-hand clothes market"], ["🎵", "Music streaming app"], ["🛴", "Electric scooter"],
    ["🪴", "Plant-care kit"], ["🧳", "Travel planner app"], ["🐶", "Pet-sitting service"], ["🎓", "Online course platform"]
  ];

  // The Random Driver: one outside event that hits the product before the rounds start.
  const DRIVERS = [
    ["🤖", "AI can now do any junior job."],
    ["🌡️", "Summers reach 50°C in your main market."],
    ["📉", "Recession: people cut spending by a third."],
    ["🔧", "New law: every product must be repairable."],
    ["🧓", "Half of your customers are now over 60."],
    ["⚡", "Electricity is free at night."],
    ["📵", "The internet goes down one week a year."],
    ["🦠", "A new pandemic: everyone stays home for 6 months."],
    ["🦈", "A giant copies you and gives it away free."],
    ["🛂", "Borders close to goods from abroad."],
    ["🌊", "Your city floods every rainy season."],
    ["🎓", "University becomes free and online."],
    ["🔐", "Privacy law: you can't store any user data."],
    ["🚀", "You go viral overnight: 100× more users."],
    ["⛽", "Fuel prices triple."],
    ["👶", "A baby boom: twice as many kids in five years."]
  ];

  const clean = (t, n) => String(t == null ? "" : t).replace(/\s+/g, " ").trim().slice(0, n);
  const P = (s, id) => s.players.find(p => p.id === id);
  const fail = msg => { throw new Error(msg); };
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const av = p => AVATARS[p.av] || ["🙂", "Player"];
  const tag = p => p ? av(p).join(" ") : "Someone";
  const active = s => s.players.filter(p => !p.gone);
  const pitchers = s => active(s).filter(p => p.id !== s.hostId);

  function segs(t) {
    if (typeof Intl !== "undefined" && Intl.Segmenter) return Array.from(new Intl.Segmenter().segment(t), x => x.segment);
    return Array.from(t);
  }
  const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}]/u;
  function emojis(list, max) {
    const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      for (const g of segs(String(raw).trim())) if (g.length <= 24 && EMOJI.test(g)) out.push(g);
    }
    return out.slice(0, max);
  }

  // Strokes are stored as integers 0–1000 so a drawing stays small in the room state.
  const PENS = ["#111111"].concat(LETTERS.map(l => l.color));
  function cleanStrokes(list) {
    const out = [];
    let pts = 0;
    for (const st of Array.isArray(list) ? list.slice(0, 300) : []) {
      if (!st || !Array.isArray(st.p)) continue;
      const p = st.p.slice(0, 1200).map(n => Math.max(0, Math.min(1000, Math.round(+n) || 0)));
      if (p.length < 2) continue;
      if (p.length % 2) p.pop();
      pts += p.length; if (pts > 40000) break;
      out.push({ c: PENS.includes(st.c) ? st.c : PENS[0], w: [1, 2, 3].includes(st.w) ? st.w : 2, p });
    }
    return out;
  }

  // Balanced but still random: people who have hosted less are much more likely to be picked,
  // and the last Host sits out unless they are the only one.
  function chooseHost(s, exclude) {
    const pool = active(s).filter(p => !exclude.includes(p.id));
    const list = pool.length ? pool : active(s);
    if (!list.length) return null;
    const min = Math.min(...list.map(p => p.hosted || 0));
    const w = list.map(p => Math.pow(0.03, (p.hosted || 0) - min));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }

  function newHost(s, avoid) {
    const h = chooseHost(s, (avoid || [s.hostId]).filter(Boolean));
    if (!avoid) s.prevHost = s.hostId;
    s.hostId = h ? h.id : null;
    if (h) h.hosted = (h.hosted || 0) + 1;
    s.phase = "host"; s.subs = {}; s.order = []; s.pi = 0; s.ends = 0;
  }

  function freeAvatar(s) {
    const used = s.players.map(p => p.av);
    for (let i = 0; i < AVATARS.length; i++) if (!used.includes(i)) return i;
    return -1;
  }

  function newRoom(id) {
    const s = {
      game: "pestel", phase: "lobby", creator: id, mode: "paper", players: [],
      product: null, driver: null, li: 0, stage: "idea", hostId: null, drawer: null,
      subs: {}, order: [], pi: 0, ends: 0, rounds: [], layers: []
    };
    s.players.push({ id, av: 0, hosted: 0 });
    return s;
  }

  function toPitch(s, now, cfg) {
    s.order = shuffle(Object.keys(s.subs).filter(id => P(s, id)));
    s.pi = 0; s.phase = "pitch"; s.ends = now + cfg.PITCH_SECONDS * 1000;
  }

  function startLetter(s) { s.stage = "idea"; newHost(s); }

  function apply(s0, a, cfg) {
    const s = JSON.parse(JSON.stringify(s0));
    const me = P(s, a.by);
    const isHost = a.by === s.hostId;
    const isRunner = isHost || a.by === s.creator;
    const now = +a.now || Date.now();

    switch (a.type) {
      case "join": {
        if (me) { if (me.gone) delete me.gone; return s; }
        if (active(s).length >= cfg.MAX_PLAYERS) fail("The room is full.");
        const i = freeAvatar(s);
        if (i < 0) fail("The room is full.");
        s.players.push({ id: a.by, av: i, hosted: Math.min(...active(s).map(p => p.hosted || 0).concat([0])) });
        return s;
      }
      case "claim": {
        // Someone who switched phone or browser takes their animal back.
        if (me) fail("You're already in.");
        const t = P(s, a.target); if (!t) fail("That seat isn't available.");
        const old = t.id, nu = a.by;
        t.id = nu; delete t.gone;
        if (s.hostId === old) s.hostId = nu;
        if (s.creator === old) s.creator = nu;
        if (s.drawer === old) s.drawer = nu;
        if (s.subs[old]) { s.subs[nu] = s.subs[old]; delete s.subs[old]; }
        s.order = s.order.map(id => id === old ? nu : id);
        return s;
      }
      case "avatar": {
        if (s.phase !== "lobby" || !me) fail("Animals are picked in the lobby.");
        const used = s.players.filter(p => p !== me).map(p => p.av);
        for (let k = 1; k <= AVATARS.length; k++) {
          const i = (me.av + k) % AVATARS.length;
          if (!used.includes(i)) { me.av = i; return s; }
        }
        return s;
      }
      case "remove": {
        if (s.phase !== "lobby" || !me) fail("Players can only be removed in the lobby.");
        s.players = s.players.filter(p => p.id !== a.target);
        if (s.creator === a.target) s.creator = a.by;
        return s;
      }
      case "mode": {
        if (s.phase !== "lobby" || !me) fail("Choose this in the lobby.");
        s.mode = a.mode === "app" ? "app" : "paper";
        return s;
      }
      case "start": {
        if (s.phase !== "lobby" || !me) fail("Already started.");
        if (active(s).length < 2) fail("You need at least 2 players.");
        s.phase = "product"; s.startAt = now;
        return s;
      }
      case "product": {
        if (s.phase !== "product" || !me) fail("The product is already set.");
        if (a.own) {
          const name = clean(a.name, 40); if (!name) fail("Name your product.");
          s.product = { own: true, name, e: emojis([a.e], 1)[0] || "📦" };
        } else {
          const left = PRODUCTS.filter(x => !s.product || x[1] !== s.product.name);
          const x = pick(left);
          s.product = { own: false, name: x[1], e: x[0] };
        }
        return s;
      }
      case "sketch": {
        if (s.phase !== "product" || !me) fail("Not now.");
        if (!s.product) fail("Choose a product first.");
        const d = chooseHost(s, []);
        s.drawer = d ? d.id : a.by;
        s.phase = "sketch"; s.ends = now + cfg.SKETCH_SECONDS * 1000;
        return s;
      }
      case "sketchDone": {
        if (s.phase !== "sketch" || !me) fail("Not now.");
        if (s.mode === "app") {
          if (a.by !== s.drawer && a.by !== s.creator) fail("Only the drawer can finish.");
          const strokes = a.by === s.drawer ? cleanStrokes(a.strokes) : [];
          if (strokes.length) s.layers.push({ by: a.by, li: -1, strokes });
        }
        const i = Math.floor(Math.random() * DRIVERS.length);
        s.driver = { n: i, e: DRIVERS[i][0], t: DRIVERS[i][1] };
        s.phase = "driver"; s.ends = 0; s.drawer = null;
        return s;
      }
      case "driverGo": {
        if (s.phase !== "driver" || !me) fail("Not now.");
        s.li = 0; s.rounds = []; s.t0 = now; startLetter(s);
        return s;
      }
      case "rehost": {
        // The Host stepped away: pick someone else and don't count the turn.
        if (s.phase !== "host" || !me) fail("You can only swap the Host before the round starts.");
        const old = P(s, s.hostId);
        if (old) old.hosted = Math.max(0, (old.hosted || 0) - 1);
        newHost(s, [s.hostId, s.prevHost]);
        return s;
      }
      case "go": {
        if (s.phase !== "host" || !me) fail("Not now.");
        s.phase = "write"; s.subs = {};
        s.ends = now + (s.stage === "idea" ? cfg.IDEA_SECONDS : cfg.FEATURE_SECONDS) * 1000;
        return s;
      }
      case "submit": {
        if (s.phase !== "write") fail("Time's up.");
        if (!me || isHost) fail("The Host doesn't play this round.");
        const e = emojis(a.e, s.stage === "idea" ? 1 : cfg.MAX_FEATURE_EMOJIS);
        if (!e.length) fail(s.stage === "idea" ? "Pick an emoji." : "Pick 1 to 3 emojis.");
        s.subs[a.by] = { e };
        if (pitchers(s).every(p => s.subs[p.id])) toPitch(s, now, cfg);
        return s;
      }
      case "unsubmit": {
        if (s.phase !== "write") fail("Too late.");
        delete s.subs[a.by];
        return s;
      }
      case "close": {
        // When the clock runs out (or the Host calls it), reveal what's in.
        if (s.phase !== "write" || !me) fail("Not now.");
        if (!isRunner && now < s.ends) fail("Wait for the timer.");
        if (!Object.keys(s.subs).length) { s.ends = now + 15000; return s; }
        toPitch(s, now, cfg);
        return s;
      }
      case "next": {
        if (s.phase !== "pitch" || !me) fail("Not now.");
        if (s.pi >= s.order.length) return s;
        // two people tapping Next at once must not skip a pitch
        if (a.at != null && +a.at !== s.pi) fail("Already moved on.");
        s.pi += 1;
        s.ends = s.pi < s.order.length ? now + cfg.PITCH_SECONDS * 1000 : 0;
        return s;
      }
      case "pick": {
        if (s.phase !== "pitch" || !isHost) fail("Only the Host picks.");
        const sub = s.subs[a.target]; if (!sub) fail("That one is gone.");
        const all = s.order.filter(id => s.subs[id]).map(id => ({ who: id, e: s.subs[id].e }));
        if (s.stage === "idea") {
          s.rounds[s.li] = { li: s.li, ideaHost: s.hostId, idea: { who: a.target, e: sub.e[0] }, ideas: all, ideaAt: now };
          s.stage = "sol"; newHost(s);
        } else {
          const r = s.rounds[s.li];
          r.solHost = s.hostId; r.feature = { who: a.target, e: sub.e }; r.feats = all; r.solAt = now;
          s.phase = "draw"; s.drawer = s.hostId; s.ends = now + cfg.DRAW_SECONDS * 1000;
          s.subs = {}; s.order = []; s.pi = 0;
        }
        return s;
      }
      case "drawDone": {
        if (s.phase !== "draw" || !me) fail("Not now.");
        if (s.mode === "app" && !isRunner) fail("Only the Host can finish.");
        if (s.mode === "app" && isHost) {
          const strokes = cleanStrokes(a.strokes);
          if (strokes.length) s.layers.push({ by: a.by, li: s.li, strokes });
        }
        s.drawer = null; s.ends = 0;
        if (s.rounds[s.li]) s.rounds[s.li].doneAt = now;
        if (s.li >= LETTERS.length - 1) { s.phase = "end"; s.hostId = null; s.endAt = now; return s; }
        s.li += 1; startLetter(s);
        return s;
      }
      case "again": {
        if (s.phase !== "end" || !me) fail("Not now.");
        const fresh = newRoom(s.creator);
        fresh.players = active(s).map(p => ({ id: p.id, av: p.av, hosted: 0 }));
        fresh.mode = s.mode;
        return fresh;
      }
      default: fail("Unknown action.");
    }
  }

  window.GAME = { LETTERS, FEATURES, AVATARS, PRODUCTS, DRIVERS, PENS, P, av, tag, active, pitchers, emojis, cleanStrokes, chooseHost, newRoom, apply };
})();
