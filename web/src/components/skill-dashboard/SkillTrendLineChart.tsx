import { useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Line,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import type { SkillQuarter, SkillQuarterlyHistoryItem } from '../../types/skillDashboard';
import {
  formatSkillLevel,
  formatSkillGap,
  getGapBadgeClass,
} from '../../utils/skillDashboardFormat';

const ALL_QUARTERS: SkillQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

export interface SkillTrendPoint {
  quarter: SkillQuarter;
  label: string;
  year: number;
  targetLevel: number | null;
  actualLevel: number | null;
  gap: number | null;
  employeeCount: number;
}

export interface SkillTrendLineChartProps {
  year: number;
  quarterlyHistory: SkillQuarterlyHistoryItem[];
  fallbackTargetLevel?: number | null;
}

export function buildQuarterlyTrendData(
  year: number,
  quarterlyHistory: SkillQuarterlyHistoryItem[],
): SkillTrendPoint[] {
  const byQuarter = new Map<SkillQuarter, SkillQuarterlyHistoryItem>();
  for (const item of quarterlyHistory) {
    if (item.period.year === year) {
      byQuarter.set(item.period.quarter, item);
    }
  }

  return ALL_QUARTERS.map((quarter) => {
    const found = byQuarter.get(quarter);
    return {
      quarter,
      label: `${quarter} ${year}`,
      year,
      targetLevel: found ? found.targetLevel : null,
      actualLevel: found ? found.actualLevel : null,
      gap: found ? found.gap : null,
      employeeCount: found ? found.employeeCount : 0,
    };
  });
}

interface TrendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SkillTrendPoint }>;
}

export function SkillTrendTooltip({ active, payload }: TrendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div
      data-testid={`skill-trend-tooltip-${point.quarter}`}
      className="bg-slate-900/95 text-white rounded-lg p-3 text-xs shadow-xl border border-slate-700/80 min-w-[180px] pointer-events-none"
    >
      <div className="font-bold text-slate-100 pb-1.5 mb-2 border-b border-slate-700/60">
        {point.label}
      </div>
      <div className="space-y-1 font-mono">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-indigo-300">Target:</span>
          <span className="font-bold text-white">{formatSkillLevel(point.targetLevel)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-emerald-300">Actual:</span>
          <span className="font-bold text-white">{formatSkillLevel(point.actualLevel)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-slate-400">Headcount:</span>
          <span className="font-bold text-white">{point.employeeCount}</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800">
          <span className="font-sans text-slate-400">Gap:</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getGapBadgeClass(
              point.gap,
            )}`}
          >
            {formatSkillGap(point.gap)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function SkillTrendLineChart({
  year,
  quarterlyHistory,
}: SkillTrendLineChartProps) {
  const data = useMemo(
    () => buildQuarterlyTrendData(year, quarterlyHistory),
    [year, quarterlyHistory],
  );

  const hasAnyData = data.some((point) => point.actualLevel !== null || point.targetLevel !== null);

  return (
    <div data-testid="skill-trend-line-chart" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <TrendingUp size={14} className="text-indigo-600" />
          <h3 className="text-xs font-bold text-gray-900">
            Quarterly Trend ({year}: Q1 – Q4)
          </h3>
        </div>
        <span className="text-[11px] text-gray-500">Target vs Actual Level</span>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-3.5">
        {!hasAnyData ? (
          <div
            data-testid="skill-trend-empty"
            className="h-44 flex items-center justify-center text-xs text-gray-500"
          >
            No quarterly assessment data recorded for {year}.
          </div>
        ) : (
          <div className="w-full h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data}
                margin={{ top: 10, right: 16, left: -16, bottom: 4 }}
                accessibilityLayer={false}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis
                  dataKey="quarter"
                  tick={{ fontSize: 11, fill: '#6b7280', fontWeight: 600 }}
                  axisLine={{ stroke: '#d1d5db' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 5]}
                  ticks={[0, 1, 2, 3, 4, 5]}
                  tick={{ fontSize: 11, fill: '#6b7280' }}
                  axisLine={{ stroke: '#d1d5db' }}
                  tickLine={false}
                />
                <Tooltip content={<SkillTrendTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                  iconType="plainline"
                />
                <Line
                  type="linear"
                  dataKey="targetLevel"
                  name="Target Level"
                  stroke="#6366f1"
                  strokeDasharray="5 5"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: '#6366f1', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                <Line
                  type="linear"
                  dataKey="actualLevel"
                  name="Actual Level"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#10b981', strokeWidth: 1.5, stroke: '#ffffff' }}
                  activeDot={{ r: 6 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
