import type { PvLine } from '../core/types';

export const MATE_SCORE = 100000;

/** Mate in `m` moves (UCI, from the side to move) → ±(100000 − plies). */
export function mateToCp(m: number): number {
  if (m > 0) return MATE_SCORE - (2 * m - 1);
  if (m < 0) return -(MATE_SCORE - 2 * -m);
  return -MATE_SCORE; // "mate 0": side to move is already mated
}

/**
 * Parses `info ... multipv k ... score cp X | score mate Y ... pv ...`.
 * Returns null for lines without a PV or with a lower/upper bound score.
 */
export function parseInfo(line: string): PvLine | null {
  if (!line.startsWith('info ')) return null;
  const t = line.trim().split(/\s+/);
  let depth = 0;
  let multipv = 1;
  let score: number | null = null;
  let pv: string[] = [];
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case 'depth':
        depth = Number(t[++i]);
        break;
      case 'multipv':
        multipv = Number(t[++i]);
        break;
      case 'score': {
        const kind = t[++i];
        const v = Number(t[++i]);
        score = kind === 'mate' ? mateToCp(v) : v;
        break;
      }
      case 'lowerbound':
      case 'upperbound':
        return null;
      case 'pv':
        pv = t.slice(i + 1);
        i = t.length;
        break;
    }
  }
  if (score === null || pv.length === 0 || !Number.isFinite(score)) return null;
  return { depth, multipv, score, pv };
}

export function parseBestmove(line: string): string | null {
  const m = /^bestmove\s+(\S+)/.exec(line.trim());
  return m ? m[1] : null;
}

export function parseIdName(line: string): string | null {
  const m = /^id name\s+(.+)$/.exec(line.trim());
  return m ? m[1] : null;
}
