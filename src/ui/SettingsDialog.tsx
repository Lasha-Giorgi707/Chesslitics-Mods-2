// In-game settings: the same controls as /settings, in a dialog over the game (the game keeps running).
import { X } from 'lucide-react';
import { useRef } from 'react';
import { useFocusTrap } from '../site/useFocusTrap';
import { SettingsForm } from './SettingsForm';

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onClose);
  return (
    <div className="confirm-backdrop settings-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-dialog-title" ref={ref}>
        <div className="settings-dialog-head">
          <h2 id="settings-dialog-title">Settings</h2>
          <button type="button" className="ctl settings-close" onClick={onClose} aria-label="Close settings">
            <X size={20} strokeWidth={2.5} />
          </button>
        </div>
        <SettingsForm />
      </div>
    </div>
  );
}
