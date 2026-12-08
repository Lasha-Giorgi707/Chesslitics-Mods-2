// Headless No Nut November simulation: a random-but-legal White (who moves Gigachad often) vs Goontin
// on the real Maia-2 model (same ONNX file and runtime as the browser, run in Node).
//   npm run sim:nnn                          # 50 games
//   npm run sim:nnn -- --games 20 --seed 7 --giga 0.5
// Asserts: no crashes, no illegal move, Maia never fell back, every game ends.
import { seededRng } from '../src/core/random';
import type { EndReason } from '../src/core/types';
import { MaiaService } from '../src/engine/maia/MaiaService';
import { createNodeRunner } from '../src/engine/maia/nodeRunner';
import { pickGoontinMove } from '../src/mods/nnn/bot';
import { sqName, uciOf } from '../src/mods/nnn/engine';
import { applyMove, initialState, legalMoves, outcome } from '../src/mods/nnn/rules';

const MAX_PLIES = 2000;
const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
};
const games = arg('games', 50);
const seed = arg('seed', 1);
/** Chance that White moves Gigachad when he has a legal move. */
const gigaBias = arg('giga', 0.5);

interface Result {
  winner: 'w' | 'b' | null;
  reason: EndReason | 'unfinished';
  plies: number;
  fumbles: number;
  decemberFumbles: number;
  maiaMoves: number;
  mateInOne: number;
  hangs: number;
  blunders: number;
  fallbacks: number;
  errors: string[];
}

async function main() {
  const maiaErrors: string[] = [];
  const maia = new MaiaService(await createNodeRunner(), { log: (m) => maiaErrors.push(m) });
  const rng = seededRng(seed);
  const results: Result[] = [];
  const t0 = Date.now();
  console.log(`Simulating ${games} games: random White (Gigachad bias ${gigaBias}) vs Goontin (Maia-2)…`);

  for (let g = 0; g < games; g++) {
    let s = initialState();
    const r: Result = { winner: null, reason: 'unfinished', plies: 0, fumbles: 0, decemberFumbles: 0, maiaMoves: 0, mateInOne: 0, hangs: 0, blunders: 0, fallbacks: 0, errors: [] };
    try {
      for (; r.plies < MAX_PLIES; r.plies++) {
        const o = outcome(s);
        if (o) {
          r.winner = o.winner;
          r.reason = o.reason;
          break;
        }
        const legal = legalMoves(s);
        let move;
        if (s.pos.turn === 'w') {
          const giga = legal.filter((m) => m.piece === 'g');
          const pool = giga.length && rng() < gigaBias ? giga : legal;
          move = pool[Math.floor(rng() * pool.length)];
        } else {
          const pick = await pickGoontinMove(s, maia, rng);
          move = pick.move;
          if (pick.how === 'maia') r.maiaMoves++;
          else if (pick.how === 'mate-in-1') r.mateInOne++;
          else if (pick.how === 'hang-queen') r.hangs++;
          else if (pick.how === 'blunder') r.blunders++;
          else r.fallbacks++;
        }
        if (!legal.some((m) => uciOf(m) === uciOf(move))) {
          r.errors.push(`illegal move ${uciOf(move)} at ply ${r.plies}`);
          break;
        }
        const req = { from: sqName(move.from), to: sqName(move.to), promotion: move.promotion };
        const fullmove = s.pos.fullmove;
        const { state, events } = applyMove(s, req);
        for (const e of events)
          if (e.type === 'fumble') {
            r.fumbles++;
            if (fullmove >= 16) r.decemberFumbles++;
          }
        s = state;
      }
    } catch (e) {
      r.errors.push(`crash: ${(e as Error).message}`);
    }
    results.push(r);
    if ((g + 1) % 10 === 0) console.log(`  ${g + 1}/${games} games`);
  }
  maia.dispose();

  // ---------------------------------------------------------------------------------------- report
  const count = <K extends string>(xs: K[]) => xs.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {} as Record<string, number>);
  const sum = (f: (r: Result) => number) => results.reduce((a, r) => a + f(r), 0);
  const wins = count(results.map((r) => (r.winner === 'w' ? 'White (random)' : r.winner === 'b' ? 'Goontin' : 'draw')));
  console.log(`\n${games} games in ${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(`  results: ${Object.entries(wins).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  console.log(`  end reasons: ${Object.entries(count(results.map((r) => r.reason))).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  console.log(`  avg length: ${(sum((r) => r.plies) / games / 2).toFixed(1)} full moves`);
  console.log(`  fumbles per game: ${results.map((r) => r.fumbles).join(' ')}`);
  console.log(`  fumbles: avg ${(sum((r) => r.fumbles) / games).toFixed(1)}/game, ${sum((r) => r.decemberFumbles)} of ${sum((r) => r.fumbles)} in December (radius 2)`);
  console.log(`  Goontin moves: ${sum((r) => r.maiaMoves)} Maia, ${sum((r) => r.mateInOne)} mate-in-1 rule, ${sum((r) => r.hangs)} queens walked into fumbles, ${sum((r) => r.blunders)} random blunders, ${sum((r) => r.fallbacks)} fallback`);

  const problems = [
    ...results.flatMap((r, i) => r.errors.map((e) => `game ${i + 1}: ${e}`)),
    ...results.flatMap((r, i) => (r.reason === 'unfinished' ? [`game ${i + 1}: did not end in ${MAX_PLIES} plies`] : [])),
    ...results.flatMap((r, i) => (r.fallbacks ? [`game ${i + 1}: ${r.fallbacks} fallback moves (Maia failed)`] : [])),
    ...maiaErrors.map((e) => `maia: ${e}`),
  ];
  if (problems.length) {
    console.log(`\nFAIL (${problems.length}):\n  ${problems.slice(0, 20).join('\n  ')}`);
    process.exit(1);
  }
  console.log('\nPASS: no crashes, no illegal moves, Maia answered every time, every game ended.');
}

void main();
