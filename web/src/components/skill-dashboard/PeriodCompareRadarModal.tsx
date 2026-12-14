import { useEffect } from 'react';
import { X, RotateCcw, Compass } from 'lucide-react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { SkillQuarter } from '../../types/skillDashboard';

export type PeriodCompareChartRow = {
  groupId: string;
  groupName: string;
} & Partial<Record<SkillQuarter, number>> & Partial<Record<`${SkillQuarter}Raw`, number | null>>;

const QUARTER_COLORS: Record<SkillQuarter, string> = {
  Q1: '#2563eb', Q2: '#eab308', Q3: '#22c55e', Q4: '#ef4444',
};
const ORDER: SkillQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

interface Props {
  isOpen: boolean;
  year: number;
  quarters: SkillQuarter[];
  chartData: PeriodCompareChartRow[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
}

export function CompareTooltip({ active, payload, quarters }: { active?: boolean; payload?: Array<{ payload: PeriodCompareChartRow }>; quarters: SkillQuarter[] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const sorted = ORDER.filter((quarter) => quarters.includes(quarter));
  const first = row[`${sorted[0]}Raw`];
  const last = row[`${sorted[sorted.length - 1]}Raw`];
  const difference = first == null || last == null ? '-' : (last - first).toFixed(1);
  return <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-3 text-xs text-white shadow-xl">
    <div className="mb-2 border-b border-slate-700 pb-2 font-semibold">{row.groupName}</div>
    {sorted.map((quarter) => <div key={quarter} className="flex justify-between gap-5 py-0.5">
      <span style={{ color: QUARTER_COLORS[quarter] }}>{quarter}:</span>
      <span>{row[`${quarter}Raw`] ?? '-'}</span>
    </div>)}
    <div className="mt-1 flex justify-between gap-5 border-t border-slate-700 pt-1"><span>Latest − earliest</span><span>{difference}</span></div>
  </div>;
}

export default function PeriodCompareRadarModal({ isOpen, year, quarters, chartData, loading, error, onClose, onRetry }: Props) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const orderedQuarters = ORDER.filter((quarter) => quarters.includes(quarter));
  const isEmpty = !chartData.length || chartData.every((row) => orderedQuarters.every((quarter) => row[`${quarter}Raw`] == null));
  return <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="period-compare-title" className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
      <header className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
        <div><h2 id="period-compare-title" className="text-base font-bold text-gray-900">Compare Actual Levels Across Quarters ({year})</h2>
          <p className="mt-0.5 text-xs text-gray-500">Comparing {orderedQuarters.join(', ')}</p></div>
        <button type="button" aria-label="Close comparison" onClick={onClose} className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 cursor-pointer"><X size={18} /></button>
      </header>
      <div className="overflow-y-auto px-5 py-4">
        {loading ? <div role="status" className="flex min-h-[260px] items-center justify-center text-sm text-gray-500">Loading comparison data…</div>
          : error ? <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-center"><p className="text-sm text-red-700">{error}</p><button type="button" onClick={onRetry} className="inline-flex items-center gap-2 rounded-md border border-gray-300 px-3 py-2 text-sm"><RotateCcw size={14} />Retry</button></div>
            : isEmpty ? <div className="flex min-h-[260px] flex-col items-center justify-center text-center"><Compass className="mb-3 text-gray-400" /><h3 className="font-semibold text-gray-800">No assessment data available</h3><p className="mt-1 text-sm text-gray-500">The selected quarters have no actual level data.</p></div>
              : <>
                <div className="mb-2 flex flex-wrap items-center" aria-label="Compared quarters">
                  {orderedQuarters.map((quarter, index) => (
                    <span key={quarter} className={`flex items-center py-0.5 text-sm font-semibold ${index > 0 ? 'border-l border-gray-300 pl-4 ml-4' : 'pr-4'}`} style={{ color: QUARTER_COLORS[quarter] }}>
                      <i className="mr-2 h-3 w-3 rounded-full" style={{ backgroundColor: QUARTER_COLORS[quarter] }} />
                      <span>{quarter}</span>
                      <span className="font-normal text-gray-600">: {(() => {
                        const values = chartData.map((row) => row[`${quarter}Raw`]).filter((value): value is number => value != null);
                        return values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1) : '-';
                      })()}</span>
                    </span>
                  ))}
                </div>
                <div data-testid="period-compare-chart" tabIndex={0} className="h-[340px] w-full outline-none focus:outline-none [&_*]:outline-none">
                  <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 560, height: 340 }}>
                    <RadarChart cx="50%" cy="50%" outerRadius="78%" data={chartData} accessibilityLayer={false}>
                      <PolarGrid stroke="#e5e7eb" strokeDasharray="3 3" /><PolarAngleAxis dataKey="groupName" /><PolarRadiusAxis angle={90} domain={[0, 5]} tickCount={6} />
                      {orderedQuarters.map((quarter) => <Radar key={quarter} name={quarter} dataKey={quarter} stroke={QUARTER_COLORS[quarter]} strokeWidth={2} fill={QUARTER_COLORS[quarter]} fillOpacity={0.18} dot={{ r: 4, fill: QUARTER_COLORS[quarter] }} />)}
                      <Tooltip content={<CompareTooltip quarters={orderedQuarters} />} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </>}
      </div>
    </section>
  </div>;
}
