import { FormLabel } from '@/components/ui/workspace-primitives';
import type { BirthdaySettings, SettingsForm } from './birthday-types';

export function BirthdaySettingsForm({ value, pending, message, error, onChange, onSave }: { value: SettingsForm; pending: boolean; message: string | null; error: string | null; onChange: (value: SettingsForm) => void; onSave: () => void }) {
  const update = (patch: Partial<SettingsForm>) => { onChange({ ...value, ...patch }); };
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-900"><input type="checkbox" checked={value.enabled} disabled={pending} onChange={(event) => { update({ enabled: event.target.checked }); }} />Enable celebrations</label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-900"><input type="checkbox" checked={value.hrVisibilityEnabled} disabled={pending} onChange={(event) => { update({ hrVisibilityEnabled: event.target.checked }); }} />HR visibility</label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-900"><input type="checkbox" checked={value.inAppNotificationsEnabled} disabled={pending} onChange={(event) => { update({ inAppNotificationsEnabled: event.target.checked }); }} />In-app greetings</label>
        <div><FormLabel>ESS visibility</FormLabel><select value={value.employeeVisibility} disabled={pending} onChange={(event) => { update({ employeeVisibility: event.target.value as BirthdaySettings['employeeVisibility'] }); }} className="input-field mt-1"><option value="hidden">Hidden from ESS</option><option value="name_day_month">Name and day/month</option><option value="name_day_month_department_office">Name, day/month, department and office</option></select></div>
        <div><FormLabel>Upcoming window</FormLabel><input type="number" min={1} max={120} value={value.upcomingDays} disabled={pending} onChange={(event) => { update({ upcomingDays: Number(event.target.value) }); }} className="input-field mt-1" /></div>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-900"><input type="checkbox" checked={value.emailGreetingsEnabled} disabled={pending} onChange={(event) => { update({ emailGreetingsEnabled: event.target.checked }); }} />Email greetings</label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" className="btn-primary" disabled={pending} onClick={onSave}>{pending ? 'Saving...' : 'Save settings'}</button>{message ? <span className="text-sm text-emerald-700">{message}</span> : null}{error ? <span className="text-sm text-rose-700">{error}</span> : null}</div>
    </>
  );
}
