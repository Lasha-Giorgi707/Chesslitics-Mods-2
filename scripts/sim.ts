// Headless bot-vs-bot simulation.
//   npm run sim                         # 50 games per pairing
//   npm run sim -- --games 20 --concurrency 4 --seed 7
//   npm run sim -- --legacy --king-movetime 150   # the previous Stockfish-based bots, for comparison
// Asserts: no crashes, no illegal/unaffordable move is ever played, every game ends.
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomColor, seededRng } from '../src/core/random';
import type { BotConfig, BotEngines, EndReason } from '../src/core/types';
import { EngineService } from '../src/engine/EngineService';
import { MaiaService } from '../src/engine/maia/MaiaService';
import { createNodeRunner } from '../src/engine/maia/nodeRunner';
import { nodeTransport } from '../src/engine/nodeTransport';
import { inflationMod } from '../src/mods/inflation';
import { LEGACY_STOCKFISH_BRAINS, botById } from '../src/mods/inflation/bots';
import type { InflationState } from '../src/mods/inflation/rules';

const MAX_PLIES = 2000;

interface Job {
  id: number;
  pairing: string;
  white: string;
  black: string;
  seed: number;
  kingMovetime: number;
  legacy: boolean;
}
interface GameResult {
  job: Job;
  winner: string | null; // bot id
  reason: EndReason | 'unfinished';
  plies: number;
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
  const maia = new MaiaService(await createNodeRunner(), { log });
  let stockfish: EngineService | null = null;
  process.on('message', async (job: Job | 'exit') => {
    if (job === 'exit') {
      maia.dispose();
      stockfish?.terminate();
      process.exit(0);
    }
    if (job.legacy && !stockfish) {
      stockfish = new EngineService(nodeTransport, { log });
      await stockfish.start();
    }
    failures = 0;
    if (stockfish) await stockfish.newGame();
    const engines: BotEngines = { maia, stockfish: stockfish ?? undefined };
    const res: GameResult = { ...(await playGame(engines, job)), engineFailures: failures };
    process.send!(res);
  });
  process.send!('ready');
}

function simBot(id: string, job: Job): BotConfig {
  const b = botById(id);
  if (!job.legacy) return b;
  const brain = LEGACY_STOCKFISH_BRAINS[id];
  return { ...b, brain: brain.movetime ? { ...brain, movetime: job.kingMovetime } : brain };
}

async function playGame(engines: BotEngines, job: Job): Promise<Omit<GameResult, 'engineFailures'>> {
  const rng = seededRng(job.seed);
  const bots = { w: simBot(job.white, job), b: simBot(job.black, job) };
  const errors: string[] = [];
  let state: InflationState = inflationMod.initialState({ white: bots.w.startingCoins, black: bots.b.startingCoins });
  let plies = 0;
  try {
    while (plies < MAX_PLIES) {
      const o = inflationMod.outcome(state);
      if (o) return { job, winner: o.winner ? bots[o.winner].id : null, reason: o.reason, plies, errors };
      const side = inflationMod.sideToMove(state);
      const move = await inflationMod.chooseBotMove(state, engines, bots[side], { rng });
      try {
        state = inflationMod.applyMove(state, move).state; // the referee throws on illegal/unaffordable moves
      } catch (e) {
        errors.push(`${(e as Error).message} in ${state.fen}`);
        break;
      }
      plies++;
    }
    if (!errors.length) errors.push(`game did not end within ${MAX_PLIES} plies`);
  } catch (e) {
    errors.push(`crash: ${(e as Error).stack ?? e}`);
  }
  return { job, winner: null, reason: 'unfinished', plies, errors };
}

// ---------------------------------------------------------------- parent: schedules & reports
async function parent() {
  const games = arg('games', 50);
  const concurrency = arg('concurrency', Math.max(1, availableParallelism() - 1));
  const kingMovetime = arg('king-movetime', 150);
  const seed = arg('seed', 1);
  const legacy = process.argv.includes('--legacy');
  const pairings: [string, string][] = [
    ['debtin', 'earntin'],
    ['earntin', 'king-inflatin'],
    ['debtin', 'king-inflatin'],
  ];
  const rng = seededRng(seed);
  const jobs: Job[] = [];
  for (const [a, b] of pairings)
    for (let i = 0; i < games; i++) {
      const aWhite = randomColor(rng) === 'w';
      jobs.push({ id: jobs.length, pairing: `${a} vs ${b}`, white: aWhite ? a : b, black: aWhite ? b : a, seed: Math.floor(rng() * 2 ** 31), kingMovetime, legacy });
    }
  console.log(
    `Simulating ${jobs.length} games (${games} per pairing) on ${concurrency} workers with ${legacy ? `the legacy Stockfish bots (King Inflatin ${kingMovetime} ms/move)` : 'Maia-3 bots'}…`,
  );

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

  report(results, pairings, (Date.now() - t0) / 1000);
}

function report(results: GameResult[], pairings: [string, string][], secs: number) {
  const name = (id: string) => botById(id).name;
  let failed = false;
  for (const [a, b] of pairings) {
    const rs = results.filter((r) => r.job.pairing === `${a} vs ${b}`);
    const winsA = rs.filter((r) => r.winner === a).length;
    const winsB = rs.filter((r) => r.winner === b).length;
    const draws = rs.filter((r) => r.winner === null && r.reason !== 'unfinished').length;
    const avgFull = rs.reduce((s, r) => s + r.plies, 0) / rs.length / 2;
    const reasons: Record<string, number> = {};
    for (const r of rs) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
    const pct = (x: number) => `${((100 * x) / rs.length).toFixed(0)}%`;
    console.log(`\n${name(a)} vs ${name(b)}  (${rs.length} games)`);
    console.log(`  ${name(a)} wins: ${winsA} (${pct(winsA)})   ${name(b)} wins: ${winsB} (${pct(winsB)})   draws: ${draws} (${pct(draws)})`);
    console.log(`  avg length: ${avgFull.toFixed(1)} full moves`);
    console.log(`  end reasons: ${Object.entries(reasons).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    const engineFails = rs.reduce((s, r) => s + r.engineFailures, 0);
    if (engineFails) console.log(`  engine fallbacks/restarts: ${engineFails}`);
    for (const r of rs)
      for (const e of r.errors) {
        failed = true;
        console.log(`  ERROR game ${r.job.id}: ${e}`);
      }
  }
  console.log(`\n${results.length} games in ${secs.toFixed(0)} s.`);
  console.log(failed ? 'FAILED: see errors above.' : 'PASS: no crashes, no illegal or unaffordable moves, every game ended.');
  process.exit(failed ? 1 : 0);
}

if (process.argv.includes('--child')) void child();
else void parent();
