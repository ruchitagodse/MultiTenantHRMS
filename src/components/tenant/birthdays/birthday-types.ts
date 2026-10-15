import type { BirthdaySummary } from '@/modules/birthdays';

export type BirthdaySettings = BirthdaySummary['settings'];
export type BirthdayRecord = BirthdaySummary['today'][number];
export type CelebrationEvent = BirthdaySummary['eventsToday'][number];
export type CelebrationKind = 'birthday' | 'work_anniversary';
export type CelebrationRow = BirthdayRecord & { celebrationType?: CelebrationKind };
export type CelebrationAssetType = 'birthday_card' | 'work_anniversary_card';

export type BirthdayFilters = {
  departments: Array<{ id: string; name: string }>;
  offices: string[];
  officeOptions: Array<{ id: string; name: string }>;
  jobTitles: string[];
};

export type SettingsForm = {
  enabled: boolean;
  employeeVisibility: BirthdaySettings['employeeVisibility'];
  hrVisibilityEnabled: boolean;
  upcomingDays: number;
  inAppNotificationsEnabled: boolean;
  emailGreetingsEnabled: boolean;
};

export type BirthdayManagerProps = {
  initialData: BirthdaySummary;
  filters: BirthdayFilters;
};
