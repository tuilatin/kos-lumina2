import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { toast } from 'react-hot-toast';
import type { PnlReport } from '../types/api';

const fmtMd = (v: string | null | undefined): string => {
  const n = parseFloat(v ?? '');
  return isNaN(n) ? '-' : n.toFixed(1);
};

const normalizePct = (v: string | null | undefined): number | null => {
  const n = parseFloat(v ?? '');
  if (isNaN(n)) return null;
  if (n === 0) return 0;
  return Math.abs(n) <= 1 ? n * 100 : n;
};

const fmtPct = (v: string | null | undefined): string => {
  const n = normalizePct(v);
  return n == null ? '-' : `${n.toFixed(1)}%`;
};

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function PnlReports() {
  const [data, setData] = useState<PnlReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSquads, setSelectedSquads] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [weekFrom, setWeekFrom] = useState('');
  const [weekTo, setWeekTo] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/api/pnl')
      .then(res => setData(res.data))
      .catch(err => toast.error(err?.response?.data?.error?.message || 'Failed to load PnL reports'))
      .finally(() => setLoading(false));
  }, []);

  const squads = useMemo(
    () => [...new Set(data.map(r => r.squad?.name).filter((v): v is string => Boolean(v)))].sort(),
    [data],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(r => {
      if (selectedSquads.length && !selectedSquads.includes(r.squad?.name ?? '')) return false;
      if (weekFrom && r.weekReport && r.weekReport < weekFrom) return false;
      if (weekTo && r.weekReport && r.weekReport > weekTo) return false;
      if (q) {
        const hay = `${r.project?.name ?? ''} ${r.squad?.name ?? ''} ${r.weekReport ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedSquads, weekFrom, weekTo, search]);

  const columns: DataTableColumn[] = [
    { title: 'Week', key: 'weekReport', sortKey: 'weekReport', render: r => <span className="font-mono text-sm font-semibold text-indigo-700">{(r as unknown as PnlReport).weekReport || '-'}</span> },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-48', render: r => { const row = r as unknown as PnlReport; return <span className="font-medium text-gray-800 truncate block w-48" title={row.project?.name}>{row.project?.name || '-'}</span>; } },
    { title: 'Squad', key: 'squad.name', sortKey: 'squad.name', render: r => <span className="text-sm text-gray-600">{(r as unknown as PnlReport).squad?.name || '-'}</span> },
    { title: 'Revenue (MD)', key: 'totalRevenueMd', sortKey: 'totalRevenueMd', className: 'text-right', cellClassName: 'text-right', render: r => <span className="font-mono text-sm text-green-700 font-semibold">{fmtMd((r as unknown as PnlReport).totalRevenueMd)}</span> },
    { title: 'Budget (MD)', key: 'totalBudgetMd', sortKey: 'totalBudgetMd', className: 'text-right', cellClassName: 'text-right', render: r => <span className="font-mono text-sm">{fmtMd((r as unknown as PnlReport).totalBudgetMd)}</span> },
    { title: 'Plan Cost', key: 'totalPlanCostMd', sortKey: 'totalPlanCostMd', className: 'text-right', cellClassName: 'text-right', render: r => <span className="font-mono text-sm">{fmtMd((r as unknown as PnlReport).totalPlanCostMd)}</span> },
    { title: 'Spent Cost', key: 'spentCostMd', sortKey: 'spentCostMd', className: 'text-right', cellClassName: 'text-right', render: r => <span className="font-mono text-sm text-orange-600">{fmtMd((r as unknown as PnlReport).spentCostMd)}</span> },
    { title: 'Remaining', key: 'remainingPlanCostMd', sortKey: 'remainingPlanCostMd', className: 'text-right', cellClassName: 'text-right', render: r => <span className="font-mono text-sm">{fmtMd((r as unknown as PnlReport).remainingPlanCostMd)}</span> },
    { title: 'Gross Profit', key: 'grossProfitMd', sortKey: 'grossProfitMd', className: 'text-right', cellClassName: 'text-right', render: r => {
      const v = parseFloat((r as unknown as PnlReport).grossProfitMd ?? '');
      const cls = isNaN(v) ? '' : v >= 0 ? 'text-green-700' : 'text-red-700';
      return <span className={`font-mono text-sm font-bold ${cls}`}>{fmtMd((r as unknown as PnlReport).grossProfitMd)}</span>;
    } },
    { title: 'Margin %', key: 'profitMarginPct', sortKey: 'profitMarginPct', className: 'text-right', cellClassName: 'text-right', render: r => {
      const v = normalizePct((r as unknown as PnlReport).profitMarginPct);
      const cls = v == null || isNaN(v) ? '' : v >= 20 ? 'text-green-700 bg-green-50' : v >= 0 ? 'text-orange-700 bg-orange-50' : 'text-red-700 bg-red-50';
      return <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${cls}`}>{fmtPct((r as unknown as PnlReport).profitMarginPct)}</span>;
    } },
    { title: '% Done', key: 'pctCompleted', sortKey: 'pctCompleted', className: 'text-right', cellClassName: 'text-right', render: r => {
      const n = normalizePct((r as unknown as PnlReport).pctCompleted) ?? 0;
      return (
        <div className="ml-auto flex items-center justify-end gap-2 w-24">
          <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden"><div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.max(0, Math.min(n, 100))}%` }}></div></div>
          <span className="text-xs text-gray-500 font-mono w-10 text-right">{fmtPct((r as unknown as PnlReport).pctCompleted)}</span>
        </div>
      );
    } },
    { title: 'Submit Date', key: 'submitDate', sortKey: 'submitDate', className: 'text-right', cellClassName: 'text-right', render: r => <span className="text-xs text-gray-400">{formatDate((r as unknown as PnlReport).submitDate)}</span> },
  ];

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-gray-900">PnL Reports</h1><p className="text-sm text-gray-500 mt-1">Project Profit & Loss tracking — Revenue, Cost, and Margin analysis per reporting week.</p></div>
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search project, squad..."
            className="frappe-input h-8 py-0 px-3 text-sm w-48"
          />
          <FilterDropdown label="Squad" options={squads} selectedValues={selectedSquads} onToggle={toggleFilter(setSelectedSquads)} />
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-500">Week:</span>
            <input type="text" value={weekFrom} onChange={e => setWeekFrom(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-24" placeholder="2026-W01" title="Week from" />
            <span className="text-xs text-gray-400">–</span>
            <input type="text" value={weekTo} onChange={e => setWeekTo(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-24" placeholder="2026-W52" title="Week to" />
            {(weekFrom || weekTo) && (
              <button onClick={() => { setWeekFrom(''); setWeekTo(''); }} className="text-xs text-gray-400 hover:text-red-500 px-1" title="Clear">✕</button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy ?? ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option><option value="project.name">Project</option><option value="squad.name">Squad</option><option value="weekReport">Week</option>
          </select>
        </div>
      </div>
      <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />
    </div>
  );
}
