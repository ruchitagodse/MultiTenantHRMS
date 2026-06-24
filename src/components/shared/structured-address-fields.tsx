'use client';

import type { StructuredAddressForm } from '@/shared/structured-address';

type StructuredAddressFieldsProps = {
  title: string;
  description?: string;
  value: StructuredAddressForm;
  onChange: (value: StructuredAddressForm) => void;
  disabled?: boolean;
  sameAsChecked?: boolean;
  onSameAsChange?: (checked: boolean) => void;
  sameAsLabel?: string;
};

export function StructuredAddressFields({
  title,
  description,
  value,
  onChange,
  disabled = false,
  sameAsChecked,
  onSameAsChange,
  sameAsLabel
}: StructuredAddressFieldsProps) {
  const update = (patch: Partial<StructuredAddressForm>) => {
    onChange({ ...value, ...patch });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="section-label">{title}</p>
          {description ? <p className="mt-1 text-sm text-[color:var(--text-muted)]">{description}</p> : null}
        </div>
        {typeof sameAsChecked === 'boolean' && onSameAsChange ? (
          <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
            <input
              type="checkbox"
              checked={sameAsChecked}
              onChange={(event) => {
                onSameAsChange(event.target.checked);
              }}
              className="h-4 w-4 rounded border-[color:var(--border-strong)]"
            />
            {sameAsLabel ?? 'Same as office address'}
          </label>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
          Street / house / apartment
          <input
            value={value.streetName}
            onChange={(event) => {
              update({ streetName: event.target.value });
            }}
            disabled={disabled}
            className="control-input"
            placeholder="e.g. Flat No. 302, Block B"
          />
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Landmark
          <input
            value={value.landmark}
            onChange={(event) => {
              update({ landmark: event.target.value });
            }}
            disabled={disabled}
            className="control-input"
            placeholder="e.g. Near City Mall"
          />
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          City
          <input
            value={value.city}
            onChange={(event) => {
              update({ city: event.target.value });
            }}
            disabled={disabled}
            className="control-input"
            placeholder="e.g. Bengaluru"
          />
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          State / province / region
          <input
            value={value.state}
            onChange={(event) => {
              update({ state: event.target.value });
            }}
            disabled={disabled}
            className="control-input"
            placeholder="e.g. Karnataka"
          />
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Postal code
          <input
            value={value.postalCode}
            onChange={(event) => {
              update({ postalCode: event.target.value });
            }}
            disabled={disabled}
            className="control-input"
            placeholder="e.g. 560103"
          />
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Country
          <input
            value={value.country}
            onChange={(event) => {
              update({ country: event.target.value });
            }}
            disabled={disabled}
            className="control-input"
            placeholder="e.g. India"
          />
        </label>
      </div>
    </div>
  );
}
