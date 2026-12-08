// vercel.json must send the same headers as public/_headers (Cloudflare Pages + the Vite dev/preview servers).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');

function cloudflareGlobalHeaders(): Record<string, string> {
  const out: Record<string, string> = {};
  let inGlobal = false;
  for (const raw of readFileSync(join(ROOT, 'public', '_headers'), 'utf8').split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      inGlobal = raw.trim() === '/*';
      continue;
    }
    if (!inGlobal) continue;
    const i = raw.indexOf(':');
    out[raw.slice(0, i).trim()] = raw.slice(i + 1).trim();
  }
  return out;
}

describe('vercel.json', () => {
  it('sends the same global security headers as public/_headers', () => {
    const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8')) as {
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    const global = vercel.headers.find((h) => h.source === '/(.*)')!;
    expect(Object.fromEntries(global.headers.map((h) => [h.key, h.value]))).toEqual(cloudflareGlobalHeaders());
  });
});
