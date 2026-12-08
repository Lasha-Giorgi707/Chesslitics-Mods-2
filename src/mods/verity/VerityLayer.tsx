// Everything Verity draws on top of the board: himself, his red dashed target arrow, the yellow hint
// arrow, eaten pieces shrinking into him and the red mutation flash. Rendered as Board children.
import type { Color, Move, PieceType, Square } from '../../core/types';
import { PieceArt } from '../../ui/Art';
import { Arrows } from '../../ui/Arrows';
import { toRC } from '../../ui/Board';
import { VerityArt } from './VerityArt';

export const HINT_YELLOW = 'rgb(255,214,30)';
const TARGET_RED = 'rgba(235,45,30,.75)';
const STROKE = 9 / 127; // 9 px at the 127 px stage square
const RING = 0.42;

export interface EatenGhost {
  id: number;
  square: Square;
  color: Color;
  type: PieceType;
  /** Verity stepped onto it, so it shrinks a beat later, once he arrives. */
  late: boolean;
}

interface Props {
  orientation: Color;
  verity: Square;
  mutated: boolean;
  hint: Move | null;
  target: Square | null;
  ghosts: EatenGhost[];
  blood: boolean;
}

function TargetArrow({ from, to }: { from: [number, number]; to: [number, number] }) {
  const [x1, y1] = [from[0] + 0.5, from[1] + 0.5];
  const [x2, y2] = [to[0] + 0.5, to[1] + 0.5];
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  const start = 0.34; // leave Verity's face visible
  const showLine = len > start + RING + 0.05;
  return (
    <svg className="arrows verity-target" viewBox="0 0 8 8" aria-hidden="true">
      <g fill="none" stroke={TARGET_RED} strokeWidth={STROKE} strokeDasharray="0.2 0.13" strokeLinecap="round">
        {showLine && <line x1={x1 + ux * start} y1={y1 + uy * start} x2={x2 - ux * RING} y2={y2 - uy * RING} />}
        <circle cx={x2} cy={y2} r={RING} />
      </g>
    </svg>
  );
}

export function VerityLayer({ orientation, verity, mutated, hint, target, ghosts, blood }: Props) {
  const at = (sq: Square) => {
    const [c, r] = toRC(sq, orientation);
    return { left: `${c * 12.5}%`, top: `${r * 12.5}%` };
  };
  return (
    <>
      {ghosts.map((g) => (
        <div key={g.id} className={`eaten-ghost${g.late ? ' late' : ''}`} style={at(g.square)}>
          <PieceArt color={g.color} type={g.type} />
        </div>
      ))}
      <div className={`verity-on-board${mutated ? ' is-mutated' : ''}`} style={at(verity)}>
        <div className="verity-bob">
          <VerityArt mutated={mutated} full talks />
        </div>
      </div>
      {target && <TargetArrow from={toRC(verity, orientation)} to={toRC(target, orientation)} />}
      {hint && <Arrows color={HINT_YELLOW} arrows={[{ from: toRC(hint.from, orientation), to: toRC(hint.to, orientation) }]} />}
      {blood && <div className="verity-blood" />}
    </>
  );
}
