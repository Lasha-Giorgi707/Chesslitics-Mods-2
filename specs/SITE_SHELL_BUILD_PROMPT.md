# Chesslitics website: site shell build prompt (sidebar, home page and all pages)

You are working in the existing **Chesslitics-Mods** project (React 19 + Vite + TypeScript, chess.js,
Maia-2 and Stockfish 19 running in the browser, static site for Cloudflare Pages). Read `README.md`,
`src/App.tsx`, `src/ui/Home.tsx`, `src/ui/GameShell.tsx`, `src/ui/hooks.ts`, `src/assets.ts`,
`vite.config.ts` and `public/_headers` before you start.

Today the site is one screen: a placeholder game picker (`src/ui/Home.tsx`) that opens three games
(Inflation, Verity, No Nut November). Your job is to turn it into a **real multi-page website** with a
**chess.com-style left sidebar**, a proper home page, a games library, a game page, a premium page, an
account page and legal pages, while keeping every game working exactly as it does now.

If something in this prompt is unclear or conflicts with the code, **stop and ask** instead of guessing.
Do not overthink or gold-plate: build what is described, cleanly.

---

## 1. Hard rules

1. **Do not change game rules, bots, engines, game visuals, sounds or tests**, except the two wiring
   changes in section 7 (routing and stage scaling).
2. **Keep the security setup.** `public/_headers` (CSP etc.) stays as it is. No external scripts, fonts,
   CDNs, analytics, trackers, iframes or embeds. Everything is bundled or served from `public/`.
   External links (YouTube, Patreon) are plain links with `target="_blank" rel="noopener noreferrer"`.
3. **Light home page.** The site pages must not load Stockfish, Maia-2, ONNX or any game code. Each game
   is lazy-loaded (`React.lazy` + dynamic `import()`) only on its game route, and engines boot only there.
4. **Online-ready.** Online play is not built now, but nothing may make it harder later: all rule logic
   stays in `src/mods/<id>/rules.ts` (pure functions implementing `ModModule`), never in UI components.
5. **Missing art never breaks the page.** Every image slot has a fallback (section 6). Never show a
   broken-image icon or an empty grey box.
6. `npm run typecheck`, `npm test` and `npm run build` must pass at the end.

---

## 2. Design rules (read twice)

The site must feel like a **dark game platform** (think chess.com or Steam), not an AI-generated startup
landing page. Calm, dense, left-aligned layouts where the **artwork does the talking**.

### Never do any of this

- **No gradients anywhere**: not on backgrounds, text, buttons, borders, cards or images. No glow, no neon.
- **No centered hero** with a big headline and one button in the middle. No huge empty hero section.
- **No row of three "feature" cards** with icons or emoji explaining benefits.
- **No glassmorphism** (backdrop blur), floating blobs/orbs, noise textures, particles or animated backgrounds.
- **No emoji** in the UI.
- **No AI marketing copy**: never "Experience chess like never before", "Unleash", "Elevate",
  "Revolutionize", "Seamless", "Dive into", "Take your game to the next level".
- **No fake content**: no invented player counts, ratings, reviews, testimonials, "trusted by" logos or prices.
- No purple, blue, indigo or teal accents. Only the palette below.
- No drop shadows on every element, no pill shape on everything, no centered paragraphs of body text.
- No Lorem ipsum. Use the real copy in this prompt.

### Palette (CSS variables in a new `src/site/site.css`; keep `src/ui/styles.css` for the games)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#242623` | page background (same as the game stage) |
| `--bg-side` | `#1c1e1b` | sidebar, top bar, drawer |
| `--panel` | `#2c2e2a` | cards, featured block |
| `--panel-2` | `#3a3c37` | hover state, inputs, chips |
| `--line` | `rgba(255,255,255,.07)` | 1px borders and dividers |
| `--text` | `#ecece6` | main text |
| `--muted` | `#a0a698` | secondary text |
| `--gold` | `#f0c040` | brand accent, primary buttons, active nav |
| `--gold-ink` | `#1b1b17` | text on gold |
| `--green` | `#2e6b2a` | brand green (hat band/tie), "Free" chip background |
| `--free` | `#9fd88f` | "Free" chip text |

Game accent colours come from the registry (section 4). Reuse the existing `.verity-yellow`, `.nnn-red`
and `.gold` colours from `styles.css` for the first three games.

### Type and spacing

