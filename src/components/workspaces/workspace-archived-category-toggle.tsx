'use client';

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';

export function WorkspaceArchivedCategoryToggle({ checked }: { checked: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const onChange = (nextChecked: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextChecked) {
      params.set('includeArchivedCategories', '1');
    } else {
      params.delete('includeArchivedCategories');
    }

    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname);
    });
  };

  return (
    <label className="flex items-center gap-2 text-sm text-slate-600" aria-busy={pending}>
      <input
        type="checkbox"
        checked={checked}
        disabled={pending}
        onChange={(event) => { onChange(event.target.checked); }}
        className="h-4 w-4"
      />
      <span>{pending ? 'Loading...' : 'Show archived'}</span>
    </label>
  );
}
