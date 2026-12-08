// The player's profile picture, saved in this browser (localStorage `cl.avatar`; there are no accounts).
// Any picture the browser can open is centre-cropped to a square, scaled to SIZE px and stored as a data URL
// (the CSP allows data: images). Without one, the Chesslitics knight (public/assets/avatars/player.png) shows.
import { useSyncExternalStore } from 'react';

const KEY = 'cl.avatar';
const SIZE = 256;
/** Files bigger than this are refused before decoding (phone photos are well under it). */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const valid = (v: string | null): string | null => (v && /^data:image\/(webp|png|jpeg);base64,/.test(v) ? v : null);

function read(): string | null {
  try {
    return valid(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

let current: string | null = read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function save(v: string | null) {
  current = v;
  try {
    if (v) localStorage.setItem(KEY, v);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage full or blocked: it still shows until the page is closed */
  }
  emit();
}

export const getProfilePicture = (): string | null => current;

export function useProfilePicture(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getProfilePicture,
  );
}

/** Square crop in source pixels: the largest centred square. */
export function centreSquare(w: number, h: number): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h);
  return { sx: Math.round((w - side) / 2), sy: Math.round((h - side) / 2), side };
}

/** Crops, scales and saves the picture. Rejects with a message the UI can show. */
export async function setProfilePicture(file: File): Promise<void> {
  if (!file.type.startsWith('image/')) throw new Error('That file isn’t a picture.');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('That picture is too big (25 MB max).');
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error('This browser can’t open that picture. Try a JPG or PNG.');
  }
  const { sx, sy, side } = centreSquare(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Couldn’t process that picture.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, sx, sy, side, side, 0, 0, SIZE, SIZE);
  bmp.close();
  // WebP where supported (small); browsers without a WebP encoder return PNG, so fall back to JPEG.
  let url = canvas.toDataURL('image/webp', 0.85);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.88);
  save(url);
}

export function clearProfilePicture(): void {
  save(null);
}
