import { SettingsForm } from '../../ui/SettingsForm';
import { useTitle } from '../ui';

export function SettingsPage() {
  useTitle('Settings');
  return (
    <div className="page page-narrow">
      <h1 className="page-title">Settings</h1>
      <SettingsForm />
    </div>
  );
}
