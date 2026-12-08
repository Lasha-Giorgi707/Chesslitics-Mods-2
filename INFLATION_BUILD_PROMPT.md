# BUILD: "Chess, but there's inflation" — playable web game vs Stockfish 19

You are building a playable browser game for the YouTube channel **Chesslitics** (modded "Chess, but…" videos). This is the FIRST of several modded games that will later live on one public website, so the architecture must make adding future mods easy — but build ONLY the inflation game now. No landing page, no marketing site, no AI-generated videos, no accounts, no backend.

Work style:
- Keep scope tight. Don't overbuild or gold-plate. Long, wandering builds waste credits.
- When something isn't covered here and the choice matters, **stop and ask me**. Don't invent rules.
- Build in the phases at the bottom. Only pause between phases if you're blocked. At the very end, give me a short report.

---

## 1. Tech stack

- **React + Vite + TypeScript** (strict mode). Plain CSS (CSS modules or one stylesheet). No UI libraries, no Tailwind, no animation libraries: use CSS transitions and the Web Animations API.
- **chess.js** (BSD-2) for standard chess move generation, check/mate/draw detection and FEN.
- **Stockfish 19 via the npm package `stockfish` (v19.x, by nmrugg)**. Use the **lite single-threaded** build (`stockfish-19-lite-single.js` + `.wasm`, ≈1.7MB). It needs no cross-origin isolation headers and runs well on phones.
  - Copy the two files into `public/engine/` with a small script that runs on install/build.
  - Run the engine in a Web Worker and talk UCI over `postMessage`.
  - At startup, send `uci` and verify the `id name` line says Stockfish 19. If the 19 lite-single build doesn't exist in the installed package, **STOP and tell me**. Don't silently use another version.
- **Vitest** for tests.
- Keep dependencies minimal and pin exact versions in package.json.

---

## 2. Game rules (LOCKED — implement exactly)

Standard chess with every normal rule (castling, en passant, promotion, check, checkmate, stalemate, threefold repetition, 50-move rule, insufficient material), PLUS an economy:

### 2.1 Prices
Base prices:

| Piece | Base price |
|---|---|
| Pawn | 1 |
| King | 2 |
| Knight | 3 |
| Bishop | 3 |
| Rook | 5 |
| Queen | 9 |

- Inflation is **+10% per full move**, so the multiplier is `1.1^n`. `n` = number of completed full moves (0 at the start). `n` increases by 1 after Black's move completes.
  - White's 1st move and Black's 1st move are both at ×1.00. Move 2 is at ×1.10, and so on.
- **All money is stored as integer tenths of a coin.** No floats in game state.
- Current price of a piece type = `Math.round(base * 10 * Math.pow(1.1, n))` tenths. Always compute it fresh from `n` (never compound rounded values), so prices are deterministic.
- Coins are always **displayed with exactly one decimal** (e.g. `12.4`). What's displayed must always equal what the game checks. Never let a hidden value differ from the shown value.

### 2.2 Paying for moves
- Cost of a move = current price of the **moving piece**.
  - **Castling** costs the **king's** price (the rook moves for free).
  - **Promotion** costs a **pawn's** price. After promoting, the new piece is priced as its new type from then on.
  - **En passant** costs a pawn's price.
- A move is allowed only if it is chess-legal **AND** `wallet >= cost` **before** the move. **A capture payout can NOT be used to afford the move.**
- Order: deduct the cost first, then, if the move captured something, add the captured piece's **current** price (same `n` as the cost). An en passant capture pays a pawn's price. A captured promoted piece pays its current type's price.

### 2.3 Ending the game
At the start of each side's turn, check in this order:
1. No chess-legal moves + in check → **Checkmate** (side to move loses).
2. No chess-legal moves + not in check → **Stalemate** (draw).
3. Has chess-legal moves but can afford **none** of them → **Bankrupt** (side to move loses). This applies even when in check. If they're in check, the end stamp says **"DEBT MATE"**; otherwise **"BANKRUPT"**.
4. Standard draws (threefold, 50-move, insufficient material) → draw. Wallets don't matter for draws.

### 2.4 Setup
- Player always starts with **50.0** coins.
- **Player colour is random every game** (50/50). Show the result with a short coin-flip animation before the game starts. The board is oriented so the player's pieces are always at the bottom. If the player is Black, the bot moves first.
- Untimed. No undo. Resign button available.

### 2.5 Bots (all three selectable from the start, no unlocking)

