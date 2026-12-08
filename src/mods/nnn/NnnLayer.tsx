// What No Nut November draws on top of the board: Gigachad's fumble zone (a faint gold outline around
// him, and a gold tint around every square he could go to while he is selected/hovered), queens
// shrinking into pawns, and the big gold "FUMBLED". Rendered as Board children.
import type { Color, Square } from '../../core/types';
import { PieceArt } from '../../ui/Art';
import { toRC } from '../../ui/Board';
import type { FumbleFx } from './useNnnGame';

interface Props {
  orientation: Color;
  /** Gigachad's square (null once he's captured). */
  gigachad: Square | null;
  radius: number;
  /** Squares to tint: the zones around Gigachad's possible destinations. */
  hintZone: Square[];
  fumbles: FumbleFx[];
  fumbledText: number | null;
  /** Bumps when December starts: replays the zone-growth pulse. */
  pulse: number;
}

export function NnnLayer({ orientation, gigachad, radius, hintZone, fumbles, fumbledText, pulse }: Props) {
  const at = (sq: Square) => {
    const [c, r] = toRC(sq, orientation);
    return { left: `${c * 12.5}%`, top: `${r * 12.5}%` };
  };
  let outline = null;
  if (gigachad) {
    // The zone box, clipped to the board.
    const [c, r] = toRC(gigachad, orientation);
    const c0 = Math.max(0, c - radius);
    const c1 = Math.min(7, c + radius);
    const r0 = Math.max(0, r - radius);
    const r1 = Math.min(7, r + radius);
    outline = (
      <div
        key={`zone-${pulse}`}
        className={`nnn-zone${pulse ? ' grow' : ''}`}
        style={{ left: `${c0 * 12.5}%`, top: `${r0 * 12.5}%`, width: `${(c1 - c0 + 1) * 12.5}%`, height: `${(r1 - r0 + 1) * 12.5}%` }}
        aria-hidden="true"
      />
    );
  }
  return (
    <>
      {hintZone.map((sq) => (
        <div key={sq} className="nnn-zone-tint" style={at(sq)} aria-hidden="true" />
      ))}
      {outline}
      {fumbles.map((f) => (
        <div key={f.id} className="fumble-ghost" style={at(f.square)} aria-hidden="true">
          <PieceArt color="b" type="q" />
        </div>
      ))}
      {fumbledText !== null && (
        <div key={fumbledText} className="fumbled-text" role="status">
          FUMBLED
        </div>
      )}
    </>
  );
}
