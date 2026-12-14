import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { toast } from 'react-hot-toast';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import LogworkFormDrawer from '../components/forms/LogworkFormDrawer';
import type { Logwork } from '../types/api';

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function LogworkPage() {
  const [data, setData] = useState<Logwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Logwork | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const fetchData = (): void => {
    api.get('/api/logwork')
      .then(res => setData(res.data))
      .catch((err: unknown) => {
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load logwork');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = (): void => { setEditingEntry(null); setDrawerOpen(true); };
  const openEdit = (entry: Logwork): void => { setEditingEntry(entry); setDrawerOpen(true); };

  const handleDelete = async (entry: Logwork): Promise<void> => {
    if (!window.confirm(`Delete logwork entry for ${entry.employee?.fullName} on ${formatDate(entry.date)}?`)) return;
    try {
      await api.delete(`/api/logwork/${entry.id}`);
      toast.success('Logwork entry deleted');
      fetchData();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to delete logwork entry');
    }
  };

  const employees = useMemo(() =>
    [...new Set(data.map(r => r.employee?.fullName).filter((v): v is string => Boolean(v)))].sort(),
  [data]);

  const filtered = useMemo(() => data.filter(r => {
    if (selectedEmployees.length && !selectedEmployees.includes(r.employee?.fullName || '')) return false;
    if (dateFrom && r.date && new Date(r.date) < new Date(dateFrom)) return false;
    if (dateTo && r.date && new Date(r.date) > new Date(dateTo)) return false;
    return true;
  }), [data, selectedEmployees, dateFrom, dateTo]);

  const totalEffort = useMemo(() => filtered.reduce((s, r) => s + (parseFloat(String(r.effort ?? '')) || 0), 0), [filtered]);
  const totalSrMd = useMemo(() => filtered.reduce((s, r) => s + (parseFloat(String(r.srMd ?? '')) || 0), 0), [filtered]);

  const columns: DataTableColumn[] = [
    { title: 'Date', key: 'date', sortKey: 'date', render: r => <span className="font-mono text-sm text-indigo-700">{formatDate((r as unknown as Logwork).date)}</span> },
    { title: 'Employee', key: 'employee.fullName', sortKey: 'employee.fullName', render: r => <span className="font-medium text-gray-800">{(r as unknown as Logwork).employee?.fullName || '-'}</span> },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-52', render: r => {
      const row = r as unknown as Logwork;
      return <span className="text-sm text-gray-700 truncate block w-52" title={row.project?.name}>{row.project?.name || '-'}</span>;
    }},
    { title: 'Effort (days)', key: 'effort', sortKey: 'effort', render: r => {
      const n = parseFloat(String((r as unknown as Logwork).effort ?? ''));
      return <span className={`font-mono font-bold text-sm ${n >= 1 ? 'text-blue-700' : 'text-gray-500'}`}>{isNaN(n) ? '-' : n.toFixed(2)}</span>;
    }},
    { title: 'Seniority', key: 'seniority', sortKey: 'seniority', render: r => {
      const n = parseFloat(String((r as unknown as Logwork).seniority ?? ''));
      return <span className="font-mono text-xs text-gray-500">{isNaN(n) ? '-' : n.toFixed(2)}</span>;
    }},
    { title: 'SR MD', key: 'srMd', sortKey: 'srMd', render: r => {
      const n = parseFloat(String((r as unknown as Logwork).srMd ?? ''));
      return <span className="font-mono text-sm font-semibold text-purple-700">{isNaN(n) ? '-' : n.toFixed(3)}</span>;
    }},
    { title: 'Note', key: 'note', className: 'w-48', render: r => <span className="text-xs text-gray-400 line-clamp-1 block w-48">{(r as unknown as Logwork).note || '-'}</span> },
    { title: '', key: 'actions', render: r => {
      const row = r as unknown as Logwork;
      return (
        <div className="flex gap-1 justify-end">
          <button onClick={(e) => { e.stopPropagation(); openEdit(row); }} className="p-1 text-gray-400 hover:text-indigo-600 rounded" title="Edit">
            <Pencil size={14} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); handleDelete(row); }} className="p-1 text-gray-400 hover:text-red-600 rounded" title="Delete">
            <Trash2 size={14} />
          </button>
        </div>
      );
    }},
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Logwork</h1>
          <p className="text-sm text-gray-500 mt-1">Daily effort logging with seniority-weighted SR Man-day calculation.</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="frappe-btn flex items-center gap-2" onClick={openCreate}>
            <Plus size={16} /> Log Work
          </button>
          <div className="frappe-card p-3 flex gap-6 text-right">
            <div><p className="text-xs text-gray-400 uppercase tracking-wide">Total Effort</p><p className="font-mono font-bold text-gray-900 text-sm">{totalEffort.toFixed(1)} days</p></div>
            <div><p className="text-xs text-gray-400 uppercase tracking-wide">Total SR MD</p><p className="font-mono font-bold text-purple-700 text-sm">{totalSrMd.toFixed(2)}</p></div>
          </div>
        </div>
      </div>
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <FilterDropdown label="Employee" options={employees} selectedValues={selectedEmployees} onToggle={toggleFilter(setSelectedEmployees)} />
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-500">Date:</span>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-36" title="From date" />
            <span className="text-xs text-gray-400">–</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-36" title="To date" />
            {(dateFrom || dateTo) && (
              <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-xs text-gray-400 hover:text-red-500 px-1" title="Clear dates">✕</button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-40" value={groupBy || ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option>
            <option value="employee.fullName">Employee</option>
            <option value="project.name">Project</option>
          </select>
        </div>
      </div>
      <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />

      <LogworkFormDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialData={editingEntry}
        onSuccess={() => { setDrawerOpen(false); fetchData(); }}
      />
    </div>
  );
}
