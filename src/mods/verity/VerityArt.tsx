// Verity's picture (board piece and portrait). Loaded from public/assets/verity/; until the real art
// exists: a yellow smiley (friendly) or a dark green face with red eyes (mutated). With `talks`, it shows his
// open-mouth face (verity-talking) while one of his voice lines plays.
import { useState, useSyncExternalStore } from 'react';
import { verityUrl } from '../../assets';
import { sound } from '../../audio/sound';

/** True while a voice line is playing. */
export function useTalking(): boolean {
  return useSyncExternalStore(
    (cb) => sound.onTalking(cb),
    () => sound.talking,
  );
}

function Placeholder({ mutated }: { mutated: boolean }) {
  if (!mutated)
    return (
      <svg viewBox="0 0 100 100" className="verity-svg" aria-hidden="true">
        <circle cx="50" cy="50" r="46" fill="#ffd61e" stroke="#c99a00" strokeWidth="4" />
        <ellipse cx="35" cy="40" rx="6" ry="9" fill="#2a2410" />
        <ellipse cx="65" cy="40" rx="6" ry="9" fill="#2a2410" />
        <path d="M27 60 Q50 82 73 60" fill="none" stroke="#2a2410" strokeWidth="6" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg viewBox="0 0 100 100" className="verity-svg" aria-hidden="true">
      <circle cx="50" cy="50" r="46" fill="#2c4a25" stroke="#b3261e" strokeWidth="4" />
      <ellipse cx="35" cy="40" rx="8" ry="7" fill="#ff2a1a" />
      <ellipse cx="65" cy="40" rx="8" ry="7" fill="#ff2a1a" />
      <circle cx="35" cy="40" r="2.5" fill="#1a0000" />
      <circle cx="65" cy="40" r="2.5" fill="#1a0000" />
      <path d="M24 64 L32 58 L38 68 L44 58 L50 68 L56 58 L62 68 L68 58 L76 64 Q50 84 24 64 Z" fill="#170d0b" stroke="#ff2a1a" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

/** `full`: the mutated full-body figure (the board); otherwise the square portrait. */
export function VerityArt({ mutated, full = false, talks = false, className = '' }: { mutated: boolean; full?: boolean; talks?: boolean; className?: string }) {
  const url = verityUrl(mutated, full);
  const talkUrl = talks ? verityUrl(mutated, full, true) : undefined;
  const talking = useTalking() && talks;
  const [broken, setBroken] = useState<string | null>(null);
  const hasTalk = !!talkUrl && talkUrl !== url && broken !== talkUrl;
  return (
    <div className={`verity-art ${hasTalk && talking ? 'is-talking' : ''} ${className}`} role="img" aria-label={mutated ? 'Verity (mutated)' : 'Verity'}>
      {url && broken !== url ? <img src={url} alt="" draggable={false} onError={() => setBroken(url)} /> : <Placeholder mutated={mutated} />}
      {/* Always in the page (hidden until he talks), so the mouth opens with no loading delay. */}
      {hasTalk && <img className="verity-talk" src={talkUrl} alt="" draggable={false} onError={() => setBroken(talkUrl)} />}
    </div>
  );
}
