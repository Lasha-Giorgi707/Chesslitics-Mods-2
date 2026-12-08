# ADD MOD: "Chess, but it's No Nut November" — third playable game

This project already has Inflation and Verity, built from INFLATION_BUILD_PROMPT.md and VERITY_BUILD_PROMPT.md, plus a premove system. Add **No Nut November** as a third mod in the same project, using the existing `ModModule` architecture, board UI, premoves, sound manager, assets folders, security headers and test setup. **This mod does NOT use Stockfish.** Its bot runs on **Maia-3** (see section 4). Reuse everything you can. Don't change how the other mods behave.

Work style is the same: keep scope tight, don't overbuild, and **stop and ask me** if a rule is unclear or missing. Don't invent rules.

---

## 1. The idea

The opponent, **Goontin**, has **7 queens** instead of his normal back-row pieces. The player's queen is replaced by **Gigachad**, who "fumbles" (demotes) enemy queens into pawns when he lands next to them. It's November on a calendar. On **December 1st** Gigachad's fumble zone grows.

- **The player is always White** (the Gigachad side). The bot is always Black. No coin flip in this mod.
- **One opponent: Goontin (250)**, a weak, human-like bot powered by **Maia-3**. No Stockfish, no difficulty levels.

---

## 2. Rules (LOCKED)

### 2.1 Setup
- **White (player):** normal starting position, except the queen on d1 is replaced by **Gigachad (G)**.
- **Black (bot):** king on e8, normal pawns on rank 7, and **queens on a8, b8, c8, d8, f8, g8, h8** (7 queens, no rooks/knights/bishops).
- Castling: White normal. Black has no rooks, so no castling.

### 2.2 Gigachad
- **Moves and captures exactly like a rook.**
- He's a normal capturable piece. If he's captured, the game continues (White just has no Gigachad).
- He can give check, block checks and be pinned like any piece.
- White pawns promote normally (a promoted White queen is a normal queen).

