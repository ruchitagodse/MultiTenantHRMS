import {
  formatDisplayDateTime
} from '@/shared/config/date-display';
import { formatDateKeyInTimeZone } from '@/shared/config/timezone-date-time';

export const formatDate = (value: string | null) => {
  if (!value) return 'No due date';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No due date';

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);
};

export const formatDateTimeValue = (
  value: string | null,
  dateDisplaySettings?: Parameters<typeof formatDisplayDateTime>[2]
) => value ? formatDisplayDateTime(value, 'Not available', dateDisplaySettings) : 'Not available';

export const dateKeyInTimeZone = (value: string, timeZone: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return formatDateKeyInTimeZone(new Date(value), timeZone);
};

export const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours <= 0) return `${String(remainder)}m`;
  if (remainder === 0) return `${String(hours)}h`;
  return `${String(hours)}h ${String(remainder)}m`;
};

export const formatEstimatedMinutes = (minutes: number | null) =>
  minutes === null ? 'Not estimated' : formatMinutes(minutes);

export const labelize = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

export const priorityTone = (priority: string) => {
  switch (priority) {
    case 'urgent': return 'status-pill-warning';
    case 'high': return 'status-pill-brand';
    case 'medium': return 'status-pill-neutral';
    default: return 'status-pill-success';
  }
};

export const getTaskRibbonStyles = (task: { priority: string; status: string }) => {
  if (task.status === 'completed') {
    return { borderClass: 'border-l-emerald-600', ribbonClass: 'bg-emerald-600 text-white' };
  }
  if (task.status === 'awaiting_review' || task.status === 'review') {
    return { borderClass: 'border-l-blue-600', ribbonClass: 'bg-blue-600 text-white' };
  }
  if (task.priority === 'urgent' || task.priority === 'high') {
    return { borderClass: 'border-l-red-600', ribbonClass: 'bg-red-600 text-white' };
  }
  if (task.priority === 'medium') {
    return { borderClass: 'border-l-orange-500', ribbonClass: 'bg-orange-500 text-white' };
  }
  return { borderClass: 'border-l-slate-400', ribbonClass: 'bg-slate-400 text-white' };
};
