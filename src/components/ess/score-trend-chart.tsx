'use client';

import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

export type ScoreTrendPoint = {
  label: string;
  score: number | null;
};

type ScoreTrendChartProps = {
  points: ScoreTrendPoint[];
  height?: number;
  emptyTitle?: string;
  emptyHint?: string;
};

export function ScoreTrendChart({
  points,
  height = 180,
  emptyTitle = 'No scores yet',
  emptyHint = 'A point appears once a period has a computed score'
}: ScoreTrendChartProps) {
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

  const scored = points.filter(
    (point): point is { label: string; score: number } => point.score !== null
  );

  if (scored.length === 0) {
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

  const values = scored.map((point) => point.score);
  let min = Math.floor(Math.min(...values));
  let max = Math.ceil(Math.max(...values));
  if (min === max) {
    min -= 1;
    max += 1;
  }

  return (
    <div style={{ width: '100%', height, color: 'var(--brand)' }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 10, right: 16, bottom: 4, left: -12 }}>
          <CartesianGrid stroke={theme.border} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: theme.textSoft }}
            tickLine={false}
            axisLine={{ stroke: theme.border }}
          />
          <YAxis
            domain={[min, max]}
            tick={{ fontSize: 11, fill: theme.textSoft }}
            tickLine={false}
            axisLine={{ stroke: theme.border }}
            width={36}
          />
          <Tooltip
            cursor={{ stroke: theme.border }}
            contentStyle={{
              borderRadius: 8,
              border: `1px solid ${theme.border}`,
              fontSize: 12
            }}
          />
          <Line
            type="monotone"
            dataKey="score"
            name="Score"
            stroke="currentColor"
            strokeWidth={2.5}
            dot={{ r: 4, fill: 'currentColor', stroke: '#ffffff', strokeWidth: 2 }}
            activeDot={{ r: 5 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
