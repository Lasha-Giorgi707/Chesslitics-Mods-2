// Layout shared by every mod's game screen: the 1920×1080 desktop stage (scaled to fit its container) or the phone
// stack, the two player cards, the controls (resign / new game / sound / settings), keyboard shortcuts and the
// confirm dialogs. Each mod supplies its board, its middle-right panel and any overlay layer.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { FlagIcon, GearIcon, PlusIcon, SoundOffIcon, SoundOnIcon } from './GameIcons';
import { useIsDesktop, useMuted, useStageFit } from './hooks';
import { PlayerCard } from './PlayerCard';
import { SettingsDialog } from './SettingsDialog';
import { Confirm } from './Toast';

interface Props {
  opponent: { name: string; rating?: number; avatar: string };
  inProgress: boolean;
  /** The board. `clearSignal` changes when Escape should clear selection and arrows. */
  board: (clearSignal: number) => ReactNode;
  /** The middle-right panel (stacked under the board on phones). */
  panel: (compact: boolean) => ReactNode;
  /** Phones: extra info at the right end of a player's name row (Inflation puts the wallets there). */
  cardExtra?: (who: 'opp' | 'me') => ReactNode;
  /** Overlays positioned over the whole stage (e.g. flying coins). */
  fx?: (host: HTMLDivElement | null) => ReactNode;
  /** Extra class on the stage / phone stack (e.g. a screen shake). */
  className?: string;
  onResign: () => void;
  onMenu: () => void;
}

export function GameShell({ opponent, inProgress, board, panel, cardExtra, fx, className = '', onResign, onMenu }: Props) {
  const desktop = useIsDesktop();
  const [wrap, setWrap] = useState<HTMLDivElement | null>(null);
  const fit = useStageFit(wrap, desktop);
  const muted = useMuted();
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [confirm, setConfirm] = useState<null | 'resign' | 'new'>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [clearSignal, setClearSignal] = useState(0);

  // Board square size → CSS variable (stage: fixed 127 px; phone: measured).
  const boardSlot = useRef<HTMLDivElement>(null);
  const [sqPx, setSqPx] = useState(127);
  useLayoutEffect(() => {
    if (desktop) return setSqPx(127);
    const el = boardSlot.current!;
    const ro = new ResizeObserver(() => setSqPx(el.clientWidth / 8));
    ro.observe(el);
    return () => ro.disconnect();
  }, [desktop]);

  const newGame = () => (inProgress ? setConfirm('new') : onMenu());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (settingsOpen) return; // the dialog handles its own keys (Escape closes it)
      if (e.key === 'Escape') {
        if (confirm) setConfirm(null);
        else setClearSignal((s) => s + 1);
      }
      else if (e.key === 'm' || e.key === 'M') sound.toggle();
      else if (e.key === 'n' || e.key === 'N') newGame();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inProgress, confirm, settingsOpen]);

  // Icon buttons: icon + label on desktop, icon only on phones (the label stays as the accessible name).
  const ctl = (label: string, icon: ReactNode, onClick: () => void, extra: Record<string, unknown> = {}) => (
    <button className="ctl ctl-icon" onClick={onClick} aria-label={label} title={label} {...extra}>
      {icon}
      <span className="ctl-label">{label}</span>
    </button>
  );
  const size = desktop ? 26 : 28;
  const controls = (
    <div className={`controls ${desktop ? 'controls-desktop' : 'controls-phone'}`}>
      {ctl('Resign', <FlagIcon size={size} />, () => setConfirm('resign'), { disabled: !inProgress })}
      {ctl('New game', <PlusIcon size={size} />, newGame)}
      {ctl(muted ? 'Sound off' : 'Sound on', muted ? <SoundOffIcon size={size} /> : <SoundOnIcon size={size} />, () => sound.toggle(), { 'aria-pressed': !muted })}
      {ctl('Settings', <GearIcon size={size} />, () => setSettingsOpen(true), { 'aria-haspopup': 'dialog' })}
    </div>
  );

  const confirmDialog = confirm && (
    <Confirm
      text={confirm === 'resign' ? 'Are you sure you want to resign?' : 'Leave this game and start a new one?'}
      yes={confirm === 'resign' ? 'Resign' : 'New game'}
      onYes={() => {
        setConfirm(null);
        if (confirm === 'resign') onResign();
        else onMenu();
      }}
      onNo={() => setConfirm(null)}
    />
  );
  const dialogs = (
    <>
      {confirmDialog}
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </>
  );


  const style = { '--sq': `${sqPx}px` } as React.CSSProperties;
  const opp = (
    <PlayerCard
      className={desktop ? 'slot-opp' : 'stack-card'}
      name={opponent.name}
      rating={opponent.rating}
      avatar={opponent.avatar}
      extra={desktop ? undefined : cardExtra?.('opp')}
    />
  );
  const me = <PlayerCard className={desktop ? 'slot-me' : 'stack-card'} name="You" avatar="player" extra={desktop ? undefined : cardExtra?.('me')} />;

  if (desktop) {
    return (
      <div className="stage-wrap" ref={setWrap}>
        <div
          className={`stage ${className}`}
          ref={setHost}
          style={{ ...style, transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})` }}
        >
          {opp}
          <div className="slot-board" ref={boardSlot}>
            {board(clearSignal)}
          </div>
          <div className="slot-panel">{panel(false)}</div>
          {me}
          {fx?.(host)}
          {controls}
        </div>
        {dialogs}
      </div>
    );
  }

  return (
    // Phones: the whole game fits the screen under the top bar (no page scroll); the board takes whatever
    // height is left after the name rows, the game strip and the buttons.
    <div className={`stack ${className}`} ref={setHost} style={style}>
      {opp}
      <div className="stack-board-area">
        <div className="stack-board" ref={boardSlot}>
          {board(clearSignal)}
        </div>
      </div>
      {me}
      {panel(true)}
      {controls}
      {fx?.(host)}
      {dialogs}
    </div>
  );
}
