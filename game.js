// FUTURE FRAMES — game content and rules. Everything the game does to the shared state is in apply().
// One device is the Table screen (s.table): it creates the room and has no seat. Phones are players.
(function () {
  const LETTERS = [
    { k: "P", name: "Political", color: "#2B44D9", ink: "#fff", mark: "", q: "In this future, what happens to power, government and rules?",
      set: "🏛️ 🗳️ ⚖️ 📜 🚫 🛂 🤝 🪖 🕊️ 👑 📢 🔒 🌍 🚨 🧾 🪧 🔨 🧱 💣 🏴 🎖️ 🗺️ 💼 🤐",
      n: [["🗳️","Elections"],["🛂","Borders"],["🧾","Taxes"],["🏛️","Government"],["🪧","Protests"],["🚫","Sanctions"],["🪖","Army"],["🤝","Trade deals"],["👑","Leaders"]],
      i: [["🚫","Get banned"],["📌","Become mandatory"],["🌓","Change overnight"],["🔨","Get overthrown"],["✂️","Split in two"],["💶","Get subsidised"],["🔒","Shut down"],["⚔️","Go to war"],["🕊️","Make peace"]] },
    { k: "E", name: "Economic", color: "#1FA34A", ink: "#1C0A0C", mark: "🪙", q: "What happens to money, jobs and prices?",
      set: "💰 📈 📉 🪙 💸 🏦 🛒 💳 🏭 💎 🧾 📦 🏷️ ⛽ 🏠 💼 🤑 😱 🔥 🧊 🚢 🥇 🎰 🪫",
      n: [["📈","Stocks"],["🥇","Gold"],["🪙","Bitcoin"],["💵","Salaries"],["🏠","Rent"],["🛢️","Oil"],["💼","Jobs"],["🏦","Banks"],["🏷️","Prices"]],
      i: [["🚀","Surge dramatically"],["💀","Collapse / Die"],["👻","Disappear from the market"],["✖️","Double"],["🧊","Freeze"],["💥","Crash"],["🎁","Become free"],["🧾","Get taxed"],["🎆","Boom"]] },
    { k: "S", name: "Social", color: "#FF4F9A", ink: "#1C0A0C", mark: "", q: "How do people live, meet and feel?",
      set: "👥 👶 🧓 ❤️ 🎓 🧘 🎉 📱 🤳 🏘️ 🍔 🥗 😷 🧠 🙏 👨‍👩‍👧 💬 🎮 🎵 ✈️ 🏃 😴 😡 🫂",
      n: [["👨‍👩‍👧","Families"],["🧑‍🎤","Teenagers"],["🧓","Seniors"],["🏙️","Cities"],["🫂","Friendships"],["🙏","Religion"],["👗","Fashion"],["🏫","Schools"],["📱","Social media"]],
      i: [["📣","Go viral"],["🧳","Move away"],["😔","Get lonely"],["🤝","Unite"],["✊","Rebel"],["📴","Go offline"],["⏳","Live longer"],["🔄","Change values"],["💔","Split apart"]] },
    { k: "T", name: "Technological", color: "#7A2FF2", ink: "#fff", mark: "", q: "What tech appears, breaks or matters most?",
      set: "🤖 💻 📱 🛰️ 🔋 ⚡ 🧬 🕶️ 🚗 🚁 🖨️ 🔗 📡 🔐 ☁️ 🦾 🔬 💾 🛸 🧪 ⌚ 🎧 📷 🧠",
      n: [["🤖","AI"],["🦾","Robots"],["📱","Smartphones"],["🌐","Internet"],["🔋","Batteries"],["🚁","Drones"],["🛰️","Satellites"],["💾","Data"],["🚗","Self-driving cars"]],
      i: [["👤","Replace humans"],["🕵️","Get hacked"],["🔬","Shrink to tiny"],["⚡","Get 100× faster"],["🆓","Become free"],["⚠️","Fail suddenly"],["🧠","Read minds"],["🌍","Be everywhere"],["📚","Learn by itself"]] },
    { k: "E", name: "Environmental", color: "#0E9E8E", ink: "#1C0A0C", mark: "🌿", q: "What happens to nature, climate and resources?",
      set: "🌍 🌡️ 🌊 🔥 🌪️ ☀️ 🌧️ ❄️ 🌱 🌳 ♻️ 🐝 🐟 🏭 🛢️ 🚲 💧 🌋 🍃 🦠 ⛈️ 🏝️ 🌾 🐻‍❄️",
      n: [["🌊","Oceans"],["🌳","Forests"],["⛅","Weather"],["💧","Water"],["💨","Air"],["🐾","Animals"],["🧊","Ice caps"],["⚡","Energy"],["🌾","Food"]],
      i: [["📈","Rise"],["⛽","Run out"],["🌡️","Heat up"],["🌊","Flood"],["🔥","Burn"],["🌱","Recover"],["🦤","Go extinct"],["❄️","Freeze"],["🏭","Get polluted"]] },
    { k: "L", name: "Legal", color: "#E6332A", ink: "#1C0A0C", mark: "", q: "What new laws, rights or bans appear?",
      set: "⚖️ 📜 🧑‍⚖️ 🚫 ✅ 🔒 🪪 📝 🔞 ©️ 🏛️ 🚔 ⛓️ 🧾 📑 🛑 🕵️ 🔍 📋 ✍️ 💼 🏷️ 🔐 ⏳",
      n: [["🔐","Privacy"],["📝","Contracts"],["©️","Copyright"],["🪪","Licences"],["🔞","Age limits"],["⏰","Working hours"],["⚖️","Lawsuits"],["💡","Patents"],["🗂️","Personal data"]],
      i: [["🚫","Become illegal"],["✅","Get legalised"],["🔒","Get stricter"],["🧑‍⚖️","Get sued"],["⌛","Expire"],["🕳️","Find a loophole"],["📋","Need a permit"],["💸","Get fined"],["🗽","Become a right"]] }
  ].map(x => Object.assign(x, { set: x.set.split(" ") }));

  const FEATURES = "📱 🔔 🗺️ 🛒 🔒 🤖 💬 🎁 🏷️ ⭐ 🧩 🔋 ☀️ ♻️ 🌐 🧭 📦 🚚 🎮 🏆 👥 💳 🪙 🎧 📷 🧠 ⏱️ 🔁 🛡️ 🌙 💡 🧊 🔥 💧 🌱 🎓 🩺 🍽️ 🚲 🏠".split(" ");

  const AVATARS = [
    ["🦊", "Fox"], ["🐼", "Panda"], ["🐸", "Frog"], ["🦁", "Lion"], ["🐙", "Octopus"], ["🦉", "Owl"],
    ["🐧", "Penguin"], ["🐯", "Tiger"], ["🐨", "Koala"], ["🦄", "Unicorn"], ["🐝", "Bee"], ["🐳", "Whale"],
    ["🐵", "Monkey"], ["🐰", "Bunny"], ["🐢", "Turtle"], ["🦖", "Dino"]
  ];

  // Dealt when the team has no product of their own.
  const PRODUCTS = [
    ["🚲", "Bike-sharing app"], ["🍶", "Reusable water bottle"], ["🍕", "Food delivery app"], ["🎒", "Smart backpack"],
    ["🗣️", "Language-learning app"], ["☕", "Neighbourhood coffee shop"], ["💘", "Dating app"], ["⌚", "Fitness tracker"],
    ["🏢", "Coworking space"], ["👕", "Second-hand clothes market"], ["🎵", "Music streaming app"], ["🛴", "Electric scooter"],
    ["🪴", "Plant-care kit"], ["🧳", "Travel planner app"], ["🐶", "Pet-sitting service"], ["🎓", "Online course platform"]
  ];

  // The Future Driver. The facilitator picks one per room in the admin page; otherwise one is drawn at random.
  const DRIVERS = [
    ["☢️", "What if humanity never developed nuclear weapons?"],
    ["🏭", "What if industrialization never transformed human civilization?"],
    ["🚩", "What if the Soviet Union became the dominant global power after 1991?"],
    ["💵", "What if the US Dollar lost its global reserve currency status?"],
    ["🌡️", "Permanent extreme heat: daytime outdoor life becomes impossible in many cities"],
    ["🎭", "Deepfake world: any voice, face, or video can be faked, and trust becomes the scarcest resource"],
    ["🌊", "Sea level rise: major coastal cities, including Bangkok, begin to flood permanently"],
    ["🧬", "Longevity for the rich: life extension is real, but only the wealthy can afford it"],
    ["👽", "Alien first contact: humanity receives proof of life elsewhere and a trade offer"],
    ["🫧", "AI bubble bursts: investment collapse and the tech economy crashes"]
  ];
  const driverParts = t => { const i = t.indexOf(":"); return i > 0 ? [t.slice(0, i), t.slice(i + 1).trim()] : [t, ""]; };

  // Possibility (the futures cone) and potential, both 1–4.
  const CONE = ["Probable", "Plausible", "Possible", "Preposterous"];
  const POTENTIAL = ["Low", "Some", "Big", "Huge"];

  const TALK = [
    "Which feature would you build first, and why?",
    "Which future worries you most?",
    "What would you change about the product today?",
    "Which idea felt preposterous but might happen anyway?",
    "Who would lose out in this future, and how could the product help them?",
    "What is the smallest test you could run next month?"
  ];

  const MIN_PLAYERS = 3;

  const clean = (t, n) => String(t == null ? "" : t).replace(/\s+/g, " ").trim().slice(0, n);
  const P = (s, id) => s.players.find(p => p.id === id);
  const fail = msg => { throw new Error(msg); };
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const av = p => AVATARS[p.av] || ["🙂", "Player"];
  const label = p => p ? (p.name || av(p)[1]) : "Someone";
  const active = s => s.players;
  const pitchers = s => s.players.filter(p => p.id !== s.hostId);
  const round = s => s.rounds[s.li];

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

  // Balanced but random: people who have hosted less are much more likely to be picked,
  // and the last Host sits out unless they are the only one.
  function chooseHost(s, exclude) {
    const pool = s.players.filter(p => !exclude.includes(p.id));
    const list = pool.length ? pool : s.players;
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
  }

  function alert(s, k, now, extra) { s.alert = Object.assign({ k, ts: now }, extra || {}); }

  function newRoom(tableId, now) {
    return {
      game: "pestel", v: 2, phase: "lobby", table: tableId, players: [],
      product: null, drawer: null, drv: null, driver: null, coneAfter: "idea",
      played: [], li: null, stage: null, hostId: null, prevHost: null, deal: null,
      subs: {}, order: [], pi: 0, votes: {}, rounds: {}, talk: null, alert: null,
      createdAt: now || Date.now()
    };
  }

  function resetSubs(s) { s.subs = {}; s.order = []; s.pi = 0; s.votes = {}; }
  const doneIds = s => Object.keys(s.subs).filter(id => s.subs[id].done && P(s, id));

  function toPitch(s, now) {
    s.order = shuffle(doneIds(s));
    s.pi = 0; s.phase = "pitch";
    alert(s, "pitch", now);
  }

  function startHalf(s, stage, now) {
    s.stage = stage; s.phase = "write"; resetSubs(s);
    if (stage === "idea") {
      const L = LETTERS[s.li];
      s.deal = { n: Math.floor(Math.random() * L.n.length), i: Math.floor(Math.random() * L.i.length) };
      round(s).deal = { n: s.deal.n, i: s.deal.i };
      alert(s, "frame", now, { li: s.li });
    } else {
      newHost(s);
      alert(s, "fix", now, { li: s.li });
    }
  }

  function toPick(s, now) {
    s.phase = "pick"; s.stage = null; s.li = null; resetSubs(s);
    newHost(s);
    if (s.played.length === 3) alert(s, "three", now);
  }

  function afterIdea(s, now) { if (s.coneAfter === "idea") { s.phase = "vote"; s.votes = {}; } else startHalf(s, "sol", now); }
  function afterFeature(s, now) { if (s.coneAfter === "feature") { s.phase = "vote"; s.votes = {}; } else toPick(s, now); }

  function closeVote(s, now) {
    const vs = Object.values(s.votes).filter(v => v.done && v.x && v.y);
    const r = round(s);
    if (vs.length) {
      r.x = vs.reduce((a, v) => a + v.x, 0) / vs.length;
      r.y = vs.reduce((a, v) => a + v.y, 0) / vs.length;
      r.voters = vs.length;
    }
    r.votedAt = now;
    s.votes = {};
    if (r.feature) toPick(s, now); else startHalf(s, "sol", now);
  }

  function apply(s0, a, cfg) {
    const s = JSON.parse(JSON.stringify(s0));
    const me = P(s, a.by);
    const isTable = a.by === s.table;
    const isHost = !!s.hostId && a.by === s.hostId;
    const now = +a.now || Date.now();
    const needTableOrHost = () => { if (!isTable && !isHost) fail("Only the Table screen or the Host can do this."); };
    const needTable = () => { if (!isTable) fail("Do this on the Table screen."); };
    const needSeat = () => { if (!me) fail("Join the room first."); };

    switch (a.type) {
      // ---------- joining
      case "join": {
        if (isTable) fail("The Table screen doesn't play.");
        const avi = Math.max(0, Math.min(AVATARS.length - 1, +a.av || 0));
        const name = clean(a.name, 16);
        if (me) {
          if (s.players.some(p => p !== me && p.av === avi)) fail("Someone already has that animal.");
          me.av = avi; me.name = name; return s;
        }
        if (s.players.length >= cfg.MAX_PLAYERS) fail("The room is full.");
        if (s.players.some(p => p.av === avi)) fail("Someone already has that animal.");
        const min = s.players.length ? Math.min(...s.players.map(p => p.hosted || 0)) : 0;
        s.players.push({ id: a.by, av: avi, name, hosted: min });
        return s;
      }
      case "claim": {
        // Someone who switched phone or browser takes their animal back.
        if (me || isTable) fail("You're already in.");
        const t = P(s, a.target); if (!t) fail("That seat isn't available.");
        const old = t.id, nu = a.by;
        t.id = nu;
        if (s.hostId === old) s.hostId = nu;
        if (s.prevHost === old) s.prevHost = nu;
        if (s.drawer === old) s.drawer = nu;
        if (s.subs[old]) { s.subs[nu] = s.subs[old]; delete s.subs[old]; }
        if (s.votes[old]) { s.votes[nu] = s.votes[old]; delete s.votes[old]; }
        s.order = s.order.map(id => id === old ? nu : id);
        const fix = o => { if (o && o.who === old) o.who = nu; };
        for (const r of Object.values(s.rounds)) {
          if (r.ideaHost === old) r.ideaHost = nu;
          if (r.solHost === old) r.solHost = nu;
          fix(r.idea); fix(r.feature); (r.ideas || []).forEach(fix); (r.feats || []).forEach(fix);
        }
        if (s.alert) fix(s.alert);
        return s;
      }
      case "table": {
        // A new device takes over as the Table screen (the old one was closed or refreshed in another browser).
        if (me) fail("Players can't be the Table screen.");
        s.table = a.by;
        return s;
      }
      case "remove": {
        needTable();
        if (s.phase !== "lobby") fail("Players can only be removed in the lobby.");
        s.players = s.players.filter(p => p.id !== a.target);
        return s;
      }

      // ---------- setup (Table screen)
      case "start": {
        needTable();
        if (s.phase !== "lobby") fail("Already started.");
        if (s.players.length < MIN_PLAYERS) fail(`You need at least ${MIN_PLAYERS} players.`);
        s.phase = "product"; s.startAt = now;
        alert(s, "start", now);
        return s;
      }
      case "product": {
        if (!isTable && !me) fail("Join the room first.");
        if (!["product", "sketch", "driver", "pick", "write", "pitch", "choose", "vote", "draw"].includes(s.phase) && s.phase !== "end") fail("Not now.");
        if (a.own) {
          const name = clean(a.name, 40); if (!name) fail("Name your product.");
          s.product = { own: true, name, e: emojis([a.e], 1)[0] || (s.product && s.product.e) || "📦" };
        } else {
          if (s.phase !== "product") fail("The product is already set.");
          const left = PRODUCTS.filter(x => !s.product || x[1] !== s.product.name);
          const x = pick(left);
          s.product = { own: false, name: x[1], e: x[0] };
        }
        return s;
      }
      case "sketch": {
        needTable();
        if (s.phase !== "product") fail("Not now.");
        if (!s.product) fail("Choose a product first.");
        const d = pick(s.players);
        s.drawer = d ? d.id : null;
        s.phase = "sketch";
        return s;
      }
      case "sketchDone": {
        if (s.phase !== "sketch") fail("Not now.");
        if (!isTable && a.by !== s.drawer) fail("The Table screen or the drawer finishes this.");
        const n = s.drv != null && DRIVERS[s.drv] ? s.drv : Math.floor(Math.random() * DRIVERS.length);
        s.driver = { n, e: DRIVERS[n][0], t: DRIVERS[n][1], picked: s.drv != null };
        s.phase = "driver"; s.drawer = null;
        alert(s, "driver", now);
        return s;
      }
      case "driverGo": {
        needTable();
        if (s.phase !== "driver") fail("Not now.");
        s.t0 = now;
        toPick(s, now);
        return s;
      }

      // ---------- choosing letters
      case "pickLetter": {
        needTableOrHost();
        if (s.phase !== "pick") fail("Not now.");
        const li = +a.li;
        if (!LETTERS[li]) fail("No such letter.");
        if (s.played.includes(li)) fail("You've already played that one.");
        s.li = li; s.played.push(li);
        s.rounds[li] = { li, ideaHost: s.hostId, startAt: now, note: "" };
        startHalf(s, "idea", now);
        return s;
      }
      case "finish": {
        needTableOrHost();
        if (s.phase !== "pick") fail("Finish between letters.");
        if (!s.played.length) fail("Play at least one letter first.");
        s.phase = "end"; s.hostId = null; s.endAt = now;
        s.talk = Math.floor(Math.random() * TALK.length);
        alert(s, "end", now);
        return s;
      }
      case "rehost": {
        // The Host stepped away: pick someone else and don't count the turn.
        if (!isTable && !me) fail("Join the room first.");
        if (!["pick", "write"].includes(s.phase)) fail("You can only swap the Host before the pitches.");
        const old = P(s, s.hostId);
        if (old) old.hosted = Math.max(0, (old.hosted || 0) - 1);
        newHost(s, [s.hostId, s.prevHost]);
        if (s.subs[s.hostId]) delete s.subs[s.hostId];
        if (s.phase === "write" && s.stage === "idea") round(s).ideaHost = s.hostId;
        return s;
      }

      // ---------- emoji answers
      case "sel": {
        // Saved on every tap, so an unfinished answer can still be sent.
        needSeat();
        if (s.phase !== "write") fail("Too late.");
        if (isHost) fail("The Host doesn't play this half.");
        const sub = s.subs[a.by];
        if (sub && sub.done) fail("You already tapped Done. Tap Change first.");
        s.subs[a.by] = { e: emojis(a.e, s.stage === "idea" ? 1 : cfg.MAX_FEATURE_EMOJIS), done: false };
        return s;
      }
      case "done": {
        needSeat();
        if (s.phase !== "write") fail("Too late.");
        if (isHost) fail("The Host doesn't play this half.");
        const e = emojis(a.e != null ? a.e : (s.subs[a.by] || {}).e, s.stage === "idea" ? 1 : cfg.MAX_FEATURE_EMOJIS);
        if (!e.length) fail(s.stage === "idea" ? "Pick an emoji first." : "Pick 1 to 3 emojis first.");
        s.subs[a.by] = { e, done: true };
        if (pitchers(s).every(p => s.subs[p.id] && s.subs[p.id].done)) toPitch(s, now);
        return s;
      }
      case "undone": {
        needSeat();
        if (s.phase !== "write") fail("Too late.");
        if (s.subs[a.by]) s.subs[a.by].done = false;
        return s;
      }
      case "force": {
        // Continue without the slow ones: whatever they selected is sent, empty answers are skipped.
        needTableOrHost();
        if (s.phase !== "write") fail("Not now.");
        for (const p of pitchers(s)) { const x = s.subs[p.id]; if (x && x.e && x.e.length) x.done = true; }
        if (!doneIds(s).length) fail("Nobody has picked anything yet.");
        toPitch(s, now);
        return s;
      }

      // ---------- pitching and choosing
      case "next": {
        if (s.phase !== "pitch") fail("Not now.");
        // the person pitching says when they're done; the Table screen or the Host can also move on
        if (!isTable && !isHost && a.by !== s.order[s.pi]) fail("Only the person pitching, the Host or the Table screen can move on.");
        // two taps at once must not skip a pitch
        if (a.at != null && +a.at !== s.pi) fail("Already moved on.");
        s.pi += 1;
        if (s.pi >= s.order.length) { s.phase = "choose"; alert(s, "deciding", now); }
        return s;
      }
      case "back": {
        if (!isTable && !isHost) fail("Only the Table screen or the Host can go back.");
        if (s.phase === "choose") { s.phase = "pitch"; s.pi = Math.max(0, s.order.length - 1); return s; }
        if (s.phase !== "pitch" || s.pi === 0) fail("Not now.");
        s.pi -= 1;
        return s;
      }
      case "pick": {
        if (!isHost) fail("Only the Host picks.");
        if (s.phase !== "choose" && s.phase !== "pitch") fail("Not now.");
        const sub = s.subs[a.target]; if (!sub || !sub.done) fail("That one is gone.");
        const all = s.order.filter(id => s.subs[id]).map(id => ({ who: id, e: s.subs[id].e }));
        const r = round(s);
        if (s.stage === "idea") {
          r.ideaHost = s.hostId; r.idea = { who: a.target, e: sub.e[0] }; r.ideas = all; r.ideaAt = now;
          alert(s, "picked", now, { who: a.target, e: sub.e.join(""), li: s.li });
          resetSubs(s);
          afterIdea(s, now);
        } else {
          r.solHost = s.hostId; r.feature = { who: a.target, e: sub.e }; r.feats = all; r.solAt = now;
          alert(s, "picked", now, { who: a.target, e: sub.e.join(""), li: s.li });
          resetSubs(s);
          s.phase = "draw"; s.drawer = s.hostId;
        }
        return s;
      }
      case "drawDone": {
        if (s.phase !== "draw") fail("Not now.");
        needTableOrHost();
        round(s).doneAt = now; s.drawer = null;
        afterFeature(s, now);
        return s;
      }

      // ---------- cone vote
      case "vote": {
        needSeat();
        if (s.phase !== "vote") fail("Voting is closed.");
        const v = s.votes[a.by] || {};
        if (a.x != null) v.x = Math.max(1, Math.min(4, Math.round(+a.x)));
        if (a.y != null) v.y = Math.max(1, Math.min(4, Math.round(+a.y)));
        v.done = !!a.done && !!v.x && !!v.y;
        if (a.done && !v.done) fail("Tap both: how possible, and how much potential.");
        s.votes[a.by] = v;
        if (s.players.every(p => s.votes[p.id] && s.votes[p.id].done)) closeVote(s, now);
        return s;
      }
      case "voteClose": {
        needTableOrHost();
        if (s.phase !== "vote") fail("Not now.");
        for (const v of Object.values(s.votes)) if (v.x && v.y) v.done = true;
        closeVote(s, now);
        return s;
      }

      // ---------- Table screen edits
      case "note": {
        needTable();
        const r = s.rounds[+a.li]; if (!r) fail("Play that letter first.");
        r.note = clean(a.text, 80);
        return s;
      }

      // ---------- admin page (facilitator)
      case "admin": {
        if (a.by !== "admin") fail("Admin only.");
        if (a.drv !== undefined) {
          if (s.driver) fail("The driver is already revealed in this room.");
          s.drv = a.drv === null || a.drv === "" ? null : Math.max(0, Math.min(DRIVERS.length - 1, +a.drv));
        }
        if (a.coneAfter !== undefined) {
          if (s.phase === "vote") fail("Wait until this vote is finished.");
          s.coneAfter = a.coneAfter === "feature" ? "feature" : "idea";
        }
        return s;
      }

      case "again": {
        needTable();
        if (s.phase !== "end") fail("Not now.");
        const fresh = newRoom(s.table, now);
        fresh.players = s.players.map(p => ({ id: p.id, av: p.av, name: p.name, hosted: 0 }));
        fresh.coneAfter = s.coneAfter;
        return fresh;
      }
      default: fail("Unknown action.");
    }
  }

  window.GAME = { LETTERS, FEATURES, AVATARS, PRODUCTS, DRIVERS, CONE, POTENTIAL, TALK, MIN_PLAYERS,
    P, av, label, active, pitchers, emojis, chooseHost, newRoom, apply, driverParts };
})();
