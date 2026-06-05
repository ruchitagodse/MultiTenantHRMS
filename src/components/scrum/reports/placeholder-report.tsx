'use client';

import { SectionCard } from '@/components/ui/workspace-primitives';

type PlaceholderReportProps = {
  title: string;
  description: string;
};

export function PlaceholderReport({ title, description }: PlaceholderReportProps) {
  return (
    <SectionCard
      title={title}
      description={description}
    >
      <p className="text-sm text-[color:var(--text-muted)]">
        This report workspace section is scaffolded and ready for the next implementation slice.
      </p>
    </SectionCard>
  );
}
