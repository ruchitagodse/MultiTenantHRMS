export const formatDate = (value: string | null) => {
  if (!value) return 'Ongoing';
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
};

export const formatMoney = (value: number | null) => {
  if (value === null) return 'Not set';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
};

export const formatRange = (min: number | null, max: number | null, suffix = '') => {
  if (min === null && max === null) return 'Not set';
  return `${min === null ? '...' : `${min}${suffix}`} to ${max === null ? '...' : `${max}${suffix}`}`;
};

export const employeeStatusLabel = (value: string) =>
  value.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');

