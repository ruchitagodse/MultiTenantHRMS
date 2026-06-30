'use client';

import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

export type CategoryBarDatum = {
  label: string;
  value: number;
  color?: string | null;
};

type CategoryBarChartProps = {
  data: CategoryBarDatum[];
  height?: number;
  emptyTitle?: string;
  emptyHint?: string;
};

export function CategoryBarChart({
  data,
  height = 200,
  emptyTitle = 'No data yet',
  emptyHint = 'Bars appear once there is data to summarize'
}: CategoryBarChartProps) {
  const [theme] = useState(() => {
    if (typeof window === 'undefined') {
      return { border: '#e6ebf2', textSoft: '#94a3b8' };
    }

    const styles = getComputedStyle(document.documentElement);
    return {
      border: styles.getPropertyValue('--border').trim() || '#e6ebf2',
      textSoft: styles.getPropertyValue('--text-soft').trim() || '#94a3b8'
    };
  });

  const hasData = data.some((datum) => datum.value > 0);

  if (!hasData) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-1 rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)]"
        style={{ height }}
      >
        <p className="text-sm font-medium text-[color:var(--text-muted)]">{emptyTitle}</p>
        <p className="text-xs text-[color:var(--text-soft)]">{emptyHint}</p>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height, color: 'var(--brand)' }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, bottom: 4, left: -12 }}>
          <CartesianGrid stroke={theme.border} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: theme.textSoft }}
            tickLine={false}
            axisLine={{ stroke: theme.border }}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: theme.textSoft }}
            tickLine={false}
            axisLine={{ stroke: theme.border }}
            width={36}
          />
          <Tooltip
            cursor={{ fill: theme.border, fillOpacity: 0.3 }}
            contentStyle={{
              borderRadius: 8,
              border: `1px solid ${theme.border}`,
              fontSize: 12
            }}
          />
          <Bar dataKey="value" name="Count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((datum) => {
              // eslint-disable-next-line @typescript-eslint/no-deprecated -- Cell is the standard Recharts API for per-bar colors
              return <Cell key={datum.label} fill={datum.color ?? 'currentColor'} />;
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
