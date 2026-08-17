'use client';

import { StatCard } from '@/components/ui/workspace-primitives';

export type AttendanceSummaryCard = {
  label: string;
  value: number;
  hint: string;
  tone: 'brand' | 'success' | 'warning' | 'neutral';
  filter: string;
};

type AttendanceSummaryCardsProps = {
  cards: AttendanceSummaryCard[];
  selectedFilter: string;
  onSelect: (filter: string) => void;
};

export function AttendanceSummaryCards({ cards, selectedFilter, onSelect }: AttendanceSummaryCardsProps) {
  return (
    <div className="grid gap-4 grid-cols-2 md:grid-cols-4 xl:grid-cols-4">
      {cards.map((card) => (
        <StatCard
          key={card.label}
          label={card.label}
          value={card.value}
          hint={card.hint}
          tone={card.tone}
          onClick={() => {
            onSelect(card.filter);
          }}
          selected={selectedFilter === card.filter}
        />
      ))}
    </div>
  );
}
