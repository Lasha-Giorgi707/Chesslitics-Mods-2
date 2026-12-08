# ADD MOD: "Chess, but Verity helps me beat Stockfish" — second playable game

This project already has the inflation game (built from INFLATION_BUILD_PROMPT.md). Add **Verity** as a second mod in the same project, using the existing `ModModule` architecture, EngineService (Stockfish 19 lite single-threaded), board UI, sound manager, assets folders, security headers and test setup. Reuse everything you can. Don't rebuild what exists, and don't change inflation's behaviour.

Work style is the same as before: keep scope tight, don't overbuild, and **stop and ask me** if a rule here is unclear or missing. Don't invent rules.

---

## 1. The idea

Verity is a yellow smiley-face creature (from a Minecraft horror meme) who sits on the board. **Stockfish can't see Verity at all.** He exists only on our real board. Our code (the referee) moves him and makes him eat. Stockfish keeps playing normal chess and gets surprised. That's the whole joke of the video, so keep it that way.

The menu has two modes (two cards):
- **"Verity helps me"**: friendly for 3 days, then mutates.
- **"Verity is hungry"**: a monster from move 1.

The opponent is **Stockfish 19** at full strength (the lite build already in the project). There are no difficulty levels. Movetime is about 1 s, plus the usual human-feel delay. The player's **colour is random every game**, using the same coin flip as inflation.

---

## 2. Rules (LOCKED)

Normal chess rules apply, plus everything below.

