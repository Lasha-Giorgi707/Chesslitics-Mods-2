import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '../src/settings';

describe('parseSettings', () => {
  it('gives the defaults for nothing stored or corrupt data', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{not json')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('42')).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid values', () => {
    const s = { theme: 'light', board: 'blue', coords: false, animation: 'off', premoves: false, moveHints: false, autoQueen: true, volume: 0.4 };
    expect(parseSettings(JSON.stringify(s))).toEqual(s);
  });

  it('replaces invalid values one by one and clamps the volume', () => {
    const s = parseSettings(JSON.stringify({ theme: 'neon', board: 'brown', coords: 'yes', animation: 'slow', volume: 7 }));
    expect(s).toEqual({ ...DEFAULT_SETTINGS, board: 'brown', volume: 1 });
    expect(parseSettings(JSON.stringify({ volume: -3 })).volume).toBe(0);
    expect(parseSettings(JSON.stringify({ volume: 'loud' })).volume).toBe(1);
  });
});
