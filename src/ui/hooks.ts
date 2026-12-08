import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sound } from '../audio/sound';

/** Animates a number toward `target` (ease-out). Returns the in-between value. */
export function useAnimatedNumber(target: number, ms = 450): number {
  const [value, setValue] = useState(target);
  const valueRef = useRef(target);
  valueRef.current = value;
  useEffect(() => {
    if (!Number.isFinite(target)) {
      setValue(target);
      return;
    }
    const from = valueRef.current;
    if (from === target || !Number.isFinite(from)) {
      setValue(target);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(p >= 1 ? target : from + (target - from) * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

export function useMediaQuery(q: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(q);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(q).matches,
  );
}

export const useIsDesktop = () => useMediaQuery('(min-width: 1100px)');
export const useCanHover = () => useMediaQuery('(hover: hover) and (pointer: fine)');

export function useMuted(): boolean {
  return useSyncExternalStore(
    (cb) => sound.subscribe(cb),
    () => sound.muted,
  );
}

/**
 * Fits the 1920×1080 stage into its container (the content area next to the sidebar), centered and
 * letterboxed. Measured with a ResizeObserver; before the first measurement it assumes the whole window.
 */
export function useStageFit(el: HTMLElement | null, enabled: boolean): { scale: number; x: number; y: number } {
  const [box, setBox] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useLayoutEffect(() => {
    if (!enabled || !el) return;
    const measure = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, enabled]);
  const scale = Math.min(box.w / 1920, box.h / 1080);
  return { scale, x: (box.w - 1920 * scale) / 2, y: (box.h - 1080 * scale) / 2 };
}
