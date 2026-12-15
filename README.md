# FUTURE FRAMES (PESTEL speculative design game)

A party game for a **Table screen**, phones and paper. A group puts one product into possible futures, one PESTEL frame at a time, one emoji at a time. Nobody wins.

Live: https://sunny-a05.github.io/pestel-game/ · Admin: https://sunny-a05.github.io/pestel-game/admin.html

## How a game runs
1. **Table screen**: open the site on the laptop or phone in the middle and tap *Start a Table screen*. It shows the QR, the group, every step, and who is done (✓ done, ✎ picking, ⏳ thinking).
2. **Phones** scan the QR, pick an animal and (optionally) type a name. 3 players or more.
3. **Product**: typed on the Table screen (or any phone), or 🎲 dealt. One random player draws it on paper.
4. **Future driver**: picked per room in the admin page; if none is picked, one of the 10 is drawn at random.
5. **Frames**: P E S T E L in any order, picked on the Table screen or by the Host's phone. After 3 a nudge suggests wrapping up; *We're done* is allowed after 1.
6. Each frame:
   - **Idea half**: random balanced Host. The Table screen deals a Noun + Impact card and shows all that frame's words. Everyone else picks 1 emoji and taps DONE (picks are saved live, so the Table screen's *Continue without* sends unfinished picks). 📵 Phones down while each player pitches; the Table screen spotlights them; the pitcher taps I'm done (or Next on the Table screen). The Host picks.
   - **Cone vote**: everyone rates the idea: how possible (Probable · Plausible · Possible · Preposterous) and how much potential for the product. The average lands on the X/Y chart. (Admin can switch a room to vote after the feature instead.)
   - **Feature half**: new Host. "Because of [idea]…, [product]…" with 1–3 emojis, pitch, the Host picks and draws it on the paper product.
7. **End** on the Table screen: every frame's idea → feature, notes, the possibility × potential chart, and one talk-it-over question.

No timers anywhere. Full-screen "big moment" alerts pop on every phone (start, driver, frame, pitching, deciding, picked, 3 frames, end).

## Files
- `index.html`, `style.css`, `app.js`: the Table screen and phone screens, polling Supabase every 1.5 s.
- `game.js`: content (frames, words, drivers, products, questions) and all rules in one pure `apply(state, action)`.
- `config.js`: Supabase project + table (`pestel_rooms`).
- `admin.html`: facilitator dashboard. Per room: driver picker, cone timing switch, live status, detail view, CSV export.
- `print/FUTURE-FRAMES-how-to-play-A4.pdf` (1 page, QR) and `print/FUTURE-FRAMES-inspiration-cards-A4-double-sided.pdf` (108 Noun/Impact cards). The old PESTEL PDFs are kept for reference.
- `test/sim.mjs`: 300 random games + 17 edge tests of the rules (`node test/sim.mjs`).
- `test/ui.mjs`: real-click Chrome test, a Table screen + 2 phones + 1 bot play a whole game (`node test/ui.mjs <absolute out dir> [letters, e.g. 203]`). It creates a real room.

Testing on one laptop: add `?p=2`, `?p=3`… to the URL to get separate players in separate tabs.
