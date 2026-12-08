// "From the channel" on the home page. Thumbnails: public/assets/site/thumbs/<id>.*, else the game's cover.
import type { GameId } from './games';

export type Video = { id: string; title: string; gameId: GameId; url: string | null };

// The "Watch on YouTube" link stays hidden while `url` is null.
export const VIDEOS: readonly Video[] = [
  { id: 'area51', title: 'Chess, but my pieces are Area 51 aliens', gameId: 'area51', url: 'https://www.youtube.com/watch?v=nEnsCuYNKS4' },
  { id: 'zombie', title: 'Chess, but it’s a zombie apocalypse', gameId: 'zombie', url: 'https://www.youtube.com/watch?v=sZQu5zuKX9w' },
  { id: 'nnn', title: 'Chess, but it’s No Nut November', gameId: 'nnn', url: 'https://www.youtube.com/watch?v=Nv6vBLE4VFs' },
  { id: 'verity', title: 'Chess, but Verity helps me', gameId: 'verity', url: 'https://www.youtube.com/watch?v=iBncu1Kk5yE' },
  { id: 'inflation', title: 'Chess, but there’s inflation', gameId: 'inflation', url: 'https://www.youtube.com/watch?v=ZN3iyibdJ_U' },
];
