// Headless Verity simulation: a random-but-legal player vs Stockfish 19 (fast movetime), both modes.
//   npm run sim:verity                         # 50 games per mode
//   npm run sim:verity -- --games 20 --movetime 50 --concurrency 4 --seed 7
// Asserts: no crashes, no illegal move, no invalid position ever sent to the engine, every game ends.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { seededRng } from '../src/core/random';
import type { BotConfig, Color, EngineLike, EndReason } from '../src/core/types';
import { EngineService } from '../src/engine/EngineService';
import { validateFen } from '../src/engine/fenValidate';
import { nodeTransport } from '../src/engine/nodeTransport';
import { verityMod } from '../src/mods/verity';
import { STOCKFISH_BOT, findHint } from '../src/mods/verity/bot';
import { legalMoves, type VerityMode, type VerityState } from '../src/mods/verity/rules';

const MAX_PLIES = 1000;
const MODES: VerityMode[] = ['helps', 'hungry'];

interface Job {
  id: number;
  mode: VerityMode;
  player: Color;
  seed: number;
  movetime: number;
}
interface GameResult {
  job: Job;
  winner: 'player' | 'stockfish' | null;
  reason: EndReason | 'unfinished';
  plies: number;
  searches: number;
  hints: number;
  errors: string[];
  engineFailures: number;
}

function arg(name: string, def: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
}

// ---------------------------------------------------------------- child: plays games
async function child() {
  let failures = 0;
  const log = (m: string) => (failures++, console.error(`[engine] ${m}`));
  const stockfish = new EngineService(nodeTransport, { log });
  await stockfish.start();
  process.on('message', async (job: Job | 'exit') => {
    if (job === 'exit') {
      stockfish.terminate();
      process.exit(0);
    }
    failures = 0;
    await stockfish.newGame();
    const res = await playGame(stockfish, job);
    process.send!({ ...res, engineFailures: failures + res.engineFailures });
  });
  process.send!('ready');
}

async function playGame(stockfish: EngineService, job: Job): Promise<GameResult> {
  const rng = seededRng(job.seed);
  const errors: string[] = [];
  let searches = 0;
  let hints = 0;
  let invalidFens = 0;
  // Every position goes through our own validator before it reaches Stockfish.
  const engine: EngineLike = {
    search(req) {
      searches++;
      const v = validateFen(req.fen);
      if (!v.ok) {
        invalidFens++;
        errors.push(`invalid FEN sent to the engine (${v.error}): ${req.fen}`);
      }
      return stockfish.search(req);
    },
  };
  const bot: BotConfig = { ...STOCKFISH_BOT, brain: { ...STOCKFISH_BOT.brain, movetime: job.movetime } as BotConfig['brain'] };
  let state: VerityState = verityMod.initialState({ mode: job.mode, playerColor: job.player });
  let plies = 0;
  const done = (winner: Color | null, reason: GameResult['reason']): GameResult => ({
    job,
    winner: winner === null ? null : winner === job.player ? 'player' : 'stockfish',
    reason,
    plies,
    searches,
    hints,
    errors,
    engineFailures: invalidFens,
  });
  try {
    while (plies < MAX_PLIES) {
      const o = verityMod.outcome(state);
      if (o) return done(o.winner, o.reason);
      let move;
      if (verityMod.sideToMove(state) === job.player) {
        if (await findHint(state, engine, job.movetime)) hints++;
        const moves = legalMoves(state);
        move = moves[Math.floor(rng() * moves.length)];
      } else move = await verityMod.chooseBotMove(state, { stockfish: engine }, bot, { rng });
      try {
        state = verityMod.applyMove(state, move).state; // the referee throws on illegal moves
      } catch (e) {
        errors.push(`${(e as Error).message} in ${state.fen} (Verity ${state.verity})`);
        break;
      }
      plies++;
    }
    if (!errors.length) errors.push(`game did not end within ${MAX_PLIES} plies`);
  } catch (e) {
    errors.push(`crash: ${(e as Error).stack ?? e}`);
  }
  return done(null, 'unfinished');
}

