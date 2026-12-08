// The settings controls, used by the /settings page and the in-game Settings dialog.
// Every change applies at once and is saved in this browser (src/settings.ts).
import { useId, useRef, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { resetSettings, updateSettings, useSettings, type AnimationSpeed, type BoardTheme, type ThemeSetting } from '../settings';
import { clearProfilePicture, setProfilePicture, useProfilePicture } from '../profile';
import { Avatar } from './Art';
import { useMuted } from './hooks';

function Row({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="set-row">
      <div className="set-label">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        {hint && <span className="set-hint">{hint}</span>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}

/** A row of radio buttons styled as a segmented control. */
function Segmented<T extends string>({ name, label, value, options, onChange }: { name: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <label key={v} className="seg-opt">
          <input type="radio" className="sr-only" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
          <span>{text}</span>
        </label>
      ))}
    </div>
  );
}

function Toggle({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button id={id} type="button" role="switch" aria-checked={checked} className="switch" onClick={() => onChange(!checked)}>
      <span className="switch-knob" />
    </button>
  );
}

const BOARDS: [BoardTheme, string][] = [
  ['green', 'Green'],
  ['brown', 'Wood'],
  ['blue', 'Blue'],
  ['grey', 'Grey'],
];

/** Profile picture: preview, upload (any picture, centre-cropped to a square) and back to the default. */
function ProfilePicture() {
  const custom = useProfilePicture();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await setProfilePicture(file);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t use that picture.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <div className="pfp">
      <Avatar name="player" className="pfp-preview" />
      <div className="pfp-body">
        <div className="pfp-actions">
          <button type="button" className="btn pfp-btn" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? 'Loading…' : custom ? 'Change picture' : 'Upload picture'}
          </button>
          {custom && (
            <button type="button" className="btn pfp-btn pfp-remove" onClick={clearProfilePicture} disabled={busy}>
              Remove
            </button>
          )}
        </div>
        <span className="set-hint">Shown on your side of the board. Pictures are cropped to a square.</span>
        {error && (
          <span className="pfp-error" role="alert">
            {error}
          </span>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void pick(e.target.files?.[0])} />
    </div>
  );
}

export function SettingsForm() {
  const s = useSettings();
  const muted = useMuted();
  const id = useId();
  const ids = { coords: `${id}-coords`, premoves: `${id}-pre`, hints: `${id}-hints`, queen: `${id}-queen`, sound: `${id}-sound`, vol: `${id}-vol` };

  return (
    <div className="settings">
      <section className="set-group" aria-labelledby={`${id}-profile`}>
        <h2 id={`${id}-profile`} className="set-title">
          Profile
        </h2>
        <div className="set-row set-row-pfp">
          <ProfilePicture />
        </div>
      </section>

      <section className="set-group" aria-labelledby={`${id}-look`}>
        <h2 id={`${id}-look`} className="set-title">
          Look
        </h2>
        <Row label="Theme">
          <Segmented<ThemeSetting>
            name={`${id}-theme`}
            label="Theme"
            value={s.theme}
            options={[
              ['dark', 'Dark'],
              ['light', 'Light'],
              ['system', 'Match device'],
            ]}
            onChange={(theme) => updateSettings({ theme })}
          />
        </Row>
        <Row label="Board">
          <div className="swatches" role="radiogroup" aria-label="Board colours">
            {BOARDS.map(([b, text]) => (
              <label key={b} className="swatch-opt">
                <input type="radio" className="sr-only" name={`${id}-board`} value={b} checked={s.board === b} onChange={() => updateSettings({ board: b })} />
                <span className="swatch" data-board-swatch={b} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <span className="swatch-name">{text}</span>
              </label>
            ))}
          </div>
        </Row>
        <Row label="Coordinates" hint="a–h and 1–8 on the board edge" htmlFor={ids.coords}>
          <Toggle id={ids.coords} checked={s.coords} onChange={(coords) => updateSettings({ coords })} />
        </Row>
        <Row label="Move animation">
          <Segmented<AnimationSpeed>
            name={`${id}-anim`}
            label="Move animation"
            value={s.animation}
            options={[
              ['fast', 'Fast'],
              ['normal', 'Normal'],
              ['off', 'Off'],
            ]}
            onChange={(animation) => updateSettings({ animation })}
          />
        </Row>
      </section>

      <section className="set-group" aria-labelledby={`${id}-play`}>
        <h2 id={`${id}-play`} className="set-title">
          Gameplay
        </h2>
        <Row label="Premoves" hint="Queue moves while the bot is thinking" htmlFor={ids.premoves}>
          <Toggle id={ids.premoves} checked={s.premoves} onChange={(premoves) => updateSettings({ premoves })} />
        </Row>
        <Row label="Show legal moves" hint="Dots and capture rings" htmlFor={ids.hints}>
          <Toggle id={ids.hints} checked={s.moveHints} onChange={(moveHints) => updateSettings({ moveHints })} />
        </Row>
        <Row label="Always promote to queen" hint="Skips the promotion picker" htmlFor={ids.queen}>
          <Toggle id={ids.queen} checked={s.autoQueen} onChange={(autoQueen) => updateSettings({ autoQueen })} />
        </Row>
      </section>

      <section className="set-group" aria-labelledby={`${id}-sound`}>
        <h2 id={`${id}-sound`} className="set-title">
          Sound
        </h2>
        <Row label="Sound" htmlFor={ids.sound}>
          <Toggle id={ids.sound} checked={!muted} onChange={(on) => sound.setMuted(!on)} />
        </Row>
        <Row label="Volume" htmlFor={ids.vol}>
          <div className="volume">
            <input
              id={ids.vol}
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(s.volume * 100)}
              disabled={muted}
              onChange={(e) => updateSettings({ volume: Number(e.target.value) / 100 })}
              onPointerUp={() => void sound.play('move-self')}
              onKeyUp={() => void sound.play('move-self')}
            />
            <span className="volume-value">{Math.round(s.volume * 100)}%</span>
          </div>
        </Row>
      </section>

      <div className="set-foot">
        <button type="button" className="btn set-reset" onClick={resetSettings}>
          Reset to defaults
        </button>
        <span className="set-hint">Settings are saved on this device.</span>
      </div>
    </div>
  );
}
