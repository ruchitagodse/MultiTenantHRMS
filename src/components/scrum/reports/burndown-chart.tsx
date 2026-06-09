'use client';

import { formatDisplayDate } from '@/shared/config/date-display';

type BurndownChartPoint = {
  date: string;
  idealRemaining: number;
  actualRemaining: number;
};

type BurndownChartProps = {
  points: BurndownChartPoint[];
  showHeader?: boolean;
  showHeaderCopy?: boolean;
};

const CHART_WIDTH = 760;
const CHART_HEIGHT = 340;
const PADDING = { top: 24, right: 24, bottom: 52, left: 52 };

const X_AXIS_LABEL_LIMIT = 6;

const formatAxisDate = (value: string) => {
  const formatted = formatDisplayDate(value, value);
  const [day, month] = formatted.split('-');

  if (!day || !month) {
    return value;
  }

  return `${day} ${month}`;
};

const roundUpToStep = (value: number) => {
  if (value <= 10) {
    return 10;
  }

  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = value / magnitude <= 2 ? magnitude / 2 : magnitude;

  return Math.ceil(value / step) * step;
};

const buildPolyline = (
  points: BurndownChartPoint[],
  getX: (index: number) => number,
  getY: (value: number) => number,
  valueKey: 'idealRemaining' | 'actualRemaining'
) =>
  points
    .map((point, index) => `${String(getX(index))},${String(getY(point[valueKey]))}`)
    .join(' ');

export function BurndownChart({
  points,
  showHeader = true,
  showHeaderCopy = true
}: BurndownChartProps) {
  if (!points.length) {
    return null;
  }

  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right;
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;
  const maxY = roundUpToStep(
    Math.max(
      1,
      ...points.flatMap((point) => [point.idealRemaining, point.actualRemaining])
    )
  );
  const yStepCount = 5;
  const xTickInterval =
    points.length > X_AXIS_LABEL_LIMIT
      ? Math.ceil(points.length / X_AXIS_LABEL_LIMIT)
      : 1;
  const latestPoint = points.at(-1);
  if (!latestPoint) {
    return null;
  }
  const variance = Number((latestPoint.actualRemaining - latestPoint.idealRemaining).toFixed(1));
  const varianceTone =
    variance <= 0
      ? 'text-emerald-700 bg-emerald-50 border-emerald-100'
      : 'text-rose-700 bg-rose-50 border-rose-100';

  const getX = (index: number) =>
    PADDING.left + (plotWidth * index) / Math.max(points.length - 1, 1);
  const getY = (value: number) =>
    PADDING.top + plotHeight - (value / maxY) * plotHeight;

  const idealPolyline = buildPolyline(points, getX, getY, 'idealRemaining');
  const actualPolyline = buildPolyline(points, getX, getY, 'actualRemaining');
  const yAxisTicks = Array.from({ length: yStepCount + 1 }, (_, index) => {
    const value = Number(((maxY * (yStepCount - index)) / yStepCount).toFixed(1));
    return {
      value,
      y: PADDING.top + (plotHeight * index) / yStepCount
    };
  });
  const xAxisTicks = points.filter((_, index) =>
    index === 0 || index === points.length - 1 || index % xTickInterval === 0
  );

  return (
    <div className="space-y-4">
      {showHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {showHeaderCopy ? (
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Burndown Chart</h3>
              <p className="text-sm text-[color:var(--text-muted)]">
                Ideal and actual remaining scope through the active sprint.
              </p>
            </div>
          ) : (
            <div aria-hidden="true" />
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-sky-700">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
              Ideal
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-rose-100 bg-rose-50 px-3 py-1 text-rose-700">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              Actual
            </span>
            <span className={`inline-flex items-center rounded-full border px-3 py-1 normal-case tracking-normal ${varianceTone}`}>
              Variance {variance > 0 ? '+' : ''}{variance} pts
            </span>
          </div>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-[28px] bg-slate-50/80 p-4">
        <svg
          viewBox={`0 0 ${String(CHART_WIDTH)} ${String(CHART_HEIGHT)}`}
          className="h-auto min-w-[680px] w-full"
          role="img"
          aria-label="Burndown chart showing ideal and actual remaining scope"
        >
          <rect
            x="0"
            y="0"
            width={CHART_WIDTH}
            height={CHART_HEIGHT}
            rx="24"
            fill="#ffffff"
          />
          <rect
            x={PADDING.left}
            y={PADDING.top}
            width={plotWidth}
            height={plotHeight}
            rx="20"
            fill="#f8fafc"
          />

          {yAxisTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={PADDING.left}
                y1={tick.y}
                x2={CHART_WIDTH - PADDING.right}
                y2={tick.y}
                stroke="#dbeafe"
                strokeDasharray="4 6"
              />
              <text
                x={PADDING.left - 10}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="12"
                fill="#64748b"
              >
                {tick.value}
              </text>
            </g>
          ))}

          {points.map((point, index) => (
            <line
              key={`${point.date}:guide`}
              x1={getX(index)}
              y1={PADDING.top}
              x2={getX(index)}
              y2={CHART_HEIGHT - PADDING.bottom}
              stroke="#eef2ff"
            />
          ))}

          <line
            x1={PADDING.left}
            y1={PADDING.top}
            x2={PADDING.left}
            y2={CHART_HEIGHT - PADDING.bottom}
            stroke="#cbd5e1"
          />
          <line
            x1={PADDING.left}
            y1={CHART_HEIGHT - PADDING.bottom}
            x2={CHART_WIDTH - PADDING.right}
            y2={CHART_HEIGHT - PADDING.bottom}
            stroke="#cbd5e1"
          />

          <polyline
            fill="none"
            stroke="#60a5fa"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={idealPolyline}
          />
          <polyline
            fill="none"
            stroke="#fb7185"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={actualPolyline}
          />

          {points.map((point, index) => (
            <circle
              key={`${point.date}:ideal`}
              cx={getX(index)}
              cy={getY(point.idealRemaining)}
              r="3.5"
              fill="#60a5fa"
            />
          ))}

          {points.map((point, index) => (
            <circle
              key={`${point.date}:actual`}
              cx={getX(index)}
              cy={getY(point.actualRemaining)}
              r="4.5"
              fill="#fb7185"
            />
          ))}

          {xAxisTicks.map((point) => {
            const index = points.findIndex((entry) => entry.date === point.date);
            return (
              <text
                key={`${point.date}:label`}
                x={getX(index)}
                y={CHART_HEIGHT - PADDING.bottom + 24}
                textAnchor="middle"
                fontSize="12"
                fill="#64748b"
              >
                {formatAxisDate(point.date)}
              </text>
            );
          })}

          <text
            x={PADDING.left - 36}
            y={PADDING.top + plotHeight / 2}
            textAnchor="middle"
            fontSize="12"
            fill="#475569"
            transform={`rotate(-90 ${String(PADDING.left - 36)} ${String(PADDING.top + plotHeight / 2)})`}
          >
            Remaining points
          </text>
          <text
            x={PADDING.left + plotWidth / 2}
            y={CHART_HEIGHT - 10}
            textAnchor="middle"
            fontSize="12"
            fill="#475569"
          >
            Sprint timeline
          </text>
        </svg>
      </div>
    </div>
  );
}
