# Verity's lines

**90 lines.**

Every line Verity says in the game, grouped by when he says it. Record each one as its own file and name it
with the **File name** shown (any format: mp3, m4a or wav), e.g. `verity-hintTake-2.m4a`, and put it in
`public/assets/sounds/`: the game plays it with that line's bubble, and Verity shows his talking face while it
plays. Leave a little silence at each end; it gets trimmed. Lines marked 🎙️ have a voice.

He doesn't say every line every time: big moments (hints, queens, meals, the mutation, the end of the game)
always get a line, everyday ones (captures, checks, castling) only sometimes, so he isn't annoying.

The source of truth is `src/mods/verity/lines.ts`; a test checks this sheet lists every line.

## Friendly Verity ("Verity helps me", days 1–3)

**Game start.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-greeting-1` | Hello, I’m Verity, your personal helper friend. Ask me anything, I know everything. | 🎙️ |

**Hint arrow on a quiet move.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-hintQuiet-1` | Trust me on this one. | 🎙️ |
| `verity-hintQuiet-2` | Look here. | 🎙️ |
| `verity-hintQuiet-3` | I know everything. | 🎙️ |
| `verity-hintQuiet-4` | Move this. Don’t ask why. | 🎙️ |
| `verity-hintQuiet-5` | Stockfish won’t see this coming. | 🎙️ |
| `verity-hintQuiet-6` | This one. I just know. | 🎙️ |

**Hint arrow that captures something.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-hintTake-1` | We gotta take this. | 🎙️ |
| `verity-hintTake-2` | Free piece. Take it. | 🎙️ |
| `verity-hintTake-3` | Grab it before Stockfish notices. | 🎙️ |
| `verity-hintTake-4` | That piece looks lonely. Take it. | 🎙️ |
| `verity-hintTake-5` | Take it. You deserve it. | 🎙️ |

**Hint arrow that captures the queen.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-hintQueen-1` | Take the queen. Do it. DO IT. | 🎙️ |
| `verity-hintQueen-2` | Her Majesty is free! | 🎙️ |
| `verity-hintQueen-3` | The queen! Take the queen! | 🎙️ |

**Hint arrow that gives check.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-hintCheck-1` | Check him. He hates that. | 🎙️ |
| `verity-hintCheck-2` | Poke the king. | 🎙️ |
| `verity-hintCheck-3` | Go say hi to the king. | 🎙️ |

**Hint arrow that is checkmate.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-hintMate-1` | This one ends it. Trust me. | 🎙️ |
| `verity-hintMate-2` | Checkmate is right here. I know everything. | 🎙️ |

**The player played the hinted move.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-followedHint-1` | See? I know everything. | 🎙️ |
| `verity-followedHint-2` | Good listener. | 🎙️ |
| `verity-followedHint-3` | That’s my friend. | 🎙️ |
| `verity-followedHint-4` | We make a great team. | 🎙️ |

**The player had a hint and played something else.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-ignoredHint-1` | Okay… ignore me then. | 🎙️ |
| `verity-ignoredHint-2` | I said THERE. Whatever. | 🎙️ |
| `verity-ignoredHint-3` | You’ll regret that. | 🎙️ |
| `verity-ignoredHint-4` | Fine. I’ll remember this. | 🎙️ |

**The player captured a piece.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerCaptures-1` | Nice snack. I mean… nice capture. | 🎙️ |
| `verity-playerCaptures-2` | Ooh, crunchy. | 🎙️ |
| `verity-playerCaptures-3` | Save some for me. | 🎙️ |
| `verity-playerCaptures-4` | That looked tasty. | 🎙️ |

**The player captured Stockfish's queen.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerTakesQueen-1` | THE QUEEN! Can I have her? | 🎙️ |
| `verity-playerTakesQueen-2` | You took the queen. I’m so jealous. | 🎙️ |

**Stockfish captured one of the player's pieces.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerLosesPiece-1` | Hey! That was ours. | 🎙️ |
| `verity-playerLosesPiece-2` | Rude. | 🎙️ |
| `verity-playerLosesPiece-3` | Stockfish is so mean. | 🎙️ |
| `verity-playerLosesPiece-4` | I’ll get him back for that. | 🎙️ |

**Stockfish captured the player's queen.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerLosesQueen-1` | NOT THE QUEEN! | 🎙️ |
| `verity-playerLosesQueen-2` | She was our best friend… | 🎙️ |

