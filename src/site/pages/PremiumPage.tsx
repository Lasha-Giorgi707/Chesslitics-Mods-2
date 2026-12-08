import { Check, Minus } from 'lucide-react';
import { Link } from 'react-router';
import { PREMIUM } from '../config';
import { ExternalLink, useTitle } from '../ui';

const ROWS: { label: string; free: boolean }[] = [
  { label: 'Chess, but there’s inflation', free: true },
  { label: 'Chess, but Verity helps me', free: true },
  { label: 'Chess, but it’s No Nut November', free: true },
  { label: 'Zombie Apocalypse', free: false },
  { label: 'Area 51', free: false },
  { label: 'Minecraft', free: false },
  { label: 'New modes on video day', free: false },
];

const Yes = () => <Check size={18} strokeWidth={3} className="check" aria-label="Included" />;
const No = () => <Minus size={18} strokeWidth={2} className="no" aria-label="Not included" />;

export function PremiumPage() {
  useTitle('Premium');
  return (
    <div className="page page-narrow">
      <h1 className="page-title">Chesslitics Premium</h1>
      <p className="lead">Free games stay free. Premium unlocks the army games and every new mode the day its video drops.</p>
      <table className="compare">
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Feature</span>
            </th>
            <th scope="col">Free</th>
            <th scope="col">Premium</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.free ? <Yes /> : <No />}</td>
              <td>
                <Yes />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="price">{PREMIUM.priceLabel ?? 'Pricing coming soon'}</div>
      <div className="btn-row">
        {PREMIUM.patreonUrl ? (
          <ExternalLink href={PREMIUM.patreonUrl} className="btn-primary">
            Join on Patreon
          </ExternalLink>
        ) : (
          <button className="btn-primary" disabled>
            Coming soon
          </button>
        )}
      </div>
      <p className="small-link">
        <Link to="/refunds">Refund Policy</Link>
      </p>
    </div>
  );
}
