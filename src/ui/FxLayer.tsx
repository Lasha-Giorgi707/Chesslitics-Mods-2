// Floating "+X.X" coins that fly from a capture square to the capturer's wallet.
import { useLayoutEffect, useRef } from 'react';
import type { FlyingCoin } from '../mods/inflation/useInflationGame';

function Coin({ coin, host }: { coin: FlyingCoin; host: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const hostRect = host.getBoundingClientRect();
    const k = host.offsetWidth / hostRect.width || 1; // undo stage scale
    const sq = host.querySelector(`.sq[data-sq="${coin.square}"]`)?.getBoundingClientRect();
    const wallet = host.querySelector(`[data-wallet="${coin.color}"]`)?.getBoundingClientRect();
    if (!sq || !wallet) return;
    const x0 = (sq.left + sq.width / 2 - hostRect.left) * k;
    const y0 = (sq.top + sq.height / 2 - hostRect.top) * k;
    const x1 = (wallet.left + wallet.width / 2 - hostRect.left) * k;
    const y1 = (wallet.top + wallet.height / 2 - hostRect.top) * k;
    el.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) translate(-50%, -50%) scale(.6)`, opacity: 0 },
        { transform: `translate(${x0}px, ${y0 - 40 / k}px) translate(-50%, -50%) scale(1.15)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${x1}px, ${y1}px) translate(-50%, -50%) scale(.8)`, opacity: 0.9 },
      ],
      { duration: 600, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' },
    );
  }, []);
  return (
    <div ref={ref} className="fly-coin">
      <span className="coin" aria-hidden="true" />
      {coin.text}
    </div>
  );
}

export function FxLayer({ coins, host }: { coins: FlyingCoin[]; host: HTMLElement | null }) {
  if (!host) return null;
  return (
    <div className="fx-layer" aria-hidden="true">
      {coins.map((c) => (
        <Coin key={c.id} coin={c} host={host} />
      ))}
    </div>
  );
}