- Font: **Nunito**, already self-hosted (400, 600, 800). No other font for now.
- Sizes: 12 / 14 / 16 / 18 / 22 / 28 / 40 px. Headings 800, labels 700, body 400 or 600, line height 1.45.
- Section titles: 22px/800, left-aligned, with an optional "See all" link on the right of the same row.
- Spacing on a 4px grid (8, 12, 16, 24, 32, 48). Content column max width 1200px, padding 32px desktop,
  16px phones.
- Radius: 10px controls, 14px cards, 18px the featured block.
- Shadow only on floating things (drawer, menus): `0 12px 32px rgba(0,0,0,.35)`.

### Buttons and chips

- Primary: flat `--gold` background, `--gold-ink` text, 800 weight, height 44, radius 10, padding 0 20.
  Hover: slightly lighter gold (`#f5cd5a`). Active: `translateY(1px)`.
- Secondary: transparent, 1px `--line` border becoming `--muted` on hover, `--text` text.
- Chips: 24px high, radius 6, 12px/800 uppercase, letter-spacing .04em. "FREE" = `--green` bg + `--free`
  text. "PREMIUM" = `rgba(240,192,64,.14)` bg + gold text. "SOON" = `--panel-2` bg + `--muted` text.

### Motion

- 150–200ms ease-out only. Card hover: lift 2px, border turns the game's accent colour at 40% opacity,
  cover art scales to 1.03 inside its frame. No page transition animations.
- Everything respects `prefers-reduced-motion: reduce` (no transforms).
- Leave a clean hook for richer motion later (Higgsfield art, cursor effects): one `src/site/motion.ts`
  file with the shared durations/easings. Do not build cursor effects now.

### Accessibility

Semantic `nav` / `main` / `footer`, a "Skip to content" link, `aria-current="page"` on the active link,
full keyboard navigation, visible focus ring (2px gold outline, 2px offset), AA contrast, real `alt` text
on artwork, the drawer traps focus and closes on Escape.

---

## 3. Pages and routing

Add **react-router** (v7, `BrowserRouter`) with clean URLs. Add `public/_redirects` containing
`/* /index.html 200` so Cloudflare Pages serves the app for every route. Set `document.title` per route
("Chesslitics" on Home, "<Page> · Chesslitics" elsewhere).

| Route | Page |
|---|---|
| `/` | Home |
| `/games` | Games library |
| `/play/:gameId` | Game page (the existing game flow, or a locked / coming-soon state) |
| `/premium` | Premium |
| `/account` | Account (placeholder) |
| `/privacy`, `/terms`, `/refunds` | Legal pages, rendered from `content/legal/*.md` |
| `/licenses` | The existing `Licenses` component (replaces `#licenses`; keep `#licenses` redirecting) |
| `*` | 404 |

All pages render inside one `SiteLayout` (sidebar + main column + footer). Game routes use the same
layout with the sidebar collapsed (section 5).

---

## 4. Game registry: one list drives everything

Create `src/site/games.ts`. The sidebar, home page, library and game page all read from it, so adding a
future game = one entry here + its mod folder.

```ts
export type GameId = 'inflation' | 'verity' | 'nnn' | 'zombie' | 'area51' | 'minecraft';
export type GameEntry = {
  id: GameId;
  title: { before: string; highlight: string; after?: string }; // "Chess, but there's " + "inflation"
  shortName: string;           // sidebar label
  accent: string;              // CSS colour of the highlighted word and hover border
  tagline: string;             // one line, cards
  description: string;         // 2–3 sentences, game page
  opponent: string;            // chip text, e.g. "vs Maia-2 bots"
  status: 'live' | 'soon';
  tier: 'free' | 'premium';
  online: false;               // reserved for later
  videoUrl: string | null;     // YouTube link, null until filled in
  art: { cover: string; icon: string }; // asset slot names, see section 6
};
export const FEATURED_GAME_ID: GameId = 'inflation';
```

Fill it with exactly these six games, in this order:

| id | Title | shortName | status | tier | opponent | tagline |
|---|---|---|---|---|---|---|
| inflation | Chess, but there's **inflation** | Inflation | live | free | vs Maia-2 bots | Every move costs coins and prices rise 10% every move. Go broke and you lose. |
| verity | Chess, but **Verity** helps me | Verity | live | free | vs Stockfish 19 | A smiley friend sits on the board. Stockfish can't see him. What could go wrong? |
| nnn | Chess, but it's **No Nut November** | No Nut November | live | free | vs Goontin (250) | Goontin has 7 queens. Your Gigachad fumbles every queen he lands next to. December is coming. |
| zombie | Chess, but it's a **zombie apocalypse** | Zombie Apocalypse | soon | premium | vs Stockfish 19 | Five waves of zombie pieces with real superpowers. Can the dead beat Stockfish? |
| area51 | Chess, but my pieces are **Area 51 aliens** | Area 51 | soon | premium | vs Stockfish 19 | Clones, the Maw, the Watcher, a UFO and an egg that hatches into the Overlord. |
| minecraft | Chess, but it's **Minecraft** | Minecraft | soon | premium | vs Stockfish 19 | Chicken jockeys, spiders, skeletons, creepers and a dragon egg. In the works. |

