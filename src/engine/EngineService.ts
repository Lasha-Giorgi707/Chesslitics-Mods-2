// One Stockfish worker, one search at a time, every FEN validated, with a watchdog.
import type { EngineLike, PvLine, SearchRequest, SearchResult } from '../core/types';
import { validateFen } from './fenValidate';
import { parseBestmove, parseIdName, parseInfo } from './uci';

/** Abstracts a Web Worker (browser) or the npm engine (Node, for tests and the sim). */
export interface EngineTransport {
  send(cmd: string): void;
  onLine(cb: (line: string) => void): void;
  terminate(): void;
}
export type TransportFactory = () => EngineTransport;

export class EngineVersionError extends Error {}

export interface EngineServiceOptions {
  /** Watchdog: max time for a search to return `bestmove`. */
  timeoutMs?: number;
  /** Max time for `uciok` / `readyok`. */
  handshakeTimeoutMs?: number;
  log?: (msg: string) => void;
}

const REQUIRED_VERSION = /^Stockfish 19\b/;

export class EngineService implements EngineLike {
  restarts = 0;
  private t: EngineTransport | null = null;
  private listener: ((line: string) => void) | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private options = new Map<string, string>();
  private readonly timeoutMs: number;
  private readonly handshakeMs: number;
  private readonly log: (m: string) => void;

  constructor(
    private readonly factory: TransportFactory,
    opts: EngineServiceOptions = {},
  ) {
    this.timeoutMs = opts.timeoutMs ?? 8000;
    this.handshakeMs = opts.handshakeTimeoutMs ?? 10000;
    this.log = opts.log ?? ((m) => console.warn(`[engine] ${m}`));
  }

  /** Boots the engine and verifies it is Stockfish 19. Rejects with EngineVersionError otherwise. */
  start(): Promise<string> {
    return this.enqueue(() => this.boot());
  }

  newGame(): Promise<void> {
    return this.enqueue(async () => {
      await this.ensure();
      this.t!.send('ucinewgame');
      await this.ready();
    });
  }

  search(req: SearchRequest): Promise<SearchResult> {
    return this.enqueue(() => this.doSearch(req));
  }

  terminate(): void {
    this.t?.terminate();
    this.t = null;
    this.listener = null;
  }

  // ---------------------------------------------------------------------------

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async boot(): Promise<string> {
    this.terminate();
    this.options.clear();
    const t = this.factory();
    this.t = t;
    t.onLine((line) => this.listener?.(line));
    let name = '';
    t.send('uci');
    await this.waitFor((l) => {
      const n = parseIdName(l);
      if (n) name = n;
      return l.trim() === 'uciok';
    }, this.handshakeMs);
    if (!REQUIRED_VERSION.test(name)) {
      this.terminate();
      throw new EngineVersionError(`Expected Stockfish 19, engine reports "${name || 'unknown'}"`);
    }
    await this.ready();
    return name;
  }

  private async ensure(): Promise<void> {
    if (!this.t) await this.boot();
  }

  private async ready(): Promise<void> {
    this.t!.send('isready');
    await this.waitFor((l) => l.trim() === 'readyok', this.handshakeMs);
  }

  /** Sends `setoption` only when the value changed. Returns whether anything was sent. */
  private setOption(name: string, value: string | number | boolean): boolean {
    const v = String(value);
    if (this.options.get(name) === v) return false;
    this.t!.send(`setoption name ${name} value ${v}`);
    this.options.set(name, v);
    return true;
  }

  private waitFor(match: (line: string) => boolean, ms: number, onOther?: (line: string) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.listener = null;
        reject(new Error('timeout'));
      }, ms);
      this.listener = (line) => {
        if (match(line)) {
          clearTimeout(timer);
          this.listener = null;
          resolve(line);
        } else onOther?.(line);
      };
    });
  }

  private async doSearch(req: SearchRequest): Promise<SearchResult> {
    const check = validateFen(req.fen);
    if (!check.ok) {
      this.log(`refusing invalid FEN (${check.error}): ${req.fen}`);
      return { ok: false, reason: 'invalid-fen', detail: check.error };
    }
    try {
      await this.ensure();
      let changed = this.setOption('MultiPV', Math.max(1, req.multiPv));
      changed = this.setOption('UCI_LimitStrength', !!req.limitStrength) || changed;
      if (req.limitStrength) changed = this.setOption('UCI_Elo', req.limitStrength.elo) || changed;
      if (changed) await this.ready(); // only sync when options were actually sent

    } catch (e) {
      this.log(`handshake failed (${(e as Error).message}); restarting`);
      await this.restart();
      return { ok: false, reason: 'error', detail: 'handshake' };
    }

    const lines = new Map<number, PvLine>();
    const t = this.t!;
    t.send(`position fen ${req.fen}`);
    let go = 'go';
    if (req.depth) go += ` depth ${req.depth}`;
    if (req.movetime) go += ` movetime ${req.movetime}`;
    if (!req.depth && !req.movetime) go += ' depth 10';
    if (req.searchMoves?.length) go += ` searchmoves ${req.searchMoves.join(' ')}`;

    const done = this.waitFor(
      (l) => l.startsWith('bestmove'),
      this.timeoutMs,
      (l) => {
        const info = parseInfo(l);
        if (info) lines.set(info.multipv, info);
      },
    );
    t.send(go);
    let bestLine: string;
    try {
      bestLine = await done;
    } catch {
      this.log(`watchdog: no bestmove after ${this.timeoutMs} ms; restarting engine`);
      await this.restart();
      return { ok: false, reason: 'timeout' };
    }
    const bestmove = parseBestmove(bestLine);
    if (!bestmove || bestmove === '(none)' || bestmove === '0000') return { ok: false, reason: 'error', detail: bestLine };
    return { ok: true, bestmove, lines: [...lines.values()].sort((a, b) => a.multipv - b.multipv) };
  }

  private async restart(): Promise<void> {
    this.restarts++;
    try {
      await this.boot();
    } catch (e) {
      // Leave it shut down; the next search will try to boot again.
      this.log(`restart failed: ${(e as Error).message}`);
      this.terminate();
    }
  }
}
