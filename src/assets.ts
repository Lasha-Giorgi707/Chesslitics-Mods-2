// Swappable assets. `virtual:assets` lists what is actually in public/assets (see vite.config.ts),
// so files can be replaced/added by filename with no code changes. Missing → placeholder.
import manifest from 'virtual:assets';
import type { Color, PieceType } from './core/types';

export const SOUND_NAMES = [
  'move-self',
  'move-opponent',
  'capture-self',
  'capture-opponent',
  'castle-self',
  'castle-opponent',
  'check-self',
  'check-opponent',
  'mate',
  'game-end',
  'game-start',
  /** No Nut November: a queen is fumbled. Until fumble.wav exists, capture2 (capture-opponent) plays. */
  'fumble',
  /** Verity: plays each time the mutated Verity takes his step (first second of a sci-fi rumble). */
  'verity-rumble',
] as const;
export type SoundName = (typeof SOUND_NAMES)[number];
export const SOUND_FALLBACK: Partial<Record<SoundName, SoundName>> = { fumble: 'capture-opponent' };

export const pieceKey = (color: Color, type: PieceType) => `${color}${type.toUpperCase()}`;
export const pieceUrl = (color: Color, type: PieceType): string | undefined => manifest.pieces[pieceKey(color, type)];
export const avatarUrl = (name: string): string | undefined => manifest.avatars[name];
export const soundUrl = (name: SoundName): string | undefined => manifest.sounds[name];
/**
 * A spoken clip in public/assets/sounds, by file name without extension (Verity's lines: verity-<line id>).
 * Voices are not in SOUND_NAMES: they load only when a game that talks asks for them (sound.preloadVoices).
 */
export const voiceUrl = (name: string): string | undefined => manifest.sounds[name];
/** Gigachad's piece art (public/assets/nnn/gigachad-white.png or .svg). */
export const gigachadUrl = (): string | undefined => manifest.nnn?.['gigachad-white'];
/**
 * Verity art. Mutated has two files: the full-body figure for the board (`full`) and a square head crop
 * (verity-mutated-face) for portraits. Missing files fall back to whichever Verity file exists.
 * `talking`: the open-mouth face shown while a voice line plays (verity-talking; verity-mutated-talking for
 * the mutated portrait once it exists).
 */
export const verityUrl = (mutated: boolean, full = false, talking = false): string | undefined => {
  const v = manifest.verity ?? {};
  if (talking && !mutated && v['verity-talking']) return v['verity-talking'];
  if (talking && mutated && !full && v['verity-mutated-talking']) return v['verity-mutated-talking'];
  if (!mutated) return v['verity-friendly'] ?? v['verity-mutated'];
  const face = v['verity-mutated-face'] ?? v['verity-mutated'];
  return (full ? v['verity-mutated'] ?? face : face) ?? v['verity-friendly'];
};

/**
 * Tight-cropped piece PNGs have different heights (a pawn is shorter than a king). To keep their
 * relative size, each is scaled by its natural height relative to the tallest piece. Square images
 * (e.g. 150×150 sets with built-in padding) simply fill the square.
 */
const naturalSize = new Map<string, { w: number; h: number }>();
let tallest = 0;
const listeners = new Set<() => void>();

export function preloadPieces(): Promise<void> {
  const jobs = Object.entries(manifest.pieces).map(
    ([key, url]) =>
      new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          naturalSize.set(key, { w: img.naturalWidth, h: img.naturalHeight });
          if (img.naturalWidth !== img.naturalHeight) tallest = Math.max(tallest, img.naturalHeight);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = url;
      }),
  );
  return Promise.all(jobs).then(() => listeners.forEach((l) => l()));
}

export function onPiecesLoaded(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Height of the tallest piece (the king), as a fraction of the piece box. The box sits above an 8% base
 * padding, so 0.92 makes the king about 85% of the square, the chess.com proportion.
 */
const TALLEST_PIECE = 0.92;

/** Fraction of the square's height the piece image should take. */
export function pieceHeightFraction(color: Color, type: PieceType): number {
  const s = naturalSize.get(pieceKey(color, type));
  if (!s) return TALLEST_PIECE;
  if (s.w === s.h || !tallest) return 1;
  return (s.h / tallest) * TALLEST_PIECE;
}
