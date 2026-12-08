import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES, VOICES, lineId, makePicker, voiceName, type Pool } from '../src/mods/verity/lines';

const pools = Object.keys(LINES) as Pool[];
const all = pools.flatMap((p) => LINES[p].map((text, i) => ({ id: lineId(p, i), text })));

describe('Verity lines', () => {
  it('every pool has lines, short enough for the bubble', () => {
    for (const p of pools) expect(LINES[p].length).toBeGreaterThan(0);
    for (const l of all) if (l.id !== 'greeting-1') expect(l.text.length, l.id).toBeLessThanOrEqual(48);
  });

  it('voices point at real lines', () => {
    const ids = new Set(all.map((l) => l.id));
    for (const id of Object.keys(VOICES)) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it('every verity-<id> voice file belongs to a line, and the sheet marks the voiced lines', () => {
    const files = new Set(readdirSync('public/assets/sounds').map((f) => f.replace(/\.[^.]+$/, '')));
    const voiceFiles = new Set(all.map((l) => voiceName(l.id)));
    const extra = [...files].filter((f) => /^verity-[a-zA-Z]+-\d+$/.test(f) && !voiceFiles.has(f));
    expect(extra, 'voice files with no matching line').toEqual([]);
    const sheet = readFileSync('VERITY_LINES.md', 'utf8');
    for (const l of all) {
      const row = sheet.split('\n').find((r) => r.startsWith(`| \`verity-${l.id}\` |`)) ?? '';
      expect(row.includes('🎙️'), l.id).toBe(files.has(voiceName(l.id)));
    }
  });

  it('never picks the same line twice in a row', () => {
    const pick = makePicker(() => 0); // always wants index 0
    expect(pick('meal').id).toBe('meal-1');
    expect(pick('meal').id).toBe('meal-2');
    expect(pick('meal').id).toBe('meal-1');
    expect(pick('greeting').id).toBe('greeting-1');
    expect(pick('greeting').id).toBe('greeting-1');
  });

  it('the recording sheet lists every line', () => {
    const sheet = readFileSync('VERITY_LINES.md', 'utf8');
    for (const l of all) expect(sheet, l.id).toContain(`| \`verity-${l.id}\` | ${l.text} |`);
  });
});
