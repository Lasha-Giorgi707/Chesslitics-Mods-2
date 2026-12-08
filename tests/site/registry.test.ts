import { describe, expect, it } from 'vitest';
import { GAME_LOADERS } from '../../src/site/gameLoaders';
import { FEATURED_GAME_ID, GAMES } from '../../src/site/games';

describe('game registry', () => {
  it('has unique ids', () => {
    const ids = GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('wires a lazy game module for every live game', () => {
    for (const g of GAMES.filter((g) => g.status === 'live')) expect(typeof GAME_LOADERS[g.id], g.id).toBe('function');
  });

  it('fills every field of every entry', () => {
    for (const g of GAMES) {
      for (const key of ['id', 'shortName', 'accent', 'tagline', 'description'] as const) expect(g[key], `${g.id}.${key}`).toMatch(/\S/);
      expect(g.title.before + g.title.highlight, g.id).toMatch(/\S/);
      expect(g.title.highlight, g.id).toMatch(/\S/);
      expect(['live', 'soon']).toContain(g.status);
      expect(['free', 'premium']).toContain(g.tier);
      expect(g.online).toBe(false);
      expect(g.videoUrl === null || /^https:\/\//.test(g.videoUrl), g.id).toBe(true);
      expect(g.art.cover, g.id).toMatch(/\S/);
      expect(g.art.icon, g.id).toMatch(/\S/);
    }
  });

  it('features an existing game', () => {
    expect(GAMES.some((g) => g.id === FEATURED_GAME_ID)).toBe(true);
  });
});
