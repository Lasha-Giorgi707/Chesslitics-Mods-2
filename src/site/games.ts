// The game registry: one list drives the sidebar, the home page, the games library and the game page.
// Adding a game to the site = one entry here + its folder in src/mods/<id>/ (+ a loader in gameLoaders.ts
// once it is live). Pure data: no imports, so tests and site pages can read it without loading any game.

export type GameId = 'inflation' | 'verity' | 'nnn' | 'zombie' | 'area51' | 'minecraft';

export type GameEntry = {
  id: GameId;
  /** "Chess, but there's " + "inflation" (+ after). The highlight is drawn in `accent`. */
  title: { before: string; highlight: string; after?: string };
  /** Sidebar label. */
  shortName: string;
  /** CSS colour of the highlighted word and the card hover border. */
  accent: string;
  /** One line, for cards. */
  tagline: string;
  /** 2–3 sentences, for the game page. */
  description: string;
  status: 'live' | 'soon';
  tier: 'free' | 'premium';
  /** Reserved for online play (not built yet). */
  online: false;
  /** YouTube link; null until filled in. */
  videoUrl: string | null;
  /** Asset slot names (public/assets/<slot>.*); see src/site/art.ts for the fallbacks. */
  art: { cover: string; icon: string };
};

// The first three accents are the colours already used in src/ui/styles.css (.gold, .verity-yellow, .nnn-red).
export const GAMES: readonly GameEntry[] = [
  {
    id: 'inflation',
    title: { before: 'Chess, but there’s ', highlight: 'inflation' },
    shortName: 'Inflation',
    accent: '#f0c040',
    tagline: 'Every move costs coins and prices rise 10% every move. Go broke and you lose.',
    description:
      'Every move costs coins, and prices go up 10% every full move. Captures pay you the piece’s price, and if you can’t afford a single legal move, you lose. Three bots, from broke Debtin to King Inflatin with an infinite treasury.',
    status: 'live',
    tier: 'free',
    online: false,
    videoUrl: 'https://www.youtube.com/watch?v=ZN3iyibdJ_U',
    art: { cover: 'site/covers/inflation', icon: 'avatars/king-inflatin' },
  },
  {
    id: 'verity',
    title: { before: 'Chess, but ', highlight: 'Verity', after: ' helps me' },
    shortName: 'Verity',
    accent: '#ffd61e',
    tagline: 'A smiley friend sits on the board. The bot can’t see him. What could go wrong?',
    description:
      'Verity sits on the board, and the bot can’t see him. In the first mode he helps you for three days, then he gets hungry. In the second, he’s a monster from move one and eats anything he reaches.',
    status: 'live',
    tier: 'free',
    online: false,
    videoUrl: 'https://www.youtube.com/watch?v=iBncu1Kk5yE',
    art: { cover: 'site/covers/verity', icon: 'verity/verity-friendly' },
  },
  {
    id: 'nnn',
    title: { before: 'Chess, but it’s ', highlight: 'No Nut November' },
    shortName: 'No Nut November',
    accent: '#ff6b5e',
    tagline: 'Black has 7 queens. Your Gigachad fumbles every queen he lands next to. December is coming.',
    description:
      'You’re White with Gigachad instead of a queen. Black has seven queens, and every queen Gigachad lands next to gets fumbled into a pawn. On December 1st his zone gets bigger.',
    status: 'live',
    tier: 'free',
    online: false,
    videoUrl: 'https://www.youtube.com/watch?v=Nv6vBLE4VFs',
    art: { cover: 'site/covers/nnn', icon: 'nnn/gigachad-white' },
  },
  {
    id: 'zombie',
    title: { before: 'Chess, but it’s a ', highlight: 'zombie apocalypse' },
    shortName: 'Zombie Apocalypse',
    accent: '#8fc23f',
    tagline: 'Five waves of zombie pieces with real superpowers. Can the dead win?',
    description:
      'Each wave replaces your pieces with a new zombie: the Frostbitten, the Stitcher and his hook, the Scorched, the Brute and the Parasite boss. Coming soon for Premium.',
    status: 'soon',
    tier: 'premium',
    online: false,
    videoUrl: 'https://www.youtube.com/watch?v=sZQu5zuKX9w',
    art: { cover: 'site/covers/zombie', icon: 'zombie/brute' },
  },
  {
    id: 'area51',
    title: { before: 'Chess, but my pieces are ', highlight: 'Area 51 aliens' },
    shortName: 'Area 51',
    accent: '#5fe08a',
    tagline: 'Clones, the Maw, the Watcher, a UFO and an egg that hatches into the Overlord.',
    description: 'Your army is straight out of Area 51, and the bot only sees normal pieces. Coming soon for Premium.',
    status: 'soon',
    tier: 'premium',
    online: false,
    videoUrl: 'https://www.youtube.com/watch?v=nEnsCuYNKS4',
    art: { cover: 'site/covers/area51', icon: 'area51/overlord' },
  },
  {
    id: 'minecraft',
    title: { before: 'Chess, but it’s ', highlight: 'Minecraft' },
    shortName: 'Minecraft',
    accent: '#7cbd4b',
    tagline: 'Chicken jockeys, spiders, skeletons, creepers and a dragon egg. In the works.',
    description: 'Every piece is a Minecraft mob with its own power. Coming soon for Premium.',
    status: 'soon',
    tier: 'premium',
    online: false,
    videoUrl: null,
    // No art yet: both slots fall back to the gold "?" card.
    art: { cover: 'site/covers/minecraft', icon: 'site/covers/minecraft' },
  },
];

export const FEATURED_GAME_ID: GameId = 'inflation';

export const getGame = (id: string | undefined): GameEntry | undefined => GAMES.find((g) => g.id === id);

/** "Chess, but there’s inflation" as plain text (alt text, document titles). */
export const plainTitle = (g: GameEntry) => g.title.before + g.title.highlight + (g.title.after ?? '');
