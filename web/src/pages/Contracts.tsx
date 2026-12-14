import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import { toast } from 'react-hot-toast';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import type { Contract } from '../types/api';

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

export default function Contracts() {
  const [data, setData] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/api/contracts')
      .then(res => setData(res.data))
      .catch(err => toast.error(err?.response?.data?.error?.message || 'Failed to load contracts'))
      .finally(() => setLoading(false));
  }, []);

  const clients = useMemo(
    () => [...new Set(data.map(r => r.client?.name).filter((n): n is string => Boolean(n)))].sort(),
    [data],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(r => {
      if (selectedClients.length && !selectedClients.includes(r.client?.name ?? '')) return false;
      if (q) {
        const hay = `${r.id} ${r.client?.name ?? ''} ${r.project?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedClients, search]);

  const columns: DataTableColumn[] = [
    { title: 'Contract ID', key: 'id', sortKey: 'id', render: r => <span className="font-mono text-sm font-semibold text-indigo-700">{r.id as string}</span> },
    { title: 'Client', key: 'client.name', sortKey: 'client.name', className: 'w-48', render: r => { const c = (r as unknown as Contract).client; return <span className="font-medium text-gray-800 truncate block w-48" title={c?.name}>{c?.name || '-'}</span>; } },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-48', render: r => { const p = (r as unknown as Contract).project; return <span className="text-sm text-gray-700 truncate block w-48" title={p?.name}>{p?.name || '-'}</span>; } },
    { title: 'Project Status', key: 'project.status', render: r => {
      const s = (r as unknown as Contract).project?.status ?? '';
      const cls = s.toLowerCase().includes('progress') || s.toLowerCase().includes('active') ? 'text-green-700 bg-green-50' : 'text-gray-600 bg-gray-100';
      return s ? <span className={`px-2 py-0.5 rounded text-xs font-semibold ${cls}`}>{s}</span> : <span className="text-gray-400">-</span>;
    } },
    { title: 'Sales (MD)', key: 'salesMd', sortKey: 'salesMd', render: r => <span className="font-mono font-semibold text-green-700">{fmtMd((r as unknown as Contract).salesMd)}</span> },
    { title: 'Payments', key: 'payments', render: r => {
      const count = (r as unknown as Contract).payments?.length ?? 0;
      return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${count > 0 ? 'text-blue-700 bg-blue-50' : 'text-gray-400 bg-gray-100'}`}>{count} payment{count !== 1 ? 's' : ''}</span>;
    } },
  ];

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-gray-900">Contracts</h1><p className="text-sm text-gray-500 mt-1">Client contracts and associated Sales Man-days.</p></div>
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search contract, client, project..."
            className="frappe-input h-8 py-0 px-3 text-sm w-56"
          />
          <FilterDropdown label="Client" options={clients} selectedValues={selectedClients} onToggle={toggle(setSelectedClients)} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy ?? ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option><option value="client.name">Client</option><option value="project.status">Project Status</option>
          </select>
        </div>
      </div>
      <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />
    </div>
  );
}