### 2.3 Fumbles
- A fumble happens **only on Gigachad's own move** (including when he captures), right after he lands. Black moving a queen next to Gigachad does NOT fumble it.
- **Fumble zone** = squares around Gigachad's landing square:
  - **Before December 1st:** radius 1, the 8 surrounding squares.
  - **From December 1st (White's 16th move) onward:** radius 2, the 24 surrounding squares.
- **Only ONE queen is fumbled per landing: the closest Black queen in the zone.** Tie-breaks in order:
  1. smallest king-step distance (Chebyshev)
  2. straight line (same rank/file) before diagonal or other offsets, i.e. smaller Manhattan distance
  3. lowest square index
- The fumbled queen **turns into a Black pawn on the same square.**
- Any Black queen counts, including queens Black gets later by promotion.

### 2.4 Fumbled pawns (special cases)
- **Black pawn on rank 8** (a queen fumbled on Black's back row): moves **1 square down only** (no double step) and captures diagonally downward like a normal pawn.
- **Black pawn on rank 7:** a completely normal pawn, double step allowed.
- **Black pawn on rank 1** (a queen fumbled on White's back row): **can't move at all.** It attacks nothing and can be captured.
- Black pawns reaching rank 1 by moving promote normally. The bot always picks a queen.

### 2.5 Calendar
- **1 full move = 2 days.** Move 1 = Nov 1, move 2 = Nov 3, … move 15 = Nov 29, **move 16 = Dec 1**, then it keeps counting into December.
- On Dec 1 the zone grows (see 2.3).

### 2.6 Game end
Checkmate, stalemate, standard draws (threefold, 50-move rule, insufficient material) and resignation.

---

## 3. Custom rules engine (needed)

chess.js can't handle this mod: pawns on rank 1/8 make positions it rejects. **Write a small custom move generator for this mod.** It needs:
- normal chess rules (castling, en passant, promotion, check, pins, mate, stalemate, draws)
- Gigachad as a rook-moving piece
- fumbles
- Black pawns on rank 8 and rank 1 as described above

**Verify it with perft tests** against chess.js on standard positions (where both must agree exactly), plus hand-written tests for every special rule.

---

## 4. The bot: Goontin, powered by Maia-3

**Maia-3** (by CSSLab / University of Toronto) is a neural network trained on millions of human games to predict the move a human of a given rating would play. That's exactly what a weak bot should feel like: human mistakes, not random nonsense.

### 4.1 Model and runtime
- Use the **Maia3-5M model in ONNX format, fp16** (~11 MB), from the Hugging Face repo **`bqrio/maia3-onnx`**. It's a conversion of the official `UofTCSSLab/Maia3-5M` checkpoint, with the same weights and predictions.
- Run it with **onnxruntime-web** (wasm backend; WebGPU optional) in a **Web Worker**, with `graphOptimizationLevel: 'basic'` as the model card recommends.
- **Self-host everything:** the model under `public/models/` and the onnxruntime-web `.wasm` files under `public/`. No CDN (our CSP blocks outside origins). Keep the CSP working, and add only the minimum needed and tell me why.
- **Lazy-load:** only download the model when the player opens the NNN mod. Show a small loading bar on first load, and cache it with long-term cache headers.
- **Licence check first:** before integrating, read the licence in the official repo (`github.com/CSSLab/maia3`) and on the model card. The ONNX card says the weights are **AGPLv3**. Report the exact licence to me in your first message, and **wait for my OK before continuing**, because this site will have paid subscriptions. Once I say go, add Maia-3 to the licences page (credit, licence text, links to the source and model).

### 4.2 Inputs and outputs (follow the upstream code exactly, don't guess)
- **Inputs:**
  - `tokens` float32 [1, 64, 12]: one-hot piece planes per square. The board is **mirrored when Black is to move**.
  - `elo_self` float32 [1]
  - `elo_oppo` float32 [1]
- **Output:** `logits_move` [1, 4352], a policy over Maia-3's move vocabulary (from-to pairs plus 256 promotion entries).
- Take the exact square order, piece-plane order, mirroring and move-vocabulary mapping from the **upstream Maia-3 source code** (CSSLab/maia3) and the ONNX model card. If anything is unclear, **stop and ask me**. A wrong mapping makes the bot play garbage.
- Validate it: on a few normal positions, check that the top predicted moves are sensible (e.g. common openings at rating 1100).

### 4.3 How Goontin picks a move
1. Generate Black's **real legal moves** with the custom engine (section 3).
2. **Encode the real board for Maia:**
   - Gigachad → a **White rook** (identical movement).
   - Fumbled pawns on rank 8 / rank 1 → normal Black pawns on those squares. The tensor can hold them, even though normal chess can't.
   - Maia only predicts moves; it never needs a "legal FEN".
3. Run the model with `elo_self = 600` (the lowest rating Maia-3 supports, closest to Goontin's 250) and `elo_oppo = 1000`. Put both in config.
4. **Mask the policy to the real legal moves only.** Map each real move to its vocabulary index; promotions always pick a queen. Then softmax over the legal moves.
5. **Sample** from the **top 5 legal moves**, renormalised, with **temperature 1.0** (config). Sampling makes him human and beatable.
   - Exception: if he has a **mate-in-1** available (check with the custom engine), take it 70% of the time (config).
   - If the model fails to load or errors, fall back to a simple 2-ply material search so the game never freezes.
6. Keep the human-feel delay: at least 600 ms, at most ~2 s.

The bot doesn't know about fumbles. It happily parks queens next to Gigachad, just like in the video. That's intended.

## 5. Premoves

The existing premove system must work here:
- Premoves are **validated against the real (custom-engine) rules at the moment they execute**, not when queued. If a premove became illegal (e.g. Gigachad was captured, or the square changed), cancel it quietly with a toast "Premove cancelled".
- A premoved Gigachad move triggers fumbles exactly like a normal move.
- Legal-move hints while premoving use the real rules (rook movement for Gigachad).

---

## 6. Visuals (same Chesslitics style as the other mods)

- **Board, highlights, arrows, toast, end stamp, sounds:** same as the other mods.
- **Cards:**
  - Player: "You".
  - Opponent: **"Goontin (250)"** with the Goontin avatar.
- **Gigachad:** his own piece art on the board, the same size and base line as the other pieces.
- **Fumble zone hint:** when Gigachad is selected or hovered (desktop) / selected (phone), tint his potential zone around each legal destination subtly gold. Also show a faint gold outline of the zone around his current square, so players learn the rule. Keep it subtle.
- **Fumble animation:**
  - the queen shrinks and morphs into a pawn
  - the square flashes gold
  - a big gold **"FUMBLED"** pops up over the board for ~0.8 s
  - play `capture2` for now (I may add a special sound later)
- **Calendar panel** (middle-right on desktop, under the board on phones):
  - tear-off calendar with a red header, the month (NOVEMBER/DECEMBER), the date, and "Move n"
  - each full move tears off a page (2 days) with a short animation
  - a small "Dec 1: zone grows" countdown line ("X moves until December")
- **December 1st moment:**
  - the calendar flips to DECEMBER with a stamp-like animation
  - toast "December! Fumble zone grows"
  - the zone outline expands from 1 to 2 squares with a gold pulse
- **Menu:** add a "Chess, but it's No Nut November" card that starts a game vs Goontin.

## 7. Assets (I supply, same swap-folder approach)

```
public/assets/nnn/       gigachad-white.png (or .svg)
public/assets/avatars/   goontin
public/models/           maia3-5m.fp16.onnx   (you download it from bqrio/maia3-onnx during setup)
```

Until I provide them, use placeholders: a gold circle with "G" for Gigachad, initials for avatars.

## 8. Tests

**Unit tests:**
- custom engine perft vs chess.js on standard positions
- the setup position
- Gigachad rook movement, captures, pins, blocks and checks
- fumble only on Gigachad's move, including captures
- closest-queen-only, with each tie-break
- zone radius 1 before move 16 and radius 2 from move 16
- fumbled queen becomes a pawn on the same square
- rank-8 pawn: single step + diagonal captures only
- rank-7 fumbled pawn: double step allowed
- rank-1 pawn: frozen and capturable
- Black promotion → queen, which can then be fumbled
- Gigachad captured → game continues
- calendar dates (move 1 = Nov 1, move 16 = Dec 1)
- Maia encoding: Gigachad encoded as a White rook, rank-8/rank-1 Black pawns encoded as pawns, board mirrored for Black
- move-vocabulary mapping round-trips for every legal move in test positions, including promotions and rank-8 pawn moves
- the policy is masked to legal moves only, so the bot can never play an illegal move
- top-5 sampling and the mate-in-1 rule
- the fallback search when the model fails to load
- premove + fumble, and premove cancelled when it's illegal at execution

**Simulation:** `npm run sim:nnn` plays 50 games (run Maia via onnxruntime-node in the sim), with a random-but-legal White (biased to move Gigachad often) vs Goontin. Assert: no crashes, no illegal moves, every game ends. Print fumbles per game and the end-reason breakdown.

## 9. Final report

How to open the mod, test results, sim stats, anything assumed, known issues.