// ---------------------------------------------------------------- parent: schedules & reports
async function parent() {
  const games = arg('games', 50);
  const concurrency = arg('concurrency', Math.max(1, availableParallelism() - 1));
  const movetime = arg('movetime', 30);
  const seed = arg('seed', 1);
  const rng = seededRng(seed);
  const jobs: Job[] = [];
  for (const mode of MODES)
    for (let i = 0; i < games; i++) jobs.push({ id: jobs.length, mode, player: 'w', seed: Math.floor(rng() * 2 ** 31), movetime });
  console.log(`Simulating ${jobs.length} Verity games (${games} per mode): random player vs Stockfish 19 at ${movetime} ms/move, ${concurrency} workers…`);

  const results: GameResult[] = [];
  const t0 = Date.now();
  let next = 0;
  const script = fileURLToPath(import.meta.url);
  await Promise.all(
    Array.from({ length: Math.min(concurrency, jobs.length) }, () => {
      return new Promise<void>((resolve, reject) => {
        const cp = fork(script, ['--child'], { execArgv: ['--import', 'tsx'] });
        const feed = () => {
          if (next < jobs.length) cp.send(jobs[next++]);
          else {
            cp.send('exit');
            resolve();
          }
        };
        cp.on('message', (m: GameResult | 'ready') => {
          if (m !== 'ready') {
            results.push(m);
            if (results.length % 10 === 0) process.stdout.write(`  ${results.length}/${jobs.length} games\n`);
          }
          feed();
        });
        cp.on('exit', (code) => code && reject(new Error(`worker exited with ${code}`)));
      });
    }),
  );
  report(results, (Date.now() - t0) / 1000);
}

function report(results: GameResult[], secs: number) {
  let failed = false;
  const title: Record<VerityMode, string> = { helps: 'Mode A: Verity helps me', hungry: 'Mode B: Verity is hungry' };
  for (const mode of MODES) {
    const rs = results.filter((r) => r.job.mode === mode);
    const n = rs.length;
    const pct = (x: number) => `${((100 * x) / n).toFixed(0)}%`;
    const player = rs.filter((r) => r.winner === 'player').length;
    const sf = rs.filter((r) => r.winner === 'stockfish').length;
    const draws = rs.filter((r) => r.winner === null && r.reason !== 'unfinished').length;
    const reasons: Record<string, number> = {};
    for (const r of rs) {
      const who = r.winner === null ? '' : r.winner === 'player' ? ' (player won)' : ' (Stockfish won)';
      reasons[r.reason + who] = (reasons[r.reason + who] ?? 0) + 1;
    }
    console.log(`\n${title[mode]}  (${n} games)`);
    console.log(`  random player wins: ${player} (${pct(player)})   Stockfish wins: ${sf} (${pct(sf)})   draws: ${draws} (${pct(draws)})`);
    console.log(`  avg length: ${(rs.reduce((s, r) => s + r.plies, 0) / n / 2).toFixed(1)} full moves`);
    console.log(`  engine searches: ${rs.reduce((s, r) => s + r.searches, 0)}, hints shown: ${rs.reduce((s, r) => s + r.hints, 0)}`);
    console.log('  end reasons:');
    for (const [k, v] of Object.entries(reasons).sort((a, b) => b[1] - a[1])) console.log(`    ${k}: ${v}`);
    const engineFails = rs.reduce((s, r) => s + r.engineFailures, 0);
    if (engineFails) console.log(`  engine problems (invalid FENs, timeouts, restarts): ${engineFails}`);
    if (engineFails) failed = true;
    for (const r of rs)
      for (const e of r.errors) {
        failed = true;
        console.log(`  ERROR game ${r.job.id}: ${e}`);
      }
  }
  console.log(`\n${results.length} games in ${secs.toFixed(0)} s.`);
  console.log(failed ? 'FAILED: see errors above.' : 'PASS: no crashes, no illegal moves, no invalid engine positions, every game ended.');
  process.exit(failed ? 1 : 0);
}

if (process.argv.includes('--child')) void child();
else void parent();
