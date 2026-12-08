// The existing licenses page, inside the site layout. Lazy-loaded.
import { Licenses } from '../../ui/Licenses';
import { useTitle } from '../ui';

export default function LicensesPage() {
  useTitle('Licenses');
  return <Licenses />;
}
