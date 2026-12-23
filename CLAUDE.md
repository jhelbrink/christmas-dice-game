# Christmas Dice Game

Browser party game: players roll a die to claim gifts (Round 1), then steal them from each other until a hidden timer rings (Round 2).

## Language
All player-facing text (UI, messages, CSV/sheet column headers, sample data) is **Swedish**. Code, comments, identifiers, sheet tab names (`Players`, `Gifts`, ...), `Code.gs` and this file stay **English**. Swedish possessives use `genitive()` ("Annas tur", "Klaus tur").

## Files
- `index.html`: the whole game (HTML + CSS + JS, no build, no dependencies). Open it directly in a browser.
- `google-sheets/Code.gs`: optional Apps Script that loads players/gifts from a Google Sheet and saves results back. Pasted into the sheet's Apps Script editor by the user; changes need **Deploy → Manage deployments → New version** before they take effect.

## Rules as implemented
- Winning numbers are configurable at setup (default 1 and 6). A "lucky" roll (lyckoslag) = any roll on a winning number.
- Round 1: winning roll → player picks a gift from the center pile. Ends when the pile is empty; then the intermission dialog (`showIntermission()`) shows standings after Round 1 and the Round 2 rules, and Round 2 starts only when someone clicks "Starta runda 2" there. The dialog also lets players change the winning numbers for Round 2 (`#winNums2`, prefilled with Round 1's); `startRound2()` writes them to `s.wins`, and `s.winsR1` keeps Round 1's for the sheet `Dice` tab. The expected-hit % in stats uses `s.expHits`, summed per roll, so it stays right when the sets differ.
- Round 2: random hidden timer between min/max minutes. Winning roll → player clicks a gift on another player's card to steal it. If nobody else has gifts, nothing happens.
- When the timer rings (`s.timeUp`) nobody can roll again, but the last throw still counts: if the die is in the air it lands, and if that roll (or one already landed) means a steal, the player finishes it. `endGame()` runs right after; with nothing pending it runs immediately.
- Gifts have a **nickname** (only thing shown during play), a **real name** and a **from** (giver). Real names/givers are revealed only via the "Avslöja julklapparna" button after game over. Never render `real`/`from` before `s.revealed`.

## Code structure (index.html script)
- One global game state `s` (null in setup). Players: `{name, gifts[], rolls, hits, steals, robbed, peak}`. Gifts: `{name, real, from, stolen, green}`; `name` is the nickname.
- `render()` rebuilds the board from `s` after every state change, then calls `renderStats()`, schedules auto-roll and `queueSync()`. Mutate state, then call `render()`; don't patch DOM elsewhere.
- Flow: `roll()` → (1 s animation) → `land(n)` sets `s.grabbing` / `s.stealing` → click handlers on `#center` / `#playerList` move the gift with `take()` / `release()` and advance with `next()`.
- `say(text)` sets the message line and appends to `s.log` (last 6, shown as recent events) and `s.events` (full list, synced to the sheet Log tab).
- Duplicate player names are auto-numbered at start ("Puzzle", "Puzzle 2").
- `standingsRows()` and `giftRows()` are the single source for the CSV export, the reveal table and the sheet sync.
- Tabs: Spel (`#game`) and Statistik (`#statsSection`); `showTab()` switches, and a pending pick forces the Game tab.

## Sound
- All sound is generated with Web Audio (no files). `audio` (AudioContext) is created on the "Starta spelet" click so browsers allow it.
- Music: Jingle Bells chorus (public domain) as `MELODY` + `BASS_ROOTS` → `SONG` (64-beat loop). `scheduleMusic()` is a look-ahead scheduler on the audio clock; tempo is read per note (150 bpm, 200 in Round 2). Toggle "🎵 Musik" is saved in `localStorage` (`christmasDiceMusic`, default off). Music stops when the timer rings so `ring()` (the end bell) is heard.
- Headless tests: under `--virtual-time-budget` the real audio clock doesn't advance with page time, so stub `audio` with an object whose `currentTime` follows `performance.now()` to check scheduling.

## Google Sheet integration
- Sheet tabs: `Players` (A = name), `Gifts` (A = nickname, B = real gift, C = from); row 1 is a header. Game writes `Standings`, `Results`, `Dice` (overwritten) and `Log` (appended).
- Game calls the web app `/exec` URL: GET → `{players, gifts:[{nickname, real, from}]}`; POST (plain-text JSON body to avoid a CORS preflight, which Apps Script can't answer) → `{standings, results, dice, events}`.
- Saves are throttled to every 2 s, flushed on game over and on "Tillbaka till start", retried every 5 s on failure while that game is active. `s.sent` tracks which events were already sent.
- Sheet-loaded gift details live in `sheetGifts`; the setup textarea only shows nicknames and is read-only until the URL changes.
- Deployment is "Anyone" access (needed for a local file to call it). `@OnlyCurrentDoc` limits the script to that one sheet. A secret-token check was discussed but not built yet.

## Design decisions (user feedback, keep these)
- Two themes, picked under Inställningar → Utseende and saved in `localStorage` (`christmasDiceTheme`, default `retro`). Each is a complete `<style>` block (`#classicTheme`, `#retroTheme`); `setTheme()` in `<head>` enables one via its `media` attribute before first paint. Markup and JS are shared, so **any new class needs rules in both blocks**.
  - Classic: soft glassy panels on green, rounded shapes, glows, smooth motion, emoji in the title.
  - Both: `#sleigh` (Santa + three reindeer, Rudolph leads) flies across the top every 40 s. It holds an SVG drawing (classic, flies behind the title) and a pixel sprite built from the `SLEIGH`/`DEER` maps (retro, flies above it); each theme hides the other. Hidden with reduced motion.
  - Retro 8-bit: same greens, NES-like palette in its `:root`, no border-radius, hard offset shadows, stepped animations (`steps()`), square pixel snow, pixel-art tree/present in the title (drawn from the `ART` maps). Fonts `Press Start 2P` (headings/buttons) and `VT323` (body) load from Google Fonts and fall back to monospace offline.
- Layout must not shift during play: gifts keep one size (picking only adds a blinking border), message/log/turn areas reserve space, the Round 1 pile height is locked. Check this when adding UI.
- Big screens: `fitToScreen()` (in `<head>`) sets CSS `zoom` on `<html>` to fill the screen without scrolling, from a reference size of 1260×1010 px (the Round 1 board height at zoom 1), capped 1–2.5×, and sets `--main-w` so the layout uses the extra width. It only runs on load/resize, never during play. If you make the board taller, re-measure and raise the 1010. Don't add `min-height: 100vh`-style rules: zoom multiplies them and the page starts scrolling.
- Fire effect only on a **sole** Round 2 leader (no fire on a shared lead). Flames use `--t` (set to `-performance.now()` on each render) so animations don't restart when the board is redrawn; reuse that trick for any looping animation inside re-rendered markup.
- Removed on request, don't re-add: time-based insights (longest hold, gift time), and player cards growing with gift count.
- Long names: player names ellipsize; gift names wrap to 2 lines then ellipsize, with full name in `title`.
- Text values from users/sheet always go through `esc()`. CSV and sheet cells starting with `= + - @` get a `'` prefix.
- Respect `prefers-reduced-motion` (global rule disables animations).

## Testing
No test framework. Verify changes by driving the real page in headless Chrome:
1. Copy `index.html` to `/tmp`, injecting a `<script>` before `</body>` that calls `start()`, turns on auto-roll (`$('auto').click()`), clicks `#center [data-c]` / `.stealable .gift` when `s.grabbing` / `s.stealing`, and calls `startRound2()`. Set `$('tMin')`/`$('tMax')` low (e.g. 0.3–1 min).
2. Run `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --virtual-time-budget=90000 --dump-dom file:///tmp/x.html` and report results via `document.title`, or use `--screenshot=<path inside this folder>` to look at the layout (delete screenshots afterwards).
3. For sheet sync, run a small local Python HTTP server that mimics the GET/POST contract with `Access-Control-Allow-Origin: *`, and point `#sheetUrl` at it.
Syntax check only: extract the `<script>` block and run `node --check`.
