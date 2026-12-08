import react from '@vitejs/plugin-react';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, parse } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const ROOT = import.meta.dirname;
const ASSET_DIR = join(ROOT, 'public', 'assets');
const ASSET_KINDS = [
  'pieces',
  'sounds',
  'avatars',
  'verity',
  'verity/expressions',
  'nnn',
  'inflation',
  'zombie',
  'area51',
  'brand',
  'site',
  'site/covers',
  'site/thumbs',
] as const;

/**
 * Reads public/_headers (Cloudflare Pages format) so dev/preview serve exactly what production serves.
 * Returns the headers for the "/*" block.
 */
function productionHeaders(): Record<string, string> {
  const text = readFileSync(join(ROOT, 'public', '_headers'), 'utf8');
  const out: Record<string, string> = {};
  let inGlobal = false;
  for (const raw of text.split('\n')) {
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

// Vite's dev server injects its HMR client and CSS as <script>/<style> tags. They carry this nonce,
// and the dev CSP allows only that nonce on top of the production policy. `vite preview` uses the
// production policy unchanged.
const DEV_NONCE = 'chesslitics-dev';

function securityHeaders(): Plugin {
  const headers = productionHeaders(); // read once; restart the server after editing public/_headers
  const apply = (dev: boolean) => (_req: unknown, res: { setHeader(k: string, v: string): void }, next: () => void) => {
    for (const [k, v] of Object.entries(headers)) {
      let value = v;
      if (dev && k === 'Content-Security-Policy')
        value = v
          .replace("script-src 'self'", `script-src 'self' 'nonce-${DEV_NONCE}'`)
          .replace("style-src 'self'", `style-src 'self' 'nonce-${DEV_NONCE}'`);
      if (dev && k === 'Strict-Transport-Security') continue; // never pin HSTS on localhost
      res.setHeader(k, value);
    }
    next();
  };
  return {
    name: 'chesslitics-security-headers',
    configureServer: (s) => void s.middlewares.use(apply(true)),
    configurePreviewServer: (s) => void s.middlewares.use(apply(false)),
  };
}

/**
 * `virtual:assets` → which files exist in each folder of ASSET_KINDS under public/assets, keyed by folder
 * ('site/covers') then by file name without extension. Drop in a new file (any extension) and it's picked up;
 * missing ones use placeholders. Sub-folders are not files, so they are skipped.
 */
function assetManifest(): Plugin {
  const ID = 'virtual:assets';
  const scan = () => {
    const m: Record<string, Record<string, string>> = {};
    for (const kind of ASSET_KINDS) {
      m[kind] = {};
      const dir = join(ASSET_DIR, kind);
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir).sort()) {
        if (f.startsWith('.') || !statSync(join(dir, f)).isFile()) continue;
        m[kind][parse(f).name] = `/assets/${kind}/${encodeURIComponent(f)}`;
      }
    }
    return m;
  };
  return {
    name: 'chesslitics-asset-manifest',
    // index.html's Open Graph image: public/assets/site/og.* once it exists, the logo icon until then.
    transformIndexHtml: (html) => {
      const m = scan();
      return html.replaceAll('%OG_IMAGE%', m.site.og ?? m.brand['logo-icon'] ?? '/assets/brand/favicon-192.png');
    },
    resolveId: (id) => (id === ID ? '\0' + ID : null),
    load: (id) => (id === '\0' + ID ? `export default ${JSON.stringify(scan())};` : null),
    configureServer(server) {
      server.watcher.add(ASSET_DIR);
      const onChange = (file: string) => {
        if (!file.startsWith(ASSET_DIR)) return;
        const mod = server.moduleGraph.getModuleById('\0' + ID);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', onChange);
      server.watcher.on('unlink', onChange);
    },
  };
}

export default defineConfig({
  plugins: [react(), securityHeaders(), assetManifest()],
  worker: { format: 'es' },
  html: { cspNonce: process.env.NODE_ENV === 'production' ? undefined : DEV_NONCE },
  build: {
    assetsDir: 'static', // hashed bundles; public/assets keeps your swappable files
    target: 'es2022',
  },
});
