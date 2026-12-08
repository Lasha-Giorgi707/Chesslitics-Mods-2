// Everything Verity says, grouped by the moment he says it. useVerityGame picks a line from the right pool
// (never the same line twice in a row) and shows it in his speech bubble.
//
// Every line has an id: the pool name and its number, e.g. "hintTake-2". Its recorded voice is
// public/assets/sounds/verity-<id>.<ext> (e.g. verity-hintTake-2.m4a): dropping the file in is all it takes.
// While it plays, Verity shows his talking face. Lines without a file just show the bubble. VERITY_LINES.md is
// the recording sheet; keep it in step with this file.

export const LINES = {
  // ---- Friendly Verity ("Verity helps me", days 1–3)
  /** Game start. */
  greeting: ['Hello, I’m Verity, your personal helper friend. Ask me anything, I know everything.'],
  /** Hint arrow on a quiet move. */
  hintQuiet: [
    'Trust me on this one.',
    'Look here.',
    'I know everything.',
    'Move this. Don’t ask why.',
    'Stockfish won’t see this coming.',
    'This one. I just know.',
  ],
  /** Hint arrow that captures something. */
  hintTake: [
    'We gotta take this.',
    'Free piece. Take it.',
    'Grab it before Stockfish notices.',
    'That piece looks lonely. Take it.',
    'Take it. You deserve it.',
  ],
  /** Hint arrow that captures the queen. */
  hintQueen: ['Take the queen. Do it. DO IT.', 'Her Majesty is free!', 'The queen! Take the queen!'],
  /** Hint arrow that gives check. */
  hintCheck: ['Check him. He hates that.', 'Poke the king.', 'Go say hi to the king.'],
  /** Hint arrow that is checkmate. */
  hintMate: ['This one ends it. Trust me.', 'Checkmate is right here. I know everything.'],
  /** The player played the hinted move. */
  followedHint: ['See? I know everything.', 'Good listener.', 'That’s my friend.', 'We make a great team.'],
  /** The player had a hint and played something else. */
  ignoredHint: ['Okay… ignore me then.', 'I said THERE. Whatever.', 'You’ll regret that.', 'Fine. I’ll remember this.'],
  /** The player captured a piece. */
  playerCaptures: ['Nice snack. I mean… nice capture.', 'Ooh, crunchy.', 'Save some for me.', 'That looked tasty.'],
  /** The player captured Stockfish's queen. */
  playerTakesQueen: ['THE QUEEN! Can I have her?', 'You took the queen. I’m so jealous.'],
  /** Stockfish captured one of the player's pieces. */
  playerLosesPiece: ['Hey! That was ours.', 'Rude.', 'Stockfish is so mean.', 'I’ll get him back for that.'],
  /** Stockfish captured the player's queen. */
  playerLosesQueen: ['NOT THE QUEEN!', 'She was our best friend…'],
  /** The player gave check. */
  playerChecks: ['Check! Get him!', 'Run, little king, run.', 'Ha! He’s scared now.'],
  /** Stockfish put the player in check. */
  playerChecked: ['Uh oh. Protect the king!', 'Your king is in danger!', 'Don’t panic. Okay, panic a little.'],
  /** The player castled. */
  playerCastles: ['King’s safe in his little house.', 'Castle! Very cozy.'],
  /** End of day 1 or 2: he eats one of Stockfish's pieces in the centre. */
  meal: ['Yum.', 'Snack time.', 'Mmm. Don’t worry, it was his.', 'Sorry. I was hungry.'],
  /** Straight after the day-2 meal: the mutation is coming. */
  warning: ['I still feel hungry…', 'Something feels… weird.', 'Tomorrow I’ll be really hungry.'],
  /** He mutates (end of day 3). */
  mutate: ['I’m not your friend anymore.', 'NOW I EAT EVERYTHING.', 'I know everything. And I’m HUNGRY.'],

  // ---- Monster Verity (after the mutation, and all of "Verity is hungry")
  /** "Verity is hungry" game start. */
  monsterStart: ['I’m hungry.', 'Everything on this board is food.', 'Hello. I eat everything.'],
  /** He eats one of the player's pieces. */
  eatsYours: ['Yours tasted better.', 'Delicious.', 'Mine now.', 'Crunch.'],
  /** He eats one of Stockfish's pieces. */
  eatsStockfish: ['Stockfish tastes like fish.', 'Can’t see me, can you?', 'Nobody is safe.'],
  /** He eats a queen (either side's). */
  eatsQueen: ['Royal dinner.', 'Queens are my favourite.'],
  /** Sometimes, as he takes a step. */
  stalk: ['I’m coming.', 'Run.', 'I can smell your pieces.', 'Closer…'],

  // ---- Game over
  /** The player won. */
  playerWins: ['Told you. I know everything.', 'We did it! Mostly me.'],
  /** The player lost to Stockfish. */
  playerLoses: ['That’s… not what I meant to happen.', 'Stockfish cheated. Probably.'],
  /** The player won while he's a monster. */
  playerWinsMonster: ['You got lucky.', 'Fine. I’m still hungry.'],
  /** The player lost to Stockfish while he's a monster. */
  playerLosesMonster: ['Now I eat what’s left.', 'Stockfish stole my dinner.'],
  /** He ate the player's king. */
  ateYourKing: ['Your king was delicious.', 'Checkmate is for amateurs. I EAT kings.'],
  /** He ate Stockfish's king, so the player won. */
  ateStockfishKing: ['Stockfish’s king. Crunchy.', 'You’re welcome.'],
  /** A draw of any kind. */
  draw: ['A draw? Boring.', 'Nobody wins. Except me.'],
  /** The player resigned while he's friendly. */
  resignFriendly: ['Quitter. I still like you though.'],
  /** The player resigned while he's a monster. */
  resignMonster: ['Giving up? More food for me.'],
} as const satisfies Record<string, readonly string[]>;

export type Pool = keyof typeof LINES;

export const lineId = (pool: Pool, i: number) => `${pool}-${i + 1}`;

/** Lines whose voice file has an older name than verity-<id> (cut from the original YouTube clip). */
export const VOICES: Partial<Record<string, string>> = {
  'greeting-1': 'verity-hello',
  'hintQuiet-3': 'verity-know-everything',
};

/** The sound file (name without extension) for a line's voice. */
export const voiceName = (id: string): string => VOICES[id] ?? `verity-${id}`;

/** Picks a line from a pool, never the same one as last time from that pool. */
export function makePicker(rand: () => number = Math.random) {
  const last = new Map<Pool, number>();
  return (pool: Pool): { id: string; text: string } => {
    const lines = LINES[pool];
    let i = Math.floor(rand() * lines.length);
    if (lines.length > 1 && i === last.get(pool)) i = (i + 1) % lines.length;
    last.set(pool, i);
    return { id: lineId(pool, i), text: lines[i] };
  };
}
