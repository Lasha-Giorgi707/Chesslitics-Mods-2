// Shared types for every mod. Kept deliberately small.

export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
/** What a board square can show: the normal pieces, plus 'g' = Gigachad (No Nut November, moves like a rook). */
export type BoardPieceType = PieceType | 'g';
/** Algebraic square, e.g. "e4". */
export type Square = string;

/** A move as requested by a player or the engine. */
export interface Move {
  from: Square;
  to: Square;
  promotion?: PieceType;
}

/** A fully described, chess-legal move in a specific position. */
export interface DetailedMove extends Move {
  color: Color;
  piece: PieceType;
  captured?: PieceType;
  /** Square of the captured piece (differs from `to` for en passant). */
  captureSquare?: Square;
  castle?: 'k' | 'q';
  enPassant: boolean;
  san: string;
  uci: string;
  /** FEN after the move. */
  after: string;
  /** For castling: the rook's move (it moves for free). */
  rookMove?: { from: Square; to: Square };
}

export type EndReason =
  | 'checkmate'
  | 'bankrupt'
  | 'debtmate'
  | 'stalemate'
  | 'repetition'
  | 'fifty'
  | 'insufficient'
  | 'resigned'
  /** Verity mod: a king was eaten by Verity. */
  | 'eaten'
  /** Verity mod: a king left attacked on the other side's turn was captured. */
  | 'king-captured';

export interface Outcome {
  /** null = draw */
  winner: Color | null;
  reason: EndReason;
}

/**
 * Events drive UI animations and sounds. Amounts are integer tenths of a coin; `balance` is the
 * mover's wallet right after that step, so the UI replays events without re-deriving money rules.
 */
export type GameEvent =
  | { type: 'move'; move: DetailedMove }
  | { type: 'pay'; color: Color; amount: number; balance: number | 'inf' }
  | { type: 'payout'; color: Color; amount: number; square: Square; balance: number | 'inf' }
  | { type: 'inflation'; n: number }
  | { type: 'check'; color: Color };

/** Stockfish + our own weakening (kept for comparison; no bot uses it right now). */
export interface StockfishBrain {
  kind: 'stockfish';
  depth?: number;
  movetime?: number;
  multiPv: number;
  limitStrength?: { elo: number };
  /** centipawns per whole coin of net change */
  moneyWeight: number;
  /** Weighted pick rule. Each band: probability, max centipawn drop from the best adjusted score. */
  pick: { p: number; withinCp: number }[];
  /** Hard floor: never pick a move this many cp worse than best (unless it's the only move). */
  maxDropCp: number;
  /** Always play an immediately winning move if one is affordable. */
  alwaysTakeMateInOne: boolean;
}

/** Maia-2: plays the moves real humans of a given rating play (trained on Lichess blitz games). */
export interface MaiaBrain {
  kind: 'maia';
  /** Rating fed to Maia-2 (Lichess blitz scale). Maia-2 groups ratings: under 1100, 100-point steps, 2000+. */
  elo: number;
  /** Sampling temperature over Maia's move probabilities (1 = human-like variety, 0 = always its top move). */
  temperature: number;
  /** Nucleus sampling: only sample from the most likely moves covering this much probability. */
  topP: number;
}

export interface BotConfig {
  id: string;
  name: string;
  rating: number;
  /** Starting coins in tenths, or 'inf' for an infinite treasury. */
  startingCoins: number | 'inf';
  lore: string;
  avatar: string;
  brain: StockfishBrain | MaiaBrain;
}

/** Minimal engine surface that mods use to pick moves. */
export interface SearchRequest {
  fen: string;
  depth?: number;
  movetime?: number;
  multiPv: number;
  searchMoves?: string[];
  limitStrength?: { elo: number };
}

export interface PvLine {
  multipv: number;
  depth: number;
  /** Centipawns from the side to move; mates converted to ±(100000 − plies). */
  score: number;
  pv: string[];
}

export type SearchResult =
  | { ok: true; bestmove: string; lines: PvLine[] }
  | { ok: false; reason: 'timeout' | 'invalid-fen' | 'error'; detail?: string };

export interface EngineLike {
  search(req: SearchRequest): Promise<SearchResult>;
}

/** Maia's score for every legal move (UCI → logit), or null on failure. */
export interface MaiaLike {
  policy(fen: string, selfElo: number, oppoElo: number): Promise<Map<string, number> | null>;
}

/** Engines available to bots; each bot uses the one its brain needs. */
export interface BotEngines {
  stockfish?: EngineLike;
  maia?: MaiaLike;
}

export interface BotChoiceOptions {
  rng?: () => number;
  /** Minimum total think time in ms (UI uses ~600). 0 for simulations. */
  minThinkMs?: number;
  maxThinkMs?: number;
}

/** `M`: the mod's move type (normal chess mods use DetailedMove; No Nut November has its own engine). */
export interface ModModule<S, InitOpts, E = GameEvent, M = DetailedMove> {
  id: string;
  title: string;
  initialState(opts: InitOpts): S;
  sideToMove(state: S): Color;
  /** Chess-legal AND mod-legal moves for the side to move. */
  legalMoves(state: S): M[];
  applyMove(state: S, move: Move): { state: S; events: E[] };
  outcome(state: S): Outcome | null;
  resign(state: S, color: Color): S;
  toEngineFen(state: S): string;
  chooseBotMove(state: S, engines: BotEngines, bot: BotConfig, opts?: BotChoiceOptions): Promise<Move>;
}
