import type { ReactNode } from 'react';
import { Avatar } from './Art';

/** A player's name row. `extra` sits at the right end (phones: the Inflation wallet). */
export function PlayerCard({ name, rating, avatar, className = '', extra }: { name: string; rating?: number; avatar: string; className?: string; extra?: ReactNode }) {
  return (
    <div className={`player-card ${className}`}>
      <div className="pc-avatar-box">
        <Avatar name={avatar} className="pc-avatar" />
      </div>
      <div className="pc-name">
        {name}
        {rating !== undefined && <span className="pc-rating"> ({rating})</span>}
      </div>
      {extra && <div className="pc-extra">{extra}</div>}
    </div>
  );
}
