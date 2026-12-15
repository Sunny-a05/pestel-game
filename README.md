# PESTEL — web game

A future-product party game for 3–8 players around one table: phones for emoji, timers and votes, paper for drawing.
Successor to The Century. Nobody wins: the table builds one product together.

## Flow
1. Lobby: big QR + 4-letter code. No names: everyone gets an animal. Choose drawing on ✏️ paper or 📱 phone.
2. Product: "Draw a product you have (or a startup you've worked on)". Use your own, or let the game deal one.
3. Random Driver: one outside event card that frames the whole game.
4. For each letter P, E, S, T, E, L:
   - Idea half: balanced random Host → everyone else picks 1 emoji (30 s) → 30 s pitch each → Host locks one in.
   - When a pitch clock runs out, a big Next button appears in the middle of every phone (paper mode: Done when the drawing clock runs out). Two taps at once still move on only one pitch.
   - Solution half: new Host → "Because of [emoji], our product…" with 1–3 emojis (45 s) → pitches → Host picks → Host draws it on the product (30 s).
5. End: the six ideas → features, the drawing (phone mode, downloadable), three talk prompts.

## Files
- `config.js`: timers, Supabase keys and table
- `game.js`: content (letters, emoji sets, products, Random Drivers) and every rule (`apply()`)
- `app.js`: screens, polling sync, drawing canvas, emoji picker
- `admin.html`: read-only dashboard of every room (progress, Hosts, hidden emojis, rounds, timing, drawings) with CSV download of every emoji sent. Not linked from the game; open `/admin.html`.
- `print/instructions.html` → `PESTEL-how-to-play-A4.pdf` (one page, QR to the game)
- `print/cards.html` → `PESTEL-inspiration-cards-A4-double-sided.pdf` (54 Noun + 54 Impact cards, fronts and backs on alternating pages)
- `test/sim.mjs`: plays 200 games through the rules. `test/ui.mjs <outdir> [app|paper]`: real-click run in headless Chrome.

Test several players on one laptop with `?p=1`, `?p=2` … in the URL.

Rooms live in Supabase table `public.pestel_rooms` (code, state, version), separate from The Century's `rooms`.
Each change is saved only if nobody else saved first; otherwise the phone re-reads and retries.

Rebuild the PDFs (Chrome):
```
chrome --headless=new --no-pdf-header-footer --virtual-time-budget=6000 --print-to-pdf=PESTEL-how-to-play-A4.pdf print/instructions.html
chrome --headless=new --no-pdf-header-footer --virtual-time-budget=6000 --print-to-pdf=PESTEL-inspiration-cards-A4-double-sided.pdf print/cards.html
```
The QR on the instruction sheet points at `GAME_URL` in `print/instructions.html`.
