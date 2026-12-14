import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { toast } from 'react-hot-toast';
import type { Expense } from '../types/api';

const fmtVnd = (v: string | null | undefined): string => {
  const n = parseFloat(v ?? '');
  return isNaN(n) ? '-' : new Intl.NumberFormat('vi-VN').format(n);
};
const fmtUsd = (v: string | null | undefined): string => {
  const n = parseFloat(v ?? '');
  return isNaN(n) ? '-' : `$${n.toFixed(2)}`;
};

const toggle =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function Expenses() {
  const [data, setData] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/api/expenses')
      .then(res => setData(res.data))
      .catch(err => toast.error(err?.response?.data?.error?.message || 'Failed to load expenses'))
      .finally(() => setLoading(false));
  }, []);

  const opts = useMemo(() => ({
    types: [...new Set(data.map(r => r.expenseType).filter((v): v is string => Boolean(v)))].sort(),
    statuses: [...new Set(data.map(r => r.paymentStatus).filter((v): v is string => Boolean(v)))].sort(),
  }), [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(r => {
      if (selectedTypes.length && !selectedTypes.includes(r.expenseType ?? '')) return false;
      if (selectedStatuses.length && !selectedStatuses.includes(r.paymentStatus ?? '')) return false;
      if (dateFrom && r.paymentDate && new Date(r.paymentDate) < new Date(dateFrom)) return false;
      if (dateTo && r.paymentDate && new Date(r.paymentDate) > new Date(dateTo)) return false;
      if (q) {
        const hay = `${r.expenseName ?? ''} ${r.project?.name ?? ''} ${r.squad?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedTypes, selectedStatuses, dateFrom, dateTo, search]);

  const totals = useMemo(() => ({
    vnd: filtered.reduce((s, r) => s + (parseFloat(r.amountVnd ?? '') || 0), 0),
    usd: filtered.reduce((s, r) => s + (parseFloat(r.amountUsd ?? '') || 0), 0),
  }), [filtered]);

  const columns: DataTableColumn[] = [
    { title: 'Expense Name', key: 'expenseName', sortKey: 'expenseName', className: 'w-48', render: r => { const row = r as unknown as Expense; return <span className="font-medium text-gray-800 truncate block w-48" title={row.expenseName ?? ''}>{row.expenseName || '-'}</span>; } },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-44', render: r => { const row = r as unknown as Expense; return <span className="text-sm text-gray-700 truncate block w-44" title={row.project?.name}>{row.project?.name || '-'}</span>; } },
    { title: 'Squad', key: 'squad.name', render: r => <span className="text-sm text-gray-600">{(r as unknown as Expense).squad?.name || '-'}</span> },
    { title: 'Type', key: 'expenseType', sortKey: 'expenseType', render: r => <span className="bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded text-xs">{(r as unknown as Expense).expenseType || '-'}</span> },
    { title: 'Amount (VND)', key: 'amountVnd', sortKey: 'amountVnd', render: r => <span className="font-mono text-sm font-semibold text-gray-800">{fmtVnd((r as unknown as Expense).amountVnd)}</span> },
    { title: 'Amount (USD)', key: 'amountUsd', sortKey: 'amountUsd', render: r => <span className="font-mono text-sm text-gray-600">{fmtUsd((r as unknown as Expense).amountUsd)}</span> },
    { title: 'USD Rate', key: 'usdRate', render: r => { const v = (r as unknown as Expense).usdRate; return <span className="font-mono text-xs text-gray-400">{v ? parseFloat(v).toLocaleString() : '-'}</span>; } },
    { title: 'SR MD', key: 'convertedSrMd', sortKey: 'convertedSrMd', render: r => { const n = parseFloat((r as unknown as Expense).convertedSrMd ?? ''); return <span className="font-mono text-xs font-medium text-indigo-600">{isNaN(n) ? '-' : n.toFixed(2)}</span>; } },
    { title: 'Status', key: 'paymentStatus', sortKey: 'paymentStatus', render: r => {
      const s = (r as unknown as Expense).paymentStatus ?? '';
      const isPaid = s.toLowerCase().includes('paid');
      return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${isPaid ? 'text-green-700 bg-green-50' : 'text-orange-700 bg-orange-50'}`}>{s || '-'}</span>;
    } },
    { title: 'Date', key: 'paymentDate', sortKey: 'paymentDate', render: r => <span className="text-xs text-gray-400">{formatDate((r as unknown as Expense).paymentDate)}</span> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div><h1 className="text-2xl font-bold text-gray-900">Expenses</h1><p className="text-sm text-gray-500 mt-1">Project and squad expense tracking in VND and USD.</p></div>
        <div className="frappe-card p-3 flex gap-6 text-right">
          <div><p className="text-xs text-gray-400 uppercase tracking-wide">Total VND</p><p className="font-mono font-bold text-gray-900 text-sm">{fmtVnd(String(totals.vnd))}</p></div>
          <div><p className="text-xs text-gray-400 uppercase tracking-wide">Total USD</p><p className="font-mono font-bold text-gray-900 text-sm">{fmtUsd(String(totals.usd))}</p></div>
        </div>
      </div>
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, project, squad..."
            className="frappe-input h-8 py-0 px-3 text-sm w-56"
          />
          <FilterDropdown label="Type" options={opts.types} selectedValues={selectedTypes} onToggle={toggle(setSelectedTypes)} />
          <FilterDropdown label="Status" options={opts.statuses} selectedValues={selectedStatuses} onToggle={toggle(setSelectedStatuses)} />
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-500">Date:</span>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-32" title="From date" />
            <span className="text-xs text-gray-400">–</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-32" title="To date" />
            {(dateFrom || dateTo) && (
              <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-xs text-gray-400 hover:text-red-500 px-1" title="Clear">✕</button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy ?? ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option><option value="expenseType">Type</option><option value="project.name">Project</option><option value="squad.name">Squad</option>
          </select>
        </div>
      </div>
      <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />
    </div>
  );
}
