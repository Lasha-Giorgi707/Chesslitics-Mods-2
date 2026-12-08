import type { Color, PieceType } from '../core/types';
import { PieceArt } from './Art';

const CHOICES: PieceType[] = ['q', 'n', 'r', 'b'];

/** chess.com-style column over the promotion file. The player always promotes at the top edge. */
export function PromotionPicker(p: { col: number; color: Color; cost?: string; onPick: (t: PieceType) => void; onCancel: () => void }) {
  return (
    <div
      className="promo-backdrop"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) p.onCancel();
      }}
    >
      <div className="promo" style={{ left: `${p.col * 12.5}%` }}>
        {CHOICES.map((t) => (
          <button key={t} className="promo-choice" onPointerDown={(e) => (e.stopPropagation(), p.onPick(t))} aria-label={`Promote to ${t}`}>
            <PieceArt color={p.color} type={t} />
          </button>
        ))}
        <div className="promo-foot">
          {p.cost !== undefined ? <span className="promo-cost">{p.cost}</span> : <span />}
          <button className="promo-close" onPointerDown={(e) => (e.stopPropagation(), p.onCancel())} aria-label="Cancel">
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
