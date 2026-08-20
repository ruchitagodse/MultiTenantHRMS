import { useState } from 'react';

export function useLeaveFilterState<T>(initialFilters: T) {
  const [filters, setFilters] = useState<T>(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState<T>(initialFilters);

  return {
    filters,
    setFilters,
    appliedFilters,
    setAppliedFilters
  };
}
