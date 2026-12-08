// Player settings, saved in this browser (localStorage `cl.settings`; there are no accounts).
// Look settings are applied as attributes on <html> (data-theme, data-board, data-coords, data-hints) that
// the stylesheets read; gameplay settings are read by the board through useSettings().
import { useSyncExternalStore } from 'react';

export type ThemeSetting = 'dark' | 'light' | 'system';
export type BoardTheme = 'green' | 'brown' | 'blue' | 'grey';
export type AnimationSpeed = 'fast' | 'normal' | 'off';

export interface Settings {
  theme: ThemeSetting;
  board: BoardTheme;
  /** Board coordinates (a–h, 1–8). */
  coords: boolean;
  animation: AnimationSpeed;
  /** Queue moves while the bot is thinking. */
  premoves: boolean;
  /** Legal-move dots and capture rings. */
  moveHints: boolean;
  /** Promote straight to a queen instead of showing the picker (when a queen is allowed). */
  autoQueen: boolean;
  /** Sound volume 0..1 (sound on/off stays its own switch). */
  volume: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  board: 'green',
  coords: true,
  animation: 'normal',
  premoves: true,
  moveHints: true,
  autoQueen: false,
  volume: 1,
};

/** Move animation length per speed setting (ms); 0 = no animation. */
export const MOVE_ANIM_MS: Record<AnimationSpeed, number> = { fast: 90, normal: 170, off: 0 };

const KEY = 'cl.settings';
const THEMES: ThemeSetting[] = ['dark', 'light', 'system'];
const BOARDS: BoardTheme[] = ['green', 'brown', 'blue', 'grey'];
const SPEEDS: AnimationSpeed[] = ['fast', 'normal', 'off'];

/** Reads stored settings, keeping only valid values (anything else falls back to the default). */
export function parseSettings(raw: string | null): Settings {
  let v: Partial<Record<keyof Settings, unknown>> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') v = parsed as typeof v;
  } catch {
    /* corrupt: defaults */
  }
  const d = DEFAULT_SETTINGS;
  const pick = <T,>(x: unknown, allowed: readonly T[], def: T): T => (allowed.includes(x as T) ? (x as T) : def);
  const bool = (x: unknown, def: boolean) => (typeof x === 'boolean' ? x : def);
  return {
    theme: pick(v.theme, THEMES, d.theme),
    board: pick(v.board, BOARDS, d.board),
    coords: bool(v.coords, d.coords),
    animation: pick(v.animation, SPEEDS, d.animation),
    premoves: bool(v.premoves, d.premoves),
    moveHints: bool(v.moveHints, d.moveHints),
    autoQueen: bool(v.autoQueen, d.autoQueen),
    volume: typeof v.volume === 'number' && Number.isFinite(v.volume) ? Math.min(1, Math.max(0, v.volume)) : d.volume,
  };
}

function read(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let current: Settings = read();
const listeners = new Set<() => void>();

export const getSettings = (): Settings => current;

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* private mode etc.: the change still applies until the page is closed */
  }
  applySettings();
  listeners.forEach((l) => l());
}

export function resetSettings(): void {
  updateSettings({ ...DEFAULT_SETTINGS });
}

export function subscribeSettings(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings);
}

const systemDark = () => typeof window === 'undefined' || !window.matchMedia || window.matchMedia('(prefers-color-scheme: dark)').matches;

/** 'system' resolved to the device's current scheme. */
export const resolvedTheme = (s: Settings = current): 'dark' | 'light' => (s.theme === 'system' ? (systemDark() ? 'dark' : 'light') : s.theme);

/** Writes the look settings to <html>. Called at startup and on every change. */
export function applySettings(root: HTMLElement = document.documentElement): void {
  root.dataset.theme = resolvedTheme();
  root.dataset.board = current.board;
  root.dataset.coords = current.coords ? 'on' : 'off';
  root.dataset.hints = current.moveHints ? 'on' : 'off';
  volumeListener?.(current.volume);
}

let volumeListener: ((v: number) => void) | null = null;

/** Startup: apply the settings, follow the device's scheme while theme = system, feed the volume to `onVolume`. */
export function initSettings(onVolume: (v: number) => void): void {
  volumeListener = onVolume;
  applySettings();
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (current.theme === 'system') applySettings();
  });
}
