import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { toast } from 'react-hot-toast';
import type { Payment } from '../types/api';

const fmtMd = (v: string | null | undefined): string => {
  const n = parseFloat(v ?? '');
  return isNaN(n) ? '-' : n.toFixed(1);
};

const toggle =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function Payments() {
  const [data, setData] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/api/payments')
      .then(res => setData(res.data))
      .catch(err => toast.error(err?.response?.data?.error?.message || 'Failed to load payments'))
      .finally(() => setLoading(false));
  }, []);

  const opts = useMemo(() => ({
    statuses: [...new Set(data.map(r => r.paymentStatus).filter((v): v is string => Boolean(v)))].sort(),
    types: [...new Set(data.map(r => r.paymentType).filter((v): v is string => Boolean(v)))].sort(),
  }), [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(r => {
      if (selectedStatuses.length && !selectedStatuses.includes(r.paymentStatus ?? '')) return false;
      if (selectedTypes.length && !selectedTypes.includes(r.paymentType ?? '')) return false;
      if (dateFrom && r.invoiceDate && new Date(r.invoiceDate) < new Date(dateFrom)) return false;
      if (dateTo && r.invoiceDate && new Date(r.invoiceDate) > new Date(dateTo)) return false;
      if (q) {
        const hay = `${r.paymentName ?? ''} ${r.clientName ?? ''} ${r.project?.name ?? ''} ${r.contractId ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedStatuses, selectedTypes, dateFrom, dateTo, search]);

  const columns: DataTableColumn[] = [
    { title: 'Payment Name', key: 'paymentName', sortKey: 'paymentName', className: 'w-56', render: r => { const row = r as unknown as Payment; return <span className="font-medium text-gray-800 truncate block w-56" title={row.paymentName ?? ''}>{row.paymentName || '-'}</span>; } },
    { title: 'Client', key: 'clientName', sortKey: 'clientName', render: r => <span className="text-sm text-gray-700">{(r as unknown as Payment).clientName || '-'}</span> },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-44', render: r => { const row = r as unknown as Payment; return <span className="text-sm text-gray-700 truncate block w-44" title={row.project?.name}>{row.project?.name || '-'}</span>; } },
    { title: 'Contract', key: 'contractId', render: r => <span className="font-mono text-xs text-indigo-600">{(r as unknown as Payment).contractId || '-'}</span> },
    { title: 'Type', key: 'paymentType', sortKey: 'paymentType', render: r => <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded text-xs">{(r as unknown as Payment).paymentType || '-'}</span> },
    { title: 'Status', key: 'paymentStatus', sortKey: 'paymentStatus', render: r => {
      const s = (r as unknown as Payment).paymentStatus ?? '';
      const isPaid = s.toLowerCase().includes('paid') || s.toLowerCase().includes('received');
      return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${isPaid ? 'text-green-700 bg-green-50' : 'text-orange-700 bg-orange-50'}`}>{s || '-'}</span>;
    } },
    { title: 'Sales (MD)', key: 'salesMd', sortKey: 'salesMd', render: r => <span className="font-mono font-semibold text-green-700">{fmtMd((r as unknown as Payment).salesMd)}</span> },
    { title: 'Invoice Date', key: 'invoiceDate', sortKey: 'invoiceDate', render: r => <span className="text-xs text-gray-500">{formatDate((r as unknown as Payment).invoiceDate)}</span> },
    { title: 'Payment Date', key: 'paymentDate', sortKey: 'paymentDate', render: r => <span className="text-xs text-gray-500">{formatDate((r as unknown as Payment).paymentDate)}</span> },
    { title: 'Milestone', key: 'milestoneCode', render: r => <span className="text-xs text-gray-400">{(r as unknown as Payment).milestoneCode || '-'}</span> },
  ];

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-gray-900">Payments</h1><p className="text-sm text-gray-500 mt-1">Invoice and payment tracking per contract and project milestone.</p></div>
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search payment, client, project..."
            className="frappe-input h-8 py-0 px-3 text-sm w-56"
          />
          <FilterDropdown label="Status" options={opts.statuses} selectedValues={selectedStatuses} onToggle={toggle(setSelectedStatuses)} />
          <FilterDropdown label="Type" options={opts.types} selectedValues={selectedTypes} onToggle={toggle(setSelectedTypes)} />
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-500">Invoice:</span>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-32" title="Invoice date from" />
            <span className="text-xs text-gray-400">–</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-32" title="Invoice date to" />
            {(dateFrom || dateTo) && (
              <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-xs text-gray-400 hover:text-red-500 px-1" title="Clear">✕</button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-40" value={groupBy ?? ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option><option value="paymentStatus">Status</option><option value="project.name">Project</option><option value="paymentType">Type</option>
          </select>
        </div>
      </div>
      <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />
    </div>
  );
}
