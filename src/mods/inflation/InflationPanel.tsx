import { useEffect, useRef, useState } from 'react';
import type { Color, PieceType } from '../../core/types';
import { Avatar, PieceArt } from '../../ui/Art';
import { useAnimatedNumber } from '../../ui/hooks';
import { INF, PRICE_ORDER, formatCoins, formatMultiplier, multiplier, priceTenths, type Coins } from './rules';
import type { Delta } from './useInflationGame';

export interface WalletView {
  color: Color;
  avatar: string;
  label: string;
  value: Coins; // displayed target (tenths)
  start: Coins;
  deltas: Delta[];
  draining: boolean;
}

interface Props {
  n: number;
  moveNumber: number;
  wallets: [WalletView, WalletView]; // bot first, then player
  compact: boolean;
}

function TrendIcon() {
  return (
    <svg className="trend-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 17l6-6 4 4 7-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 8h6v6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Price({ n, type }: { n: number; type: PieceType }) {
  const v = useAnimatedNumber(priceTenths(type, n), 600);
  return (
    <div className="mini-price">
      <div className="mini-piece">
        <PieceArt color="w" type={type} />
      </div>
      <span>{formatCoins(Math.round(v))}</span>
    </div>
  );
}

/** A coin wallet: pill + bar. `inline` (phones) sits in the player's name row, so it has no avatar of its own. */
export function Wallet({ w, inline = false }: { w: WalletView; inline?: boolean }) {
  const target = w.value === INF ? Infinity : w.value;
  const v = useAnimatedNumber(target, w.draining ? 700 : 450);
  const shown: Coins = w.value === INF ? INF : Math.round(v);
  let ratio = 1;
  if (w.value !== INF && w.start !== INF && w.start > 0) ratio = Math.max(0, Math.min(1, (shown as number) / w.start));
  const level = ratio < 0.25 ? 'red' : ratio < 0.5 ? 'orange' : 'gold';
  return (
    <div className={`wallet${inline ? ' wallet-inline' : ''}`}>
      {!inline && <Avatar name={w.avatar} className="wallet-avatar" />}
      <div className="wallet-pill" data-wallet={w.color}>
        <span className="coin" aria-hidden="true" />
        <span className="wallet-num">{formatCoins(shown)}</span>
        {w.deltas.map((d) => (
          <span key={d.id} className={`wallet-delta ${d.kind}`}>
            {d.text}
          </span>
        ))}
      </div>
      <div className={`wallet-bar${w.draining ? ' draining' : ''}`} aria-label={`${w.label} coins`}>
        <div className={`wallet-fill ${level}`} style={{ transform: `scaleX(${ratio})` }} />
      </div>
    </div>
  );
}

export function InflationPanel({ n, moveNumber, wallets, compact }: Props) {
  const mult = useAnimatedNumber(multiplier(n), 600);
  const [pill, setPill] = useState(0);
  const prevN = useRef(n);
  useEffect(() => {
    if (n > prevN.current) setPill((k) => k + 1);
    prevN.current = n;
  }, [n]);

  return (
    <section className={`inflation-panel${compact ? ' compact' : ''}`} aria-label="Inflation">
      <header className="ip-head">
        <div className="ip-title">
          <TrendIcon />
          <span>INFLATION</span>
        </div>
        <div className="ip-chip">MOVE {moveNumber}</div>
      </header>
      <div className="ip-mult-row">
        <div className="ip-mult">{formatMultiplier(mult)}</div>
        {compact && <div className="ip-move">Move {moveNumber}</div>}
        {pill > 0 && (
          <div key={pill} className="ip-pill">
            +10%
          </div>
        )}
      </div>
      <div className="ip-prices">
        {PRICE_ORDER.map((t) => (
          <Price key={t} n={n} type={t} />
        ))}
      </div>
      {/* phones show each wallet in its player's name row instead */}
      {!compact && (
        <div className="ip-wallets">
          {wallets.map((w) => (
            <Wallet key={w.color} w={w} />
          ))}
        </div>
      )}
    </section>
  );
}