Accent colours: inflation = existing `.gold`, verity = existing `.verity-yellow`, nnn = existing
`.nnn-red`, zombie = `#8fc23f`, area51 = `#5fe08a`, minecraft = `#7cbd4b`.

Descriptions (game page):

- **inflation**: "Every move costs coins, and prices go up 10% every full move. Captures pay you the
  piece's price, and if you can't afford a single legal move, you lose. Three bots, from broke Debtin to
  King Inflatin with an infinite treasury."
- **verity**: "Verity sits on the board, and Stockfish 19 can't see him. In the first mode he helps you for
  three days, then he gets hungry. In the second, he's a monster from move one and eats anything he reaches."
- **nnn**: "You're White with Gigachad instead of a queen. Goontin has seven queens, and every queen
  Gigachad lands next to gets fumbled into a pawn. On December 1st his zone gets bigger."
- **zombie**: "Each wave replaces your pieces with a new zombie: the Frostbitten, the Stitcher and his
  hook, the Scorched, the Brute and the Parasite boss. Coming soon for Premium."
- **area51**: "Your army is straight out of Area 51, and Stockfish 19 only sees normal pieces. Coming soon
  for Premium."
- **minecraft**: "Every piece is a Minecraft mob with its own power. Coming soon for Premium."

Access: create `src/site/access.ts` with `usePremium(): { isPremium: boolean }` that returns `false` for
now (accounts and Patreon login come later). The UI shows a lock only for `live` + `premium` games when
`isPremium` is false; `soon` games show "SOON" instead.
Add a code comment: a client-side lock is not security. When the first premium game goes live, its code
and assets must be served only to signed-in premium users (a later task).

Add a small Vitest test for the registry: ids are unique, every `live` game has a lazy game module wired
up, every entry has all fields.

---

## 5. The sidebar (chess.com layout, Chesslitics look)

`src/site/Sidebar.tsx`. Background `--bg-side`, 1px `--line` right border.

**Widths:** 232px expanded, 72px collapsed (icon rail). The collapse choice is saved in `localStorage`
key `cl.sidebar` (wrap storage calls in try/catch).

**Breakpoints:**
- ≥1280px: expanded by default.
- 768–1279px: collapsed by default; expanding it overlays the content (drawer-style) instead of pushing it.
- <768px: no sidebar. A 56px top bar instead: logo on the left, a small gold "Premium" button and a menu
  button on the right. The menu button opens a full-height drawer with the same sidebar content.
- On `/play/*` routes the sidebar is always the collapsed rail on ≥768px (the player can open it as an
  overlay), so the board gets the space.

**Contents, top to bottom:**

1. **Logo** (links to `/`). If the slot `brand/logo-full` exists, show that image (height 36). Otherwise
   show `brand/logo-icon` (36px) plus the text "Chesslitics" in Nunito 800 22px, with "Chess" in `--text`
   and "litics" in `--gold`. Collapsed: the icon only, 40px.
2. **Main links**: Home (`/`), Play (`/games`), Premium (`/premium`, label in gold), Account (`/account`).
   Row height 44, 22px line icon + 16px/700 label, radius 10. Hover: `--panel-2` at 60%. Active: background
   `rgba(240,192,64,.12)`, a 3px gold bar on the left edge, gold icon. Icons: use `lucide-react`
   (bundled locally) or small inline SVGs; same stroke width everywhere.
