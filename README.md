# Chesslitics mods

Playable browser games for the Chesslitics channel. It is a static site with no backend, and everything
runs in the browser. It is a multi-page site with a chess.com-style left sidebar (see [Site](#site)); the
playable games are:

- **Chess, but there's inflation**: standard chess plus an economy. Every move costs coins, prices rise
  10% per full move, and you lose if you can't afford a move. You play against three **Maia-2** bots: a
  neural network trained on real Lichess games that plays the moves humans of a given rating actually play.
- **Chess, but Verity helps me**: a yellow smiley creature sits on the board. Stockfish 19 (full strength)
  can't see him. See [Verity](#verity) below.
- **Chess, but it's No Nut November**: your queen is Gigachad, and Black has seven queens. Every queen
  Gigachad lands next to is fumbled into a pawn, and from December 1st his zone grows. See
  [No Nut November](#no-nut-november) below.

> ⚠️ **The sounds are chess.com's.** The files in `public/assets/sounds/` are chess.com assets (except
> `verity-rumble.wav`, from the ItsProger SFX pack, and the two `verity-*.m4a` voice clips, from a YouTube video). They are
> published on the live site since 2026-12-04 by the owner's choice; replacing them with your own files
> removes the copyright risk. The Stockfish avatar (`public/assets/avatars/stockfish.png`)
> was copied from the channel asset folder; check it is OK to publish before going public.
>
> **Pieces:** every game uses the SVG set in `public/assets/pieces/` (master copy:
> `~/Desktop/Chesslistics/Pieces/`). New games must use the same set, not their own.
> The copies in `public/assets/pieces/` have their viewBox cropped tight to the artwork (with `width`/`height`
> set to match), so the board centers them on one base line with the king at about 85% of the square
> (`TALLEST_PIECE` in `src/assets.ts`). Crop a replacement set the same way.

## Run it

```bash
npm install        # also copies Stockfish 19 into public/engine/
npm run dev        # http://localhost:5173 (if that port is busy: npx vite --port 5180)
npm test           # unit + engine tests (Vitest)
npm run sim        # inflation: headless bot-vs-bot simulation (50 games per pairing, Maia-2 bots)
npm run sim:verity # Verity: random player vs Stockfish, 50 games per mode, end-reason breakdown
npm run sim:nnn    # No Nut November: random White (likes Gigachad moves) vs Goontin, 50 games
npm run build      # static site in dist/ (ready for Cloudflare Pages)
npm run preview    # serve dist/ locally with the exact production headers
```

Simulation options: `npm run sim -- --games 20 --concurrency 4 --seed 7`;
`npm run sim:nnn -- --games 50 --seed 1 --giga 0.5` (`--giga`: how often random White picks a Gigachad move).
`npm run sim -- --legacy` runs the previous Stockfish-based bots instead, for comparison. In legacy
mode King Inflatin gets 150 ms per move by default (`--king-movetime 1000` for the in-game value).

Needs Node 20+ (tested on Node 24).

## Swapping assets (no code changes)

Everything is loaded **by filename** from `public/assets/`. Any image or audio extension works. The dev
server picks up new files automatically. Run `npm run build` again for production. If a file is
missing, the game uses a placeholder: letters on a coloured circle for pieces and avatars, silence for sounds.

| Folder | Files (name without extension) |
|---|---|
| `public/assets/pieces/` | `wP wN wB wR wQ wK bP bN bB bR bQ bK` (the house SVG set, 50×50, used by every game) |
| `public/assets/sounds/` | `move-self move-opponent capture-self capture-opponent castle-self castle-opponent check-self check-opponent mate game-end game-start` |
| `public/assets/avatars/` | `player debtin earntin king-inflatin stockfish goontin` |
| `public/assets/verity/` | `verity-friendly` (round, fits one square), `verity-mutated` (full-body figure, transparent, feet at the bottom edge: stands ~2 squares tall on the board), `verity-mutated-face` (square head crop for the panel, menu and site cover), `verity-talking` (the friendly face with its mouth open, shown while he speaks; an optional `verity-mutated-talking` does the same for the mutated portrait); missing files fall back to the others |
| `public/assets/nnn/` | `gigachad-white` (board piece and portrait; placeholder: gold circle with a G) |
| `public/assets/fonts/` | `nunito-latin-{400,600,800}-normal.woff2` (referenced from `src/ui/styles.css`) |
| `public/assets/brand/`, `site/`, `site/covers/`, `site/thumbs/`, `zombie/`, `area51/`, `inflation/`, `verity/expressions/` | site artwork, see [Site artwork](#site-artwork-slots) |

Piece art can be either tightly cropped images, which keep their relative heights automatically, or
square images with built-in padding (like 150×150 sets), which fill the square.

Sound mapping from the channel files: `*1` → your moves (`-self`), `*2` → bot moves (`-opponent`),
`check__game_end` → `mate`, `game_end` → `game-end`, `game_start_sfx` → `game-start`. An optional `fumble`
sound plays when a queen is fumbled; without it the game uses `capture-opponent` (chess.com `capture2`).
`verity-rumble` (the first second of ItsProger's "Accelerating Sci-fi Rumble 01", 16-bit, faded out) plays
each time the mutated Verity takes his step.
`verity-hello.m4a` (Verity's greeting) and `verity-know-everything.m4a` (the "I know everything." hint line) are cut
from the YouTube clip "Verity sound effect" by @Yariel_The_Blue_Seal (youtube.com/watch?v=Ikssa4UE3po): mono AAC
96 kbps, from 1.74 s to the end and from 6.66 s to the end.

Everything Verity says is in `src/mods/verity/lines.ts`: pools of lines for each moment (hints, captures,
checks, meals, the mutation, monster eating, the end of the game), with the recording sheet in
`VERITY_LINES.md`. A recorded line goes in `public/assets/sounds/verity-<id>.<ext>`; nothing else to change (only
the two older clips above are mapped by name, in `VOICES`). The bubble stays up for as long as the clip runs, and
Verity shows `public/assets/verity/verity-talking` (his open-mouth face) on the board and in the panel while it
plays; a line with no clip, or any line while muted, opens his mouth for a moment instead. The voice clips are
the user's own recordings (friendly lines from "Verity sounds", monster and end-of-game lines from "Monster
verity"), cut to the speech (silence under −42 dB trimmed, 50 ms kept) and saved as mono AAC 96 kbps. They are
not loaded with the other sounds: a Verity game loads them in the background when it opens.

## Rules (summary)

- Base prices: P 1, K 2, N 3, B 3, R 5, Q 9. Price = `round(base × 10 × 1.1ⁿ)` tenths of a coin, where `n` is
  the number of completed full moves. All money is stored as integer tenths and always shown with one decimal.
- A move costs the moving piece's price. Castling costs the king's price, and promotion and en passant
  cost a pawn's price. You must afford the move **before** making it. The cost is deducted first, then
  any capture pays out the captured piece's current price.
- At the start of each turn the game checks, in order: checkmate → stalemate → bankrupt (shown as "Debt
  mate" if you're in check) → threefold / 50-move / insufficient material.
- You always start with 50.0 coins and play White.

## Project layout

```
src/core/            shared types, chess.js adapter, RNG; ModModule interface (types.ts)
src/engine/          engines.ts (boots what bots need), FEN validation
src/engine/maia/     Maia-2: encoding (port of maia2's board_to_tensor), MaiaService, Web Worker + Node runners
                     (EngineService, UCI parsing and transports are the legacy Stockfish path)
src/mods/inflation/  rules.ts (referee), bots.ts (tunable), botBrain.ts, InflationPanel, game controller
src/mods/verity/     rules.ts (referee), bot.ts (Stockfish + hints), VerityLayer (board overlay),
                     VerityPanel (portrait, bubble, calendar), VerityMenu, game controller
src/mods/nnn/        engine.ts (own move generator: Gigachad, fumbles, frozen pawns), rules.ts (referee,
                     calendar), bot.ts (Goontin), NnnLayer (zone, fumble effects), NnnPanel, game controller
src/ui/              GameShell (layout shared by mods), Board, cards, menu, end stamp, toast,
                     arrows, promotion picker, Licenses
src/site/            the website: games.ts (registry), SiteLayout + Sidebar, pages/, GameCard, GameArt
                     (artwork + fallbacks), config.ts, videos.ts, access.ts, motion.ts, site.css
src/play/            the game routes, lazy-loaded per game: InflationPlay, VerityPlay, NnnPlay, engineStore
content/legal/       privacy.md, terms.md, refunds.md (rendered on /privacy, /terms, /refunds)
src/audio/           sound manager (Web Audio, unlocks on first tap)
scripts/             copy-engine.mjs, sim.ts, sim-verity.ts, sim-nnn.ts, maia2/ (model conversion)
tests/               rules tests, Maia tests (real model, checked against the official Python code), Stockfish
                     tests, nnn/ (perft against chess.js, rules, Goontin)
public/engine/       maia2/ (Maia-2 model + MIT license), Stockfish 19 (copied from node_modules on install/build)
```

### Adding a future mod
Implement `ModModule<S, Init>` (`src/core/types.ts`) in `src/mods/<id>/`. The referee owns the real state.
`toEngineFen` builds the normal-chess position that Stockfish sees, and `chooseBotMove` maps the engine's
answer back to a move. Inflation's `toEngineFen` is just the real board. A mod with pieces chess.js can't
represent (like Gigachad) passes its own move type as the 4th type parameter and its own `pieces` to `Board`.

## Premoves (all games)

While the bot is thinking you can queue a chain of moves (chess.com style). Queued moves show as red
squares, and the board shows the pieces where they will be. Each one plays as soon as your turn starts, if it
is legal then. If one isn't (the bot took the piece, Verity ate it or is standing on the square), the rest of
the chain is dropped too. Right-click, Escape, or a click on an empty square cancels the chain. A pawn premoved
to the last rank opens the promotion picker right away. Recaptures: drag a piece onto one of your own pieces
(a dashed ring marks the ones it could take back on while you drag) and, if the bot captures there, your move
fires as the recapture; if it doesn't, the premove is illegal and the chain is dropped. Lines stop at your first
own piece, never onto your king, and clicking your own piece still just selects it. Inflation: the price you'll pay is known in advance,
so an unaffordable premove is refused when you queue it (only coins you already have count, not captures).
Verity: a premove that fires skips that turn's hint. No Nut November: a premoved Gigachad move fumbles like a
normal one; if a premove is no longer legal, the queue is cancelled with a "Premove cancelled" toast. Code: `src/ui/premove.ts` + `Board`; each game controller
owns its queue.

## Verity

Open it at `/play/verity` (**Chess, but Verity helps me**) → pick a mode. You always play White.
The opponent is Stockfish 19 lite at full strength, about 1 s per move plus a short human-feel delay.

- **Verity helps me**: friendly on days 1–3 (1 day = 5 full moves). Yellow hint arrows on your 2nd, 5th,
  8th, 11th and 14th moves. At the end of each day he eats Stockfish's cheapest piece in c3–f6. Right after
  the day-3 meal he mutates.
- **Verity is hungry**: a monster from move 1.
- Monster rules: after every Stockfish move he takes one king step toward the closest piece of either
  colour (red dashed arrow), and eats it when he reaches it. Eating a king ends the game. Stockfish can't
  see him, so a Stockfish piece that lands on his square is eaten. You can never move onto him.
- Verity is never in the FEN Stockfish sees. Sliding pieces pass through him. While he is friendly, moves
  onto his square are removed with UCI `searchmoves`. If a king is left attacked on the other side's turn,
  that side may capture it and win ("King captured"); the bot does this without asking Stockfish.
- Every turn has two steps in `rules.ts`: `playMove` (the chess move) then `resolveVerity` (his reaction).
  Checkmate and stalemate are judged after Verity has acted, so if he eats the mating piece it isn't mate.
- Rules decided with the author beyond the spec: (1) game end is judged after Verity acts; (2) a monster
  Verity who eats a piece that landed on him still takes his step; (3) "straight-line direction" means the
  step closest to the straight line to the target; (4) in Mode A the first monster step is after
  Stockfish's next move. Implementation choices: square index is a1 = 0 … h8 = 63; a castling move whose
  rook would land on friendly Verity is excluded too; repetition counts include Verity's square and phase.

## No Nut November

Open it at `/play/nnn` (**Chess, but it's No Nut November**). It starts straight away: you are always
White, against **Goontin (250)**. No coin flip.

- Setup: your queen is **Gigachad** on d1. Black has the king on e8, normal pawns, and queens on every other
  back-rank square. Gigachad moves and captures like a rook, and can be captured (the game goes on).
- **Fumble**: only on Gigachad's own move (captures too). The closest Black queen within his zone turns into a
  Black pawn on the same square. Zone = 1 square around him (Chebyshev) in November, 2 squares from
  White's 16th move (December 1st). Ties: Chebyshev distance → Manhattan distance → lowest square
  (a1 = 0 … h8 = 63). One queen per move.
- Black pawns on rank 8 step down (and capture diagonally down); on rank 7 they move normally, double step
  included; on rank 1 they are frozen and can be captured. Black promotes normally (Goontin always picks a
  queen).
- Calendar: 1 full move = 2 days. Move 1 = Nov 1, move 16 = Dec 1 (it keeps going into January after Dec 31).
- Game end: checkmate, stalemate, threefold repetition, 50-move rule, insufficient material, resignation.
- Rulings decided with the author beyond the spec: legality is judged after the fumble (a fumble can get
  you out of check or a pin); a frozen rank-1 Black pawn counts as no material; a fumble resets the 50-move
  counter; the same position before and after December 1st counts as different for repetition.
- Engine: `src/mods/nnn/engine.ts` is its own move generator (chess.js can't do Gigachad or upside-down
  pawns). It is checked by perft and per-move comparison against chess.js on normal positions.
- Goontin: Maia-2 sees Gigachad as a White rook. Moves come from the real rules, Maia only scores them
  (Elo 600 vs 1000). Maia-2 alone plays like a ~1000, so (author's choice, beyond the spec) each move he:
  takes a mate in 1 only 30% of the time; 35% of the time walks a queen to where Gigachad can fumble it
  next move (if he can); otherwise 40% of the time plays a random legal move; else samples Maia's top 10
  at temperature 1.6. If Maia fails, he plays a 2-ply material search. He thinks 0.6–2 s. Knobs:
  `GOONTIN` in `src/mods/nnn/bot.ts`.
- On screen: a faint gold dashed box shows Gigachad's zone; select or hover him to tint the zone around
  every square he can go to. A fumble shrinks the queen into a pawn with a gold flash and a big FUMBLED.
  December stamps the calendar, shows "December! Fumble zone grows" and pulses the zone as it grows.
- Dev only: `http://localhost:5173/play/nnn?fen=<FEN, G = Gigachad>` starts from a test position.

## Bots (Maia-2)

| Bot | Shown rating | Maia-2 settings | Starting coins |
|---|---|---|---|
| Debtin | 250 | Elo 600 (Maia-2's lowest group, "under 1100"), samples moves | 50.0 |
| Earntin | 999 | Elo 1300, samples moves (top 95%) | 150.0 |
| King Inflatin | 2300 | Elo 2000 (Maia-2's top group), always its top move, avoids repeating positions | 500.0 |
| Goontin (No Nut November) | 250 | Elo 600 vs 1000, top 10 at temp 1.6, plus blunders (see above) | – |

- Model: **Maia-2** blitz ([CSSLab/maia2](https://github.com/CSSLab/maia2), MIT), converted to ONNX
  (linear layers int8, conv weights fp16; 27.4 MB, `public/engine/maia2/`). It runs on ONNX Runtime Web in a
  Web Worker, so phones don't freeze. How the file was made, and how to rebuild it: `scripts/maia2/README.md`.
- Maia-2 was trained without the first 10 plies of each game, so its openings can look unusual
  (from the start position it likes 1.Nf3 most). The official Python code does the same.
- Each move is one model run. The bot then **samples** from Maia's move probabilities, so it plays like a
  human of that rating, mistakes included. It doesn't just play the most common move, which would be stronger.
- Maia knows chess, not coins. Bots only choose among **affordable** moves, and they avoid moves that would
  leave them unable to pay for anything next turn, unless every move does.
- Tuning lives in `src/mods/inflation/bots.ts`: `elo`, `temperature` (1 = human variety, 0 = always its top
  move) and `topP` (cuts the least likely moves). The old Stockfish brains are kept there as
  `LEGACY_STOCKFISH_BRAINS`.
- First visit downloads about 31 MB for the bots: the 27.4 MB model plus about 3.9 MB of compressed ONNX
  Runtime, with a progress percentage on screen. The browser caches both after that.
- Every FEN is validated before it is sent, and Maia has an 8 s timeout. If anything fails, the bot plays a
  fallback move: the cheapest affordable move that doesn't hang the moved piece.

## Stockfish

- Stockfish 19 lite single-threaded build (`stockfish@19.0.1`): the Verity opponent, plus the legacy
  inflation bots and comparison sims. Each engine boots the first time a mod that needs it is opened
  (Maia-2 for inflation and No Nut November, Stockfish for Verity).
- Its service checks for Stockfish 19 on startup, validates every FEN, and has an 8 s watchdog that restarts
  the worker.

## Security / hosting

- No backend, accounts, analytics or third-party requests. Only the mute setting and the sidebar open/closed
  choice are stored (localStorage).
- `public/_headers` holds the Cloudflare Pages headers: a strict CSP, HSTS, nosniff, COOP and long caching
  for `/static/*` and `/engine/*`. `vite preview` serves the **same** headers. `vite dev` uses the same CSP
  plus one fixed nonce, because Vite's dev server injects its HMR client and CSS as inline tags. That nonce
  is never in the production build.
- Deploy by pointing Cloudflare Pages at `npm run build`, with `dist/` as the output directory.
  `public/_redirects` (`/* /index.html 200`) makes every route (`/games`, `/play/verity`, …) serve the app.
- **Vercel** (current host: https://chesslitics.vercel.app, project `chesslitics`): `vercel.json` repeats the
  `_headers` rules and the route fallback (`tests/site/hosting.test.ts` checks the headers match). Deploy with
  `npx vercel deploy --prod` (preview: `npx vercel deploy`). The chess.com sounds and the Stockfish avatar are
  uploaded too (see the warning at the top).

## Licenses

Maia-2 is MIT (`public/engine/maia2/LICENSE-maia2-MIT.txt`, shown on the licenses page). The site used
Maia-3 before; it was dropped because Maia-3 is AGPL-3.0, which doesn't fit a closed-source paid site.

⚠️ **Stockfish is GPLv3** (used by Verity). Shipping it to browsers means offering its source; decide before
the paid launch whether to keep it. The menu footer links to the licenses page (`/licenses`; old `#licenses` links redirect there), which credits
Stockfish (official-stockfish/Stockfish, nmrugg/stockfish.js) and shows the full GPLv3 text. chess.js is
BSD-2-Clause. Nunito is under the SIL OFL.

## Site

React Router (`BrowserRouter`, clean URLs). Every page renders in `SiteLayout` (sidebar + main column + footer).

| Route | Page |
|---|---|
| `/` | Home: featured mode, Play now, Coming soon, From the channel, Premium panel |
| `/games` | Games library with filters (All, Free, Premium, Coming soon) |
| `/play/:gameId` | The game (lazy-loaded), or its coming-soon / locked page |
| `/premium` | Premium comparison |
| `/settings` | Settings: profile picture, theme, board colours, coordinates, move animation, premoves, legal-move dots, auto-queen, volume. Saved in the browser (`cl.settings`; the picture in `cl.avatar`, centre-cropped to 256 px, `src/profile.ts`); also opens as a dialog from the Settings button in every game |
| `/privacy`, `/terms`, `/refunds` | Rendered from `content/legal/*.md` (fill in the `[brackets]`) |
| `/licenses` | Licenses (`#licenses` redirects here) |
| anything else | 404 |

- **Sidebar**: 232px at ≥1280px (collapse choice saved in `localStorage` `cl.sidebar`), a 72px icon rail at
  768–1279px (expanding overlays the page), a 56px top bar + drawer under 768px. On `/play/*` it is always the
  rail so the board gets the space; the game stage scales to the area next to it.
- **Light pages**: site pages never load game code, Stockfish, Maia-2 or ONNX. Each game is its own chunk
  (`src/site/gameLoaders.ts`) and engines boot only when a game route opens (`src/play/engineStore.ts`).
- **Premium**: `usePremium()` in `src/site/access.ts` returns `false` for now. That lock is cosmetic: when a
  premium game goes live, its code and assets must be served only to signed-in premium users.

### Adding a game to the site

1. Add an entry to `GAMES` in `src/site/games.ts` (title, shortName, accent, tagline, description, opponent,
   status `soon` or `live`, tier, videoUrl, art slots). The sidebar, home page, library and game page all
   read from it. A `soon` game needs nothing else.
2. When it goes live: build it in `src/mods/<id>/` (rules stay in `rules.ts`), add a `src/play/<Name>Play.tsx`
   component (its menu → game flow, `onExit` = back) and register it in `GAME_LOADERS` in
   `src/site/gameLoaders.ts`. `tests/site/registry.test.ts` fails if a live game has no loader.

### Site artwork slots

Drop files into `public/assets/` by name (any image extension); no code changes. Missing files never break
the page: each slot has a fallback, and the manifest is checked at build time so nothing missing is requested.

| Slot | Size | Fallback |
|---|---|---|
| `brand/logo-full` | wide wordmark, transparent | logo icon + "Chesslitics" text |
| `brand/logo-icon` | square, transparent | (provided) |
| `site/featured` | 2400×1200 | the featured game's cover |
| `site/covers/<gameId>` | 1600×900 | a composition of the game's existing art on a flat tinted panel (Minecraft: a gold "?") |
| `site/thumbs/<videoId>` | 1280×720 | the related game's cover |
| `site/og` | 1200×630 | `brand/logo-icon` (index.html's Open Graph / Twitter image) |
| `avatars/goontin` | square | the existing "G" placeholder |

Sidebar icons use existing art (`avatars/king-inflatin` cropped to the face, `verity/verity-friendly`,
`nnn/gigachad-white`, `zombie/brute`, `area51/overlord`); Minecraft uses `site/covers/minecraft`, else "?".

### Values to fill in

- `src/site/config.ts`: `youtubeUrl`, `patreonUrl`, `contactEmail`, `PREMIUM.priceLabel`, `PREMIUM.patreonUrl`
  (`null` hides the link or shows "coming soon").
- `src/site/videos.ts`: each video's YouTube `url`.
- `src/site/games.ts`: each game's `videoUrl` (shows "Watch the video").
- `content/legal/*.md`: the `[bracketed]` placeholders.
- Motion values (durations, easing, hover lift) live in `src/site/motion.ts`.