| Bot | Rating shown | Starting coins | Lore line (placeholder, I'll edit) |
|---|---|---|---|
| Debtin | 250 | 50.0 | "Spends like there's no tomorrow." |
| Earntin | 999 | 150.0 | "Saved up. Plays it safe." |
| King Inflatin | 2300 | ∞ (infinite treasury) | "The reason this whole chess economy exists." |

- Infinite treasury: King Inflatin never pays, never goes bankrupt, and his wallet shows `∞` with a full gold bar. The player still earns payouts when capturing his pieces.

---

## 3. Architecture: two boards (important for future mods)

Future mods will have special pieces with powers. Stockfish only knows normal chess, so the design is:

- **Real state** (owned by our code, the "referee"): board, wallets, `n`, and in future mods special pieces, powers, flying pieces, etc.
- **Engine board**: a normal-chess FEN built from the real state and sent to Stockfish. In future mods, special pieces appear to Stockfish as normal pieces, and some (e.g. flying pieces) don't appear at all. Stockfish's move is mapped back and applied by the referee.

Define a `ModModule` interface now, and implement inflation as the first module. Roughly:

```ts
interface ModModule<S> {
  id: string;
  initialState(opts): S;
  legalMoves(state: S): Move[];            // chess-legal AND mod-legal (e.g. affordable)
  applyMove(state: S, move: Move): { state: S; events: GameEvent[] }; // events drive UI/sound
  outcome(state: S): Outcome | null;
  toEngineFen(state: S): string;           // inflation: identical to real board
  chooseBotMove(state: S, engine: EngineService, bot: BotConfig): Promise<Move>;
}
```

For inflation, `toEngineFen` is just the real position. Keep the interface small. Don't build future-mod features now.

Suggested layout:
```
src/engine/   EngineService (worker wrapper, queue, timeouts, watchdog), uci parsing, fen validation
src/core/     types, chess adapter around chess.js, game controller / state machine
src/mods/inflation/  rules.ts, bots.ts (configs), botBrain.ts, InflationPanel.tsx
src/ui/       Board, Piece, PlayerCard, Menu, CoinFlip, EndStamp, Toast, Arrows, PromotionPicker
src/audio/    sound manager
scripts/      copy-engine, sim (headless bot-vs-bot simulation)
public/engine/  stockfish files      public/assets/  pieces, sounds, avatars, fonts
```

### 3.1 EngineService (robustness)
- One worker. Send `uci`, `isready`, then `ucinewgame` per game.
- Queue requests so only one search runs at a time.
- **Validate every FEN before sending.** Check: exactly one king per side, no pawns on ranks 1/8, the side NOT to move is not in check, consistent castling rights and en passant square. If it's invalid, log it and use the fallback move (below). Never send a bad FEN, because invalid positions can crash Stockfish.
- **Watchdog:** if no `bestmove` arrives within a timeout (e.g. 8 s), terminate the worker, start a fresh one, and use a **fallback move**: the cheapest affordable legal move that doesn't hang material if possible, otherwise any affordable legal move. The game must never freeze.
- Parse `info ... multipv k ... score cp X | score mate Y ... pv ...`. Convert mate scores to ±(100000 − plies). Scores are from the side to move.

### 3.2 Bot brain (coin-aware Stockfish)
Stockfish doesn't know about coins, so:
1. If the bot can't afford any legal move, that's a bankruptcy loss (handled by rules, so the engine isn't called).
2. Ask Stockfish to search **only affordable moves** using UCI `go ... searchmoves <affordable moves in UCI notation>` with `MultiPV` = min(N, number of affordable moves).
3. Re-score each candidate:
   `adjusted = engineScoreCp + moneyWeight * netCoinChange` (net change in coins = payout − cost).
   Apply a **survival penalty of −2000** if the wallet after the move would be below the cheapest price the bot could need next turn: the cheapest remaining piece type's price at the next multiplier step. This doesn't apply to an infinite wallet.
4. Pick a move using the bot's weakening profile (below).
5. Add a human-feel delay so the bot "thinks" at least 600 ms (max ~2 s) before moving, including engine time.

Stockfish's own strength limit (`UCI_Elo`) can't go below ~1320, so the two weak bots use our own weakening. Starting values (put them in `bots.ts` as tunable config):

| Bot | Search | MultiPV | Money weight | Pick rule |
|---|---|---|---|---|
| Debtin 250 | depth 6 | 8 | 2 cp/coin (careless spender) | 50% best adjusted; 40% random among candidates within 350 cp of best; 10% "blunder" pick within 700 cp of best. **Never** pick a move more than 900 cp worse than best (no hanging the queen for nothing) unless it's the only affordable move. Misses its own mate-in-1 sometimes (allowed). |
| Earntin 999 | depth 10 | 6 | 6 cp/coin (careful) | 75% best adjusted; 21% within 150 cp; 4% within 350 cp. Always plays its own mate-in-1 if available. |
| King Inflatin 2300 | `UCI_LimitStrength true`, `UCI_Elo 2300`, movetime 1000 ms | 1 | ignores money (infinite) | Just Stockfish's move. |

The bots must play **realistically for their rating**. No absurd sacrifices like giving the queen away for nothing. Lower ratings show up as inaccuracies and missed tactics, not nonsense.

---

## 4. Visual design (desktop matches my recording site; phones stack)

Fonts: **Nunito**, self-hosted in `public/assets/fonts` (no Google Fonts CDN). 800 weight for names and big numbers.
Colours: page bg `#242623`, text `#ecece6`, muted `#a0a698`, panels `#313430`, cards `#3a3c37`, gold `#f0c040`.

### 4.1 Desktop layout (≥ 1100 px wide)
- A 1920×1080 design stage, scaled to fit the window (letterboxed, keeping aspect ratio).
- **Board:** left side at x118 y38, size 1016×1016 (square = 127 px). Softened chess.com green: light `#e5e6ce`, dark `#729256`. Coordinates (files/ranks) shown small in the square corners, like chess.com.
- **Opponent card:** x1165 y42, 675×113, radius 18, flat `#3a3c37`, no shine or gradient. 80 px avatar (radius 5) at left 22 / top 17 on `#484642`. Name in ExtraBold 30 `#f6f6f2`, with rating `(250)` in weight 600 `#deded8` on the same line. No taglines, no BOT badge.
- **Player card:** x1165 y935, same style. Name: **"You"** (no rating), avatar: the Chesslitics fedora-knight logo.
- **Inflation panel:** middle-right, approximately x1165–1840, y330–702. Contents:
  - Header: small upward-trend icon + "INFLATION", and a "MOVE n" chip (full-move number).
  - Big multiplier, e.g. `1.00x` (ExtraBold ~60). When it rises, briefly show a red `+10%` pill and animate the number ticking up.
  - A row of 6 mini piece icons (P K N B R Q) with their **current prices** (one decimal). Prices tick up when inflation hits.
  - Two wallets (bot and player), each with its avatar, a gold coin-counter pill (`37.5` or `∞`) and a horizontal bar. The bar's colour goes gold → orange below 50% of starting coins → red below 25%. No shine lines.
- All other empty space stays empty. No move list or chat on the stage.

### 4.2 Phone / narrow layout (< 1100 px)
Stack vertically and fill the width: opponent card → board (full width, square) → player card → inflation panel (compact). Everything must be easy to tap: pieces fill their squares, and buttons are at least 44 px. No hover on phones. Price tags show when a piece is tapped/selected.

### 4.3 Board interaction
- Both **click-to-move** and **drag-and-drop** (pointer events, so it works for mouse and touch). The dragged piece follows the pointer smoothly, with no jitter.
- Selected square and last-move squares: `#eeee8c` (light) / `#b2c45c` (dark).
- Legal-move dots: 42 px (scale with the board), `rgba(0,0,0,.14)`. Capture targets: a ring filling the square with an 11 px border (scaled) of the same colour.
- Only **affordable** legal moves get dots. If a piece can't afford to move at all, picking it up triggers a red flash + small shake on its square and the toast "Can't afford it".
- **Price tags:** on hover (desktop) or select (phone), show a small tag on the piece with its current move price. Gold if affordable, red if not. Hidden otherwise.
- Check: the king's square turns red (`#E1493D`) while in check.
- Right-click draws arrows / square marks like chess.com (desktop only): amber `rgb(240,150,30)` at 0.85 opacity, thin, L-shaped for knight jumps, with no extra square in the middle. Right-click a square marks it amber. Left-click anywhere clears them.
- Promotion picker (Q/R/B/N), styled like chess.com, showing the move cost (the pawn's price).

### 4.4 Inflation feedback (make the mod feel alive)
- **Capture payout:** gold flash on the capture square, plus a floating `+X.X` coin popup that flies toward the capturer's wallet. The wallet number counts up.
- **Paying for a move:** the mover's wallet ticks down by the cost, with a small `−X.X` near the wallet.
- **Inflation tick** (after each full move): multiplier and mini prices animate up, with the red `+10%` pill.
- **Bankrupt / Debt mate:** the board tints red, the loser's wallet drains to 0 with its bar flashing red, then the end stamp appears.
- **Toast:** bottom-left of the board, yellow `#fff36a` text on `rgba(0,0,0,.62)`. Used for "Can't afford it", "Inflation +10%" (optional), etc.
- **End stamp:** appears 400 ms after the final move. Shows the result (YOU WIN / YOU LOSE / DRAW) and the reason (Checkmate / Bankrupt / Debt mate / Stalemate / Repetition / 50-move rule / Insufficient material / Resigned), with **Rematch** and **Menu** buttons.

### 4.5 Screens
- **Menu:** title "Chess, but there's inflation", three bot cards (avatar, name, rating, starting coins, lore line). Click a card to start. Small sound on/off toggle.
- **Coin flip** (~1.2 s) → shows "You play White/Black" → game starts with the game-start sound.
- **In game:** small top-right (desktop) or bottom (phone) controls: Resign (with confirm), New game, Sound on/off.
- Keyboard (desktop): `Esc` deselect/clear arrows, `M` mute, `N` new game (with confirm if a game is in progress).

---

## 5. Assets (I supply the files)

These are my own channel assets and chess.com files for **local testing only**. Put a clear note in the README: **"chess.com pieces and sounds must be replaced before this goes public."** Make swapping easy: everything loads from these folders by filename, so I can replace files without code changes.

```
public/assets/pieces/   wP wN wB wR wQ wK bP bN bB bR bQ bK  (.png or .svg, chess.com neo set)
public/assets/sounds/   move-self, move-opponent, capture-self, capture-opponent, castle-self, castle-opponent,
                        check-self, check-opponent, mate, game-end, game-start   (.wav or .mp3)
public/assets/avatars/  player (fedora knight logo), debtin, earntin, king-inflatin
public/assets/fonts/    Nunito
```

My sound files are named: Move1, Move2, Capture1, Capture2, Castle1, Castle2, Check1, Check2, "Check & game end", Game end, Game Start. Map them as: the *1 files = my moves, the *2 files = the bot's moves, "Check & game end" = checkmate, "Game end" = any other ending, "Game Start" = start. Ask me for the folder path, then copy and rename into the structure above.

Until I provide a file, use a simple placeholder (letters on a coloured circle for pieces/avatars, silence for sounds) so the game still runs.

Audio rules:
- Unlock audio on the first user tap (mobile browsers require this).
- Every move, capture, castle, check, mate, game end and game start plays its sound.
- No music.

---

## 6. Security & hosting prep (static site, no backend)

- No backend, accounts, database, analytics, ads, or third-party scripts/CDNs. Everything is served from our own origin.
- Only store the mute setting in localStorage, wrapped in try/catch.
- Create `public/_headers` (Cloudflare Pages format) and apply the **same headers in the Vite dev and preview servers**, so CSP problems show up locally:
  - `Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
    (If the Stockfish worker needs something more, add the minimum and tell me why.)
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `Cross-Origin-Opener-Policy: same-origin`.
  - Serve `.wasm` as `application/wasm`. Cache hashed assets and engine files long-term (`immutable`).
- No secrets anywhere in the code. Run `npm audit` and fix what's reasonable.
- **Licensing:** Stockfish is GPLv3. Add a small "Powered by Stockfish 19" credit (in the menu footer) linking to a `licenses` page/section that names Stockfish, links to its source code (official-stockfish/Stockfish and nmrugg/stockfish.js), and includes the GPLv3 text. Also credit chess.js (BSD-2).
- Do NOT deploy anything. Just make `npm run build` produce a static `dist/` ready for Cloudflare Pages.

---

## 7. Testing (required before you say it's done)

**Unit tests (Vitest)** for the rules:
- price table for n = 0..30 (exact tenths)
- multiplier increments only after Black's move
- castling costs the king's price; promotion costs the pawn's price; en passant cost and payout
- a payout can't make an unaffordable move legal
- cost is deducted before the payout is added
- bankruptcy detection, including "Debt mate" while in check
- checkmate/stalemate are checked before bankruptcy
- infinite wallet never bankrupts and shows ∞
- the colour-random function
- all standard draw rules still end the game

**Engine tests** (run Stockfish in Node using the same package):
- `searchmoves` restriction works
- MultiPV parsing works
- the watchdog recovers from a forced timeout
- the FEN validator rejects bad positions

**Simulation:** `npm run sim` plays headless games (default 50 per pairing, configurable) for Debtin vs Earntin, Earntin vs King Inflatin and Debtin vs King Inflatin, each starting with its own coins and random colours, at the configured settings (lower depth is allowed for speed). It must assert:
- no crashes
- no illegal or unaffordable move is ever played
- every game ends

Print: win rates, average game length, end-reason breakdown (mate / bankrupt / debt mate / draws). Sanity targets: Earntin clearly beats Debtin; King Inflatin beats both almost always. If the targets are badly off, adjust the bot config a little and tell me what you changed.

**Manual check:** run it, play a full game against each bot on desktop, and check the phone layout in the browser's device emulation.

---

## 8. Phases

1. Scaffold + rules module + unit tests (all green).
2. EngineService + bot brain + engine tests + simulation (report results).
3. UI: board, interaction, cards, inflation panel, feedback animations, screens, sounds (with placeholders until I give assets).
4. Responsive phone layout, security headers, licenses page, README (how to run, how to swap assets, the chess.com warning), final build.

**Final report to me:** how to run it (`npm install`, `npm run dev`, `npm run build`, `npm run sim`), test results, sim stats, any bot-config changes, anything you assumed, and known issues.
