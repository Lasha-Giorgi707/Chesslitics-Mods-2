/// <reference types="vite/client" />

declare module 'virtual:assets' {
  /** Folder under public/assets (e.g. 'site/covers') → file name without extension → URL. */
  const manifest: {
    pieces: Record<string, string>;
    sounds: Record<string, string>;
    avatars: Record<string, string>;
    verity: Record<string, string>;
    nnn: Record<string, string>;
    [folder: string]: Record<string, string> | undefined;
  };
  export default manifest;
}
