import { StatCard } from '@/components/ui/workspace-primitives';
import type { BirthdaySummary } from '@/modules/birthdays';

export type BirthdayKpi = 'todayBirthdays' | 'todayAnniversaries' | 'upcomingBirthdays' | 'upcomingAnniversaries';

export function BirthdaySummaryCards({
  data,
  selected,
  onSelect
}: {
  data: BirthdaySummary;
  selected: BirthdayKpi | null;
  onSelect: (kpi: BirthdayKpi) => void;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-4">
      <StatCard label="Today birthdays" value={String(data.today.length)} hint="Show employees with birthdays today." tone="brand" onClick={() => { onSelect('todayBirthdays'); }} selected={selected === 'todayBirthdays'} />
      <StatCard label="Today anniversaries" value={String(data.anniversariesToday.length)} hint="Show employees completing work milestones today." tone="success" onClick={() => { onSelect('todayAnniversaries'); }} selected={selected === 'todayAnniversaries'} />
      <StatCard label="Upcoming birthdays" value={String(data.upcoming.length)} hint="Show birthdays inside the look-ahead window." tone="neutral" onClick={() => { onSelect('upcomingBirthdays'); }} selected={selected === 'upcomingBirthdays'} />
      <StatCard label="Upcoming anniversaries" value={String(data.anniversariesUpcoming.length)} hint={`${String(data.settings.upcomingDays)} day look-ahead window.`} tone="warning" onClick={() => { onSelect('upcomingAnniversaries'); }} selected={selected === 'upcomingAnniversaries'} />
    </div>
  );
}
