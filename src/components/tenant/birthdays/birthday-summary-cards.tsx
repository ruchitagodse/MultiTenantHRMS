import { StatCard } from '@/components/ui/workspace-primitives';
import type { BirthdaySummary } from '@/modules/birthdays';

export function BirthdaySummaryCards({ data, onSelect }: { data: BirthdaySummary; onSelect: (tab: 'today' | 'upcoming') => void }) {
  return (
    <div className="grid gap-4 xl:grid-cols-4">
      <StatCard label="Today birthdays" value={String(data.today.length)} hint="Employees with birthdays today." tone="brand" onClick={() => { onSelect('today'); }} />
      <StatCard label="Today anniversaries" value={String(data.anniversariesToday.length)} hint="Employees completing work milestones today." tone="success" onClick={() => { onSelect('today'); }} />
      <StatCard label="Upcoming birthdays" value={String(data.upcoming.length)} hint="Birthdays inside the look-ahead window." tone="neutral" onClick={() => { onSelect('upcoming'); }} />
      <StatCard label="Upcoming anniversaries" value={String(data.anniversariesUpcoming.length)} hint={`${String(data.settings.upcomingDays)} day look-ahead window.`} tone="warning" onClick={() => { onSelect('upcoming'); }} />
    </div>
  );
}