### 2.1 Verity basics
- Verity starts on **h4** in both modes. He occupies one square, but he is **not a chess piece**:
  - He **never blocks lines.** Rooks, bishops and queens slide through his square as if it were empty, for both sides. This keeps our board and Stockfish's board consistent.
  - **No piece of either side can be placed on his square while he's friendly.** For the player, those moves are simply not legal. For Stockfish, exclude them with UCI `searchmoves` (send the list of legal moves minus any move landing on Verity's square).
  - **Once he's a monster**, the player still can't move onto him. If **Stockfish** moves a piece onto his square (it can't see him), **that piece is eaten instantly** (red flash, it disappears, Verity stays). If it's Stockfish's king, Stockfish loses.
- Verity can never be captured or moved by anyone.
- He walks **one step in any direction, like a king.**

### 2.2 Days and the calendar
- **1 day = 5 full moves** (one White move + one Black move = 1). Day 1 = moves 1–5, day 2 = 6–10, day 3 = 11–15.
- "End of a day" = right after Black's 5th / 10th / 15th move completes.

### 2.3 Mode A: "Verity helps me" (friendly → mutation)
**Days 1–3 (friendly):**
- Verity stays on h4.
- **Hints:** on every 3rd turn of the player (the player's 2nd, 5th, 8th, 11th, 14th moves), ask Stockfish for the **player's** best move (searchmoves excluding Verity's square) and draw it as a **yellow helper arrow** (rgb(255,214,30)). It stays until the player moves. It's a hint, not forced.
- **Meals:** at the end of each day, Verity eats **one Stockfish piece standing in the centre zone (c3–f6, 16 squares)**.
  - He picks the **lowest-value** piece there (P1, N3, B3, R5, Q9; never the king).
  - Ties: the one closest to Verity, then the lowest square index.
  - Eating is remote: Verity stays on h4, and the piece gets a red flash and vanishes.
  - If there's no Stockfish piece in the zone, there's no meal: toast "Verity is still hungry…".
- **Speech bubbles** (small bubble next to Verity's portrait in the side panel, ~2.5 s):
  - At game start: "Hello, I'm Verity, your personal helper friend. Ask me anything, I know everything."
  - With each hint arrow, randomly: "We gotta take this.", "Trust me on this one.", "Look here.", "I know everything."
  - After a meal: "Yum."

**Mutation:** right after the day-3 meal (end of move 15):
- the screen shakes briefly
- red flash over the board
- the Verity portrait/piece swaps to the **zombified** version
- toast "Verity has mutated"
- the calendar switches to its dark/night style

From then on, he follows the **monster rules** below.

### 2.4 Mode B: "Verity is hungry" (monster from move 1)
- He starts on h4 already mutated (zombified art, night calendar). There are no hints, no meals and no friendly phase. Monster rules apply from the first move.

### 2.5 Monster rules (both modes, once mutated)
- **Verity takes one step right after every Stockfish move**, never after the player's moves.
- **Target:** the **closest piece of either colour**, measured in king steps (Chebyshev distance).
  - Ties: the **lowest value** piece (P1, N3, B3, R5, Q9, K100, so kings are last), then the lowest square index.
- **Step:**
  - If the target is adjacent, he steps onto it and **eats it**.
  - Otherwise he steps to the adjacent square that most reduces the distance to the target. Prefer empty squares, then the straight-line direction, then the lowest square index. If the best square holds a piece, he eats that piece instead.
- **If he eats a king, that side loses immediately** (end stamp reason: "Eaten by Verity").
- Always show his **next target** while he's a monster: a **red dashed arrow** from Verity to the target (rgba(235,45,30,.75), 9px dashed, ending in a dashed circle). This lets the player plan baits. Luring him with sacrifices is the main strategy, as in the video.

### 2.6 Capturing the king
Verity can remove the last defender and leave a king attacked on the other side's turn. Normal chess can't produce that position, so:
- **If, on your turn, the enemy king is attacked, you may capture it and win** (end stamp reason: "King captured"). Generate these king-capture moves for the player in addition to normal legal moves.
- The bot checks this **before** calling Stockfish. If it can capture the player's king, it does so and wins. That position is also invalid for Stockfish, so it must never be sent to it.

### 2.7 Keeping Stockfish's board valid
After every Verity action, update the real state and rebuild the engine FEN:
- Remove eaten pieces.
- Clear castling rights for an eaten king or rook.
- Clear the en passant square if the pawn involved was eaten.

Run the existing FEN validator before every engine call. Verity is never in the FEN.

### 2.8 Game end
Checkmate, stalemate, standard draws, resignation, "Eaten by Verity", "King captured".

---

## 3. Visuals (same style spec as inflation)

- **Board, highlights, cards, toast, end stamp, sounds:** identical to the inflation game.
  - Opponent card: **"Stockfish (3600)"** with the fish picture on `#484642`.
  - Player card: "You".
- **Verity on the board:** drawn on his square on top of the board (his own art, slightly larger than a piece, with a gentle idle bob).
  - Moves animate one square at a time (~250 ms).
  - Eating: red square flash rgba(230,40,30,.85) + the eaten piece shrinks/fades into him + the capture sound.
- **Middle-right panel** (where inflation's panel is; stacked under the board on phones):
  - **Verity portrait** (friendly or zombified) with the speech bubble.
  - **Tear-off calendar:** red header, white grid, "DAY 1/2/3", and the move number within the day (e.g. "Move 3 of 5"). At day change, the page tears off with a short animation. After mutation it turns dark with moon/night styling.
  - In Mode B the calendar shows night from the start, with "DAY ∞" or just the move count.
- **Arrows:**
  - helper arrows yellow rgb(255,214,30)
  - player right-click arrows amber (same as inflation)
  - Verity's target arrow red dashed (above)
- **Mutation moment** as in 2.3. It should feel like a scare but stay short (under 1.5 s).

## 4. Assets (I supply, same swap-folder approach)

```
public/assets/verity/   verity-friendly.png, verity-mutated.png   (board piece + portrait; use the same file for both if I only give one)
public/assets/avatars/  stockfish (fish picture)
```

Until I provide them, use placeholders: a yellow circle with a smiley for friendly, and a dark green/red circle for mutated.

## 5. Menu

Add a game picker: one card per mod ("Chess, but there's inflation" and "Chess, but Verity helps me"). The Verity card leads to the two mode cards. Keep it simple; the real home page design comes later.

## 6. Tests

**Unit tests** for:
- day counting and end-of-day timing
- the friendly meal picks the lowest-value Stockfish piece in c3–f6, ties resolved, no king, no meal when the zone is empty
- hints only on the player's 2nd/5th/8th/11th/14th moves
- mutation exactly after move 15
- monster targeting (closest, then lowest value, then square index) and step choice
- Verity steps only after Stockfish moves
- eating a king ends the game
- a Stockfish piece moving onto monster Verity is eaten; player moves onto Verity are illegal; moves onto friendly Verity are excluded for both sides
- sliding pieces pass through Verity's square
- king-capture move generation, and the bot captures the king without calling the engine
- castling-rights and en passant cleanup after Verity eats
- the FEN validator never sees an invalid position

**Simulation:** `npm run sim:verity` plays headless games, with a simple random-but-legal player vs Stockfish (fast movetime), 50 per mode. Assert: no crashes, no illegal engine positions, every game ends. Print the end-reason breakdown.

## 7. Final report

How to open the Verity mode, test results, sim stats, anything assumed, known issues.