3. **"GAMES" section label** (12px/800, letter-spacing .08em, `--muted`), then one row per registry game:
   a 28px rounded-6 icon (the game's `icon` art), the `shortName`, and on the right: nothing for free live
   games, a small lock icon for locked premium games, a "SOON" chip for coming-soon games. Collapsed:
   icons only, with a tooltip showing the name.
4. **Premium card**, pinned near the bottom, hidden when `isPremium` is true. Flat `--panel` card, radius
   14, padding 16. The logo icon (48px) sits at the top-left, overlapping the card's top edge by half.
   Title "Chesslitics Premium" (16px/800), one line "Unlock the army games as they drop." (14px, `--muted`),
   a full-width primary button "Go Premium" linking to `/premium`. Collapsed: replaced by one gold crown
   icon button.
5. **Bottom row**: sound toggle (reuse the existing `sound` manager and `useMuted` hook), collapse/expand
   chevron, then small muted links: Privacy · Terms · Refunds · Licenses.

---

## 6. Artwork slots and fallbacks

Images are loaded by filename, the same way the games already do it. **Extend the existing
`virtual:assets` manifest plugin in `vite.config.ts`** so it also lists `brand`, `site`, `site/covers`,
`site/thumbs`, `area51`, `zombie`, `inflation` and `verity/expressions` (any image extension). The UI
checks the manifest at build time and picks the image or the fallback, so missing files never request
anything.

| Slot | Size | Fallback when the file is missing |
|---|---|---|
| `brand/logo-full` | wide wordmark, transparent | icon + text (section 5) |
| `brand/logo-icon` | square, transparent | (provided) |
| `site/featured` | 2400×1200, the home featured block | the featured game's cover fallback |
| `site/covers/<gameId>` | 1600×900 (16:9) | composition below |
| `site/thumbs/<videoId>` | 1280×720 YouTube thumbnail | the related game's cover |
| `site/og` | 1200×630 social preview | `brand/logo-icon` |

The `site/*` images will be made later with Higgsfield. Until then, **cover fallbacks are compositions
of the art that already exists**, placed on a flat `--panel` background tinted with the game's accent at
10% opacity (flat colour, not a gradient):

- inflation: the three bot portraits `avatars/debtin`, `avatars/earntin`, `avatars/king-inflatin` in a
  row, King Inflatin in the middle and slightly larger.
- verity: `verity/verity-friendly` and `verity/verity-mutated` side by side.
- nnn: `nnn/gigachad-white`, large, centered.
- zombie: `zombie/brute` in front, `zombie/frostbitten`, `zombie/scorched`, `zombie/parasite`,
  `zombie/stitcher` behind it, smaller.
- area51: `area51/overlord` in front, `area51/ufo` and `area51/watcher` behind it.
- minecraft: no art yet. A flat card with a large gold "?" in Nunito 800.

Sidebar icons (`art.icon`): inflation = `avatars/king-inflatin` (cropped to the face), verity =
`verity/verity-friendly`, nnn = `nnn/gigachad-white`, zombie = `zombie/brute`, area51 = `area51/overlord`,
minecraft = the "?" fallback.

Opponent avatar `avatars/goontin` does not exist yet; keep the existing placeholder.

All images: set `width`/`height`, `loading="lazy"` (except the featured image), `decoding="async"`,
`draggable={false}` on piece art.

---

## 7. Wiring the existing games into the site

- Move the current screen machine from `App.tsx` (menu → coin flip → game, engine booting, Maia progress)
  into a `PlayRoute` component used by `/play/:gameId` for the three live games. Behaviour stays the same:
  Inflation opens its bot menu, Verity its mode menu, No Nut November starts straight away. "Back" from a
  game menu goes to the previous page.
- **Stage scaling:** the 1920×1080 game stage currently scales to the whole window (`.stage-wrap` is
  `position: fixed; inset: 0` and `hooks.ts` / `GameShell.tsx` use `window.innerWidth/innerHeight`).
  Change it to scale to **its container** (the main content area next to the sidebar) using a
  `ResizeObserver`, still centered, still letterboxed on `--bg`. The phone stacked layout keeps working.
  The stage must look identical to before when the container is the full window.
- Delete the placeholder `src/ui/Home.tsx` once the new home page replaces it.
- The game page for a `soon` game: cover art (16:9, rounded 18) on the left, and on the right the title,
  description, "PREMIUM" and "SOON" chips, a primary "Watch the video" button (only if `videoUrl` is set)
  and a line "Coming soon to Premium. Subscribe on YouTube to know when it drops." No notify-me form.
- The game page for a locked premium game (`live` + `premium`, not premium): same layout, with "This mode
  is part of Chesslitics Premium" and a "Go Premium" button.

---

## 8. Home page (`/`)

Left-aligned, content column max 1200px. Top to bottom:

1. **Featured block** (the game in `FEATURED_GAME_ID`). One `--panel` block, radius 18, height 320px on
   desktop, two columns:
   - Left (about 45%), padding 32: eyebrow "FEATURED MODE" (12px/800, gold, letter-spacing .08em), the
     game title (40px/800, highlighted word in the accent colour, max 2 lines), the tagline (17px/600,
     `--muted`), then a left-aligned row: primary "Play now" (→ `/play/<id>`) and secondary "Watch the
     video" (only if `videoUrl` is set).
   - Right (about 55%): the `site/featured` image or the game's cover fallback, filling the column with
     `object-fit: cover`, flush with the block's right, top and bottom edges. Hard edge, no fade.
   - On phones: image on top (16:9), text below.
2. **"Play now"** section: title row with "All games" link (→ `/games`). Grid of `live` games: 3 columns
   desktop, 2 tablet, 1 phone. **Game card** (`src/site/GameCard.tsx`, reused everywhere): 16:9 cover on
   top, then padding 16: title (18px/800, highlighted word in accent), tagline (14px, `--muted`, max 2
   lines), and a chip row: opponent chip (`--panel-2`) + "FREE" or "PREMIUM" chip. The whole card is one
   link. Hover as in section 2.
3. **"Coming soon"** section: the `soon` games as smaller cards (4 columns desktop, 2 tablet, horizontal
   scroll on phones), cover art at 60% saturation, "SOON" + "PREMIUM" chips. Each links to its game page.
4. **Two columns** (stacked on phones):
   - Left, wider: **"From the channel"**: a list from `src/site/videos.ts` (create it with these entries,
     `url: null` until filled in): Area 51 aliens, Zombie apocalypse, No Nut November, Verity, Inflation.
     Each row: 160px 16:9 thumbnail (`site/thumbs/<id>` or the game cover), the video title (16px/800) and
     a "Watch on YouTube" link (hidden while `url` is null). No embeds.
   - Right: **Premium panel**. Flat `--panel` card: "Chesslitics Premium" (22px/800), one sentence
     "Free games stay free. Premium unlocks the army games and every new mode the day its video drops.",
     three plain text lines with a small gold check icon (not icon cards): "Zombie Apocalypse, Area 51 and
     Minecraft", "New modes on video day", "Support the channel", then a primary "See Premium" button.
5. **Footer**: one muted row, 14px: "© <year> Chesslitics" · Privacy · Terms · Refunds · Licenses ·
   YouTube · Patreon (links from `src/site/config.ts`, `null` hides a link). A second line:
   "Not affiliated with chess.com, Stockfish or Lichess."

---

## 9. Other pages

- **Games library (`/games`)**: title "Games" (28px/800), a row of filter chips (All, Free, Premium,
  Coming soon), then the `GameCard` grid. Live games first, then coming soon.
- **Premium (`/premium`)**: left-aligned. Title "Chesslitics Premium", the one-sentence pitch from the home
  panel, then a simple comparison table (Free | Premium columns): Inflation, Verity, No Nut November
  (both), Zombie Apocalypse, Area 51, Minecraft (Premium only), New modes on video day (Premium only).
  Price: shows `PREMIUM.priceLabel` from `src/site/config.ts`; while it's `null`, show "Pricing coming
  soon". Button "Join on Patreon" linking to `PREMIUM.patreonUrl`; while it's `null`, the button is
  disabled with the label "Coming soon". Under it: a small link to the Refund Policy.
- **Account (`/account`)**: "Accounts are coming soon." and one line "Sign in with Patreon will unlock
  Premium here." with a disabled "Sign in with Patreon" button. No forms, no fake login.
- **Legal (`/privacy`, `/terms`, `/refunds`)**: render `content/legal/privacy.md`, `terms.md` and
  `refunds.md` (import with Vite `?raw`, render with `marked`; the files are first-party). Readable
  column, max 720px, 16px text, normal heading styles, links in gold.
- **404**: "This square is empty." and a "Back to home" button.

`src/site/config.ts` holds: `youtubeUrl`, `patreonUrl`, `PREMIUM = { priceLabel: null, patreonUrl: null }`,
`contactEmail`. All `null` for now with a `// TODO: fill in` comment.

---

## 10. `index.html` and head tags

Title "Chesslitics: chess, but something is wrong", meta description "Play the game modes from the
Chesslitics YouTube channel: inflation, Verity, No Nut November and more, right in your browser.",
`theme-color` `#242623`, favicons from `public/assets/brand/` (`favicon-32.png`, `favicon-192.png`,
`apple-touch-icon.png`), Open Graph and Twitter card tags using `site/og` (or the logo icon until it
exists).

---

## 11. Finish

- Update `README.md`: new page structure, the registry ("how to add a game to the site"), the new asset
  slots and their fallbacks, `config.ts` values to fill in.
- Run `npm run typecheck`, `npm test`, `npm run build`. Fix everything until all three pass.
- Then list for me: what you built, anything you couldn't do or decided yourself, and the files I need
  to fill in (`config.ts`, video URLs, missing art).
