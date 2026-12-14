import { useMemo } from 'react';
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Target, Compass } from 'lucide-react';
import type { SkillQuarter } from '../../types/skillDashboard';
import {
  formatSkillLevel,
  formatSkillGap,
  getGapBadgeClass,
} from '../../utils/skillDashboardFormat';

export interface SkillRadarItem {
  groupId: string;
  groupName: string;
  targetLevel: number | null;
  actualLevel: number | null;
  gap: number | null;
}

export interface SkillRadarChartProps {
  radar: SkillRadarItem[];
  selectedGroupId: string | null;
  onSelectGroup: (groupId: string) => void;
  year?: number;
  quarter?: SkillQuarter;
}

interface CustomTickProps {
  x?: number | string;
  y?: number | string;
  cx?: number;
  cy?: number;
  payload?: { value: string; index: number };
  index?: number;
  textAnchor?: 'inherit' | 'start' | 'middle' | 'end';
}

interface CustomDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  key?: React.Key | null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SkillRadarItem }>;
  year?: number;
  quarter?: SkillQuarter;
}

export function CustomRadarTooltip({ active, payload, year, quarter }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div
      data-testid={`radar-tooltip-${item.groupId}`}
      className="bg-slate-900/95 text-white rounded-lg p-3 text-xs shadow-xl border border-slate-700/80 min-w-[200px] pointer-events-none backdrop-blur-xs"
    >
      <div className="font-bold text-slate-100 pb-1.5 mb-2 border-b border-slate-700/60 flex items-center justify-between gap-2">
        <span className="truncate">{item.groupName}</span>
        {year && quarter && (
          <span className="text-[10px] text-slate-400 font-normal shrink-0">
            ({year} - {quarter}) &darr;
          </span>
        )}
      </div>
      <div className="space-y-1.5 font-mono">
        <div className="flex items-center justify-between gap-4 text-slate-300">
          <span className="font-sans text-slate-400">Target Level:</span>
          <span className="font-bold text-white">{formatSkillLevel(item.targetLevel)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 text-slate-300">
          <span className="font-sans text-slate-400">Actual Level:</span>
          <span className="font-bold text-white">{formatSkillLevel(item.actualLevel)}</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800">
          <span className="font-sans text-slate-400">Gap:</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-bold border ${getGapBadgeClass(
              item.gap
            )}`}
          >
            {formatSkillGap(item.gap)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function SkillRadarChart({
  radar = [],
  selectedGroupId,
  onSelectGroup,
  year,
  quarter,
}: SkillRadarChartProps) {
  const isEmpty =
    !radar ||
    radar.length === 0 ||
    radar.every((item) => item.actualLevel === null || item.actualLevel === undefined);

  const chartData = useMemo(() => {
    return radar.map((item) => ({
      ...item,
      target: item.targetLevel ?? 0,
      actual: item.actualLevel ?? 0,
    }));
  }, [radar]);

  if (isEmpty) {
    return (
      <div className="flex flex-col h-full">
        {/* Header section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-gray-900">Radar Chart: Target vs Actual Level</h2>

          </div>
        </div>

        {/* Empty state container */}
        <div
          data-testid="skill-radar-empty"
          className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-[300px] bg-gray-50/50 rounded-lg border border-dashed border-gray-200"
        >
          <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 mb-3">
            <Compass className="w-6 h-6 text-gray-400" />
          </div>
          <h4 className="text-sm font-semibold text-gray-800 mb-1">
            No assessment data for Radar Chart
          </h4>
          <p className="text-xs text-gray-500 max-w-xs leading-relaxed">
            Complete skill assessments for this period to visualize Target vs. Actual competency levels.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="skill-radar-chart" className="flex flex-col h-full">
      {/* Header section with title and legend matching design */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">Radar Chart: Target vs Actual Level</h2>

        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 text-xs font-semibold self-end sm:self-auto">
          <div className="flex items-center gap-1.5 text-indigo-600">
            <span className="inline-block w-4 border-t-2 border-dashed border-indigo-600" />
            <span>Target Level</span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-600">
            <span className="inline-block w-3 h-3 rounded-xs bg-emerald-500" />
            <span>Actual Level</span>
          </div>
        </div>
      </div>

      {/* Radar Chart Container */}
      <div
        tabIndex={0}
        className="w-full h-[340px] flex items-center justify-center overflow-hidden border border-transparent focus:border-gray-900 focus-within:border-gray-900 outline-none [&_*]:outline-none"
      >
        <ResponsiveContainer
          width="100%"
          height={340}
          initialDimension={{ width: 480, height: 320 }}
        >
          <RadarChart cx="50%" cy="50%" outerRadius="72%" data={chartData} accessibilityLayer={false}>
            <PolarGrid stroke="#e5e7eb" strokeDasharray="3 3" />
            <PolarAngleAxis
              dataKey="groupName"
              tick={(props: CustomTickProps) => {
                const itemIndex = props.payload?.index ?? props.index ?? 0;
                const item = radar[itemIndex];
                if (!item) return null;

                const isSelected = item.groupId === selectedGroupId;
                const formattedActual = formatSkillLevel(item.actualLevel);
                const formattedTarget = formatSkillLevel(item.targetLevel);
                const x = props.x ?? 0;
                const y = props.y ?? 0;

                return (
                  <g
                    data-testid={`radar-group-tick-${item.groupId}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectGroup(item.groupId);
                    }}
                    className="cursor-pointer select-none group"
                    style={{ cursor: 'pointer' }}
                  >
                    <text
                      x={x}
                      y={y}
                      textAnchor={props.textAnchor || 'middle'}
                      fontSize={11}
                      fontWeight={isSelected ? 700 : 500}
                      fill={isSelected ? '#4338ca' : '#374151'}
                    >
                      {isSelected ? (
                        <>
                          <tspan x={x} dy="-0.2em" fill="#4338ca" fontWeight={700}>
                            &#9733; {item.groupName}
                          </tspan>
                          <tspan
                            x={x}
                            dy="1.25em"
                            fill={item.gap !== null && item.gap < 0 ? '#dc2626' : '#059669'}
                            fontSize={10}
                            fontWeight={700}
                          >
                            Actual {formattedActual} / Target {formattedTarget}
                          </tspan>
                        </>
                      ) : (
                        <tspan x={x} dy="0.3em">
                          {item.groupName} ({formattedActual} / {formattedTarget})
                        </tspan>
                      )}
                    </text>
                  </g>
                );
              }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 5]}
              tickCount={6}
              stroke="#9ca3af"
              fontSize={10}
            />
            <Radar
              name="Target Level"
              dataKey="target"
              stroke="#6366f1"
              strokeDasharray="4 4"
              strokeWidth={2}
              fill="none"
              dot={{ r: 3.5, fill: '#6366f1' }}
            />
            <Radar
              name="Actual Level"
              dataKey="actual"
              stroke="#10b981"
              strokeWidth={2}
              fill="#10b981"
              fillOpacity={0.25}
              dot={(dotProps: CustomDotProps) => {
                const item = typeof dotProps.index === 'number' ? radar[dotProps.index] : undefined;
                const isSelected = item && item.groupId === selectedGroupId;
                return (
                  <circle
                    key={`actual-dot-${dotProps.index ?? dotProps.key}`}
                    cx={dotProps.cx}
                    cy={dotProps.cy}
                    r={isSelected ? 6 : 4}
                    fill={isSelected ? '#dc2626' : '#10b981'}
                    stroke={isSelected ? '#ffffff' : '#10b981'}
                    strokeWidth={isSelected ? 2 : 1}
                  />
                );
              }}
            />
            <Tooltip content={<CustomRadarTooltip year={year} quarter={quarter} />} />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      {/* Quick Select Group Pills for accessibility and reliable keyboard/click testing */}
      <div className="mt-3 pt-3 border-t border-gray-100 flex flex-wrap items-center gap-1.5 justify-center">
        <span className="text-[11px] font-semibold text-gray-500 mr-1">Quick Select:</span>
        {radar.map((item) => {
          const isSelected = item.groupId === selectedGroupId;
          return (
            <button
              key={item.groupId}
              type="button"
              data-testid={`radar-group-pill-${item.groupId}`}
              onClick={() => onSelectGroup(item.groupId)}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 border ${isSelected
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs ring-2 ring-indigo-200'
                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100 hover:border-gray-300'
                }`}
            >
              <span>{item.groupName}</span>
              <span
                className={`text-[10px] px-1 rounded ${isSelected ? 'bg-indigo-700 text-indigo-100' : 'bg-gray-200/70 text-gray-600'
                  }`}
              >
                {formatSkillLevel(item.actualLevel)} / {formatSkillLevel(item.targetLevel)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

