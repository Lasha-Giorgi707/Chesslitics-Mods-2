import { Link } from 'react-router';
import { useTitle } from '../ui';

export function NotFoundPage() {
  useTitle('Not found');
  return (
    <div className="page page-narrow">
      <h1 className="page-title">This square is empty.</h1>
      <div className="btn-row">
        <Link to="/" className="btn-primary">
          Back to home
        </Link>
      </div>
    </div>
  );
}