**The player gave check.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerChecks-1` | Check! Get him! | 🎙️ |
| `verity-playerChecks-2` | Run, little king, run. | 🎙️ |
| `verity-playerChecks-3` | Ha! He’s scared now. | 🎙️ |

**Stockfish put the player in check.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerChecked-1` | Uh oh. Protect the king! | 🎙️ |
| `verity-playerChecked-2` | Your king is in danger! | 🎙️ |
| `verity-playerChecked-3` | Don’t panic. Okay, panic a little. | 🎙️ |

**The player castled.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerCastles-1` | King’s safe in his little house. | 🎙️ |
| `verity-playerCastles-2` | Castle! Very cozy. | 🎙️ |

**End of day 1 or 2: he eats one of Stockfish's pieces in the centre.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-meal-1` | Yum. | 🎙️ |
| `verity-meal-2` | Snack time. | 🎙️ |
| `verity-meal-3` | Mmm. Don’t worry, it was his. | 🎙️ |
| `verity-meal-4` | Sorry. I was hungry. | 🎙️ |

**Straight after the day-2 meal: the mutation is coming.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-warning-1` | I still feel hungry… | 🎙️ |
| `verity-warning-2` | Something feels… weird. | 🎙️ |
| `verity-warning-3` | Tomorrow I’ll be really hungry. | 🎙️ |

**He mutates (end of day 3).**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-mutate-1` | I’m not your friend anymore. | 🎙️ |
| `verity-mutate-2` | NOW I EAT EVERYTHING. | 🎙️ |
| `verity-mutate-3` | I know everything. And I’m HUNGRY. | 🎙️ |


## Monster Verity (after the mutation, and all of "Verity is hungry")

**"Verity is hungry" game start.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-monsterStart-1` | I’m hungry. | 🎙️ |
| `verity-monsterStart-2` | Everything on this board is food. | 🎙️ |
| `verity-monsterStart-3` | Hello. I eat everything. | 🎙️ |

**He eats one of the player's pieces.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-eatsYours-1` | Yours tasted better. | 🎙️ |
| `verity-eatsYours-2` | Delicious. | 🎙️ |
| `verity-eatsYours-3` | Mine now. | 🎙️ |
| `verity-eatsYours-4` | Crunch. | 🎙️ |

**He eats one of Stockfish's pieces.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-eatsStockfish-1` | Stockfish tastes like fish. | 🎙️ |
| `verity-eatsStockfish-2` | Can’t see me, can you? | 🎙️ |
| `verity-eatsStockfish-3` | Nobody is safe. | 🎙️ |

**He eats a queen (either side's).**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-eatsQueen-1` | Royal dinner. | 🎙️ |
| `verity-eatsQueen-2` | Queens are my favourite. | 🎙️ |

**Sometimes, as he takes a step.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-stalk-1` | I’m coming. | 🎙️ |
| `verity-stalk-2` | Run. | 🎙️ |
| `verity-stalk-3` | I can smell your pieces. | 🎙️ |
| `verity-stalk-4` | Closer… | 🎙️ |


## Game over

**The player won.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerWins-1` | Told you. I know everything. | 🎙️ |
| `verity-playerWins-2` | We did it! Mostly me. | 🎙️ |

**The player lost to Stockfish.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerLoses-1` | That’s… not what I meant to happen. | 🎙️ |
| `verity-playerLoses-2` | Stockfish cheated. Probably. | 🎙️ |

**The player won while he's a monster.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerWinsMonster-1` | You got lucky. | 🎙️ |
| `verity-playerWinsMonster-2` | Fine. I’m still hungry. | 🎙️ |

**The player lost to Stockfish while he's a monster.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-playerLosesMonster-1` | Now I eat what’s left. | 🎙️ |
| `verity-playerLosesMonster-2` | Stockfish stole my dinner. | 🎙️ |

**He ate the player's king.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-ateYourKing-1` | Your king was delicious. | 🎙️ |
| `verity-ateYourKing-2` | Checkmate is for amateurs. I EAT kings. | 🎙️ |

**He ate Stockfish's king, so the player won.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-ateStockfishKing-1` | Stockfish’s king. Crunchy. | 🎙️ |
| `verity-ateStockfishKing-2` | You’re welcome. | 🎙️ |

**A draw of any kind.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-draw-1` | A draw? Boring. | 🎙️ |
| `verity-draw-2` | Nobody wins. Except me. | 🎙️ |

**The player resigned while he's friendly.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-resignFriendly-1` | Quitter. I still like you though. | 🎙️ |

**The player resigned while he's a monster.**

| File name | Line | Has voice |
|---|---|:-:|
| `verity-resignMonster-1` | Giving up? More food for me. | 🎙️ |
