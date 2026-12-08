// Piece and avatar images with placeholders (letters on a coloured circle) when a file is missing.
import { useEffect, useState } from 'react';
import { avatarUrl, gigachadUrl, onPiecesLoaded, pieceHeightFraction, pieceUrl } from '../assets';
import type { BoardPieceType, Color, PieceType } from '../core/types';
import { useProfilePicture } from '../profile';

const LETTER: Record<PieceType, string> = { p: 'P', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

function usePieceScaleVersion() {
  const [, setV] = useState(0);
  useEffect(() => onPiecesLoaded(() => setV((v) => v + 1)), []);
}

export function PieceArt({ color, type, className = '' }: { color: Color; type: BoardPieceType; className?: string }) {
  if (type === 'g') return <GigachadArt className={className} />;
  return <ChessPieceArt color={color} type={type} className={className} />;
}

/**
 * Gigachad (No Nut November). His art sits on the same base line at the size of a king; until
 * public/assets/nnn/gigachad-white.png exists, a gold circle with a G stands in.
 */
function GigachadArt({ className = '' }: { className?: string }) {
  usePieceScaleVersion();
  const url = gigachadUrl();
  const [broken, setBroken] = useState(false);
  if (!url || broken)
    return (
      <div className={`piece-art piece-ph piece-ph-giga ${className}`} aria-label="Gigachad">
        <span>G</span>
      </div>
    );
  return (
    <div className={`piece-art ${className}`}>
      <img src={url} alt="Gigachad" draggable={false} style={{ height: `${pieceHeightFraction('w', 'k') * 100}%` }} onError={() => setBroken(true)} />
    </div>
  );
}

function ChessPieceArt({ color, type, className = '' }: { color: Color; type: PieceType; className?: string }) {
  usePieceScaleVersion();
  const url = pieceUrl(color, type);
  const [broken, setBroken] = useState(false);
  if (!url || broken)
    return (
      <div className={`piece-art piece-ph piece-ph-${color} ${className}`} aria-label={`${color}${type}`}>
        <span>{LETTER[type]}</span>
      </div>
    );
  const h = pieceHeightFraction(color, type);
  return (
    <div className={`piece-art ${className}`}>
      <img src={url} alt="" draggable={false} style={{ height: `${h * 100}%` }} onError={() => setBroken(true)} />
    </div>
  );
}

const AVATAR_PH: Record<string, { letter: string; bg: string }> = {
  debtin: { letter: 'D', bg: '#c0563f' },
  earntin: { letter: 'E', bg: '#4f8a4b' },
  'king-inflatin': { letter: 'K', bg: '#b8902a' },
  player: { letter: 'Y', bg: '#5a6b8c' },
  stockfish: { letter: 'S', bg: '#3e7d5a' },
  goontin: { letter: 'G', bg: '#7b4a9c' },
};

/**
 * A bot's or the player's picture. `player` shows the profile picture chosen in Settings (src/profile.ts) when
 * there is one; `stock` keeps the Chesslitics knight (the Inflation menu logo).
 */
export function Avatar({ name, className = '', stock = false }: { name: string; className?: string; stock?: boolean }) {
  const custom = useProfilePicture();
  const url = name === 'player' && !stock && custom ? custom : avatarUrl(name);
  const [broken, setBroken] = useState<string | null>(null);
  if (url && broken !== url) return <img className={`avatar ${className}`} src={url} alt="" draggable={false} onError={() => setBroken(url)} />;
  const ph = AVATAR_PH[name] ?? { letter: '?', bg: '#666' };
  return (
    <div className={`avatar avatar-ph ${className}`} style={{ backgroundColor: ph.bg }}>
      <span>{ph.letter}</span>
    </div>
  );
}
