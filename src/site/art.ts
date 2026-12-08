// Site artwork slots, looked up in the build-time asset manifest: a missing file never requests anything.
import manifest from 'virtual:assets';

/** URL of an asset slot like 'site/covers/inflation' or 'brand/logo-icon', or undefined if no file exists. */
export function slotUrl(slot: string): string | undefined {
  const i = slot.lastIndexOf('/');
  return manifest[slot.slice(0, i)]?.[slot.slice(i + 1)];
}
