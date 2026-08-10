import type { ComponentPropsWithoutRef } from 'react';

/**
 * Shared date control used by tenant forms. Keeping the native date input
 * preserves browser validation and sends values in the ISO yyyy-mm-dd format
 * expected by the API.
 */
export function FormattedDateInput(props: ComponentPropsWithoutRef<'input'>) {
  return <input type="date" {...props} />;
}
