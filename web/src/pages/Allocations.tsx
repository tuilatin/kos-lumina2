import { useState, useEffect } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import { formatWorkloadPercent, normalizeWorkloadPercent } from '../utils/allocationLogic';
import { toast } from 'react-hot-toast';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import AllocationFormDrawer from '../components/forms/AllocationFormDrawer';
import type { Allocation } from '../types/api';

type EnrichedAllocation = Allocation & { projectName: string; employeeName: string };

const formatDate = (dateStr: string | null | undefined): string => {
  if (!dateStr) return '-';
  try {
    return new Date(dateStr).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch { return '-'; }
};

const formatDecimal = (val: string | number | null | undefined): string => {
  if (val == null) return '-';
  const num = typeof val === 'string' ? parseFloat(val) : val;
  if (isNaN(num)) return '-';
  return num.toFixed(2);
};

const formatWorkload = (val: string | number | null | undefined): React.ReactNode => {
  if (val == null) return '-';
  const pct = Math.round(normalizeWorkloadPercent(val));
  let colorClass = 'bg-gray-100 text-gray-600 border-gray-200';
  if (pct === 0) colorClass = 'bg-gray-50 text-gray-400 border-gray-100';
  else if (pct < 50) colorClass = 'bg-blue-50 text-blue-700 border-blue-200';
  else if (pct <= 100) colorClass = 'bg-green-50 text-green-700 border-green-200';
  else colorClass = 'bg-red-50 text-red-700 border-red-200 font-bold';
  return <span className={`px-2 py-0.5 text-xs rounded border ${colorClass}`}>{formatWorkloadPercent(val)}</span>;
};

export default function Allocations() {
  const [data, setData] = useState<EnrichedAllocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingAllocation, setEditingAllocation] = useState<EnrichedAllocation | null>(null);

  const fetchData = async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await api.get('/api/allocations');
      const enriched: EnrichedAllocation[] = (res.data || []).map((a: Allocation) => ({
        ...a,
        projectName: a.project?.name || a.projectId || '-',
        employeeName: a.employee?.fullName || a.employeeId || '-',
      }));
      setData(enriched);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to load allocations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = (): void => { setEditingAllocation(null); setDrawerOpen(true); };
  const openEdit = (alloc: EnrichedAllocation): void => { setEditingAllocation(alloc); setDrawerOpen(true); };

  const handleDelete = async (alloc: EnrichedAllocation): Promise<void> => {
    if (!window.confirm(`Delete allocation ${alloc.id} (${alloc.employeeName} → ${alloc.projectName})?`)) return;
    try {
      await api.delete(`/api/allocations/${alloc.id}`);
      toast.success('Allocation deleted');
      fetchData();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to delete allocation');
    }
  };

  const columns: DataTableColumn[] = [
    { title: 'Alloc ID', key: 'id', sortKey: 'id', className: 'min-w-[100px]', render: r => <span className="font-mono text-xs text-gray-600">{(r as unknown as EnrichedAllocation).id}</span> },
    { title: 'Project', key: 'projectName', sortKey: 'projectName', className: 'min-w-[100px]', render: r => {
      const row = r as unknown as EnrichedAllocation;
      return (
        <div className="flex flex-col">
          <span className="font-mono text-xs text-indigo-700">{row.projectId || '-'}</span>
          {row.project?.name && <span className="text-xs text-gray-400 truncate max-w-[160px]" title={row.project.name}>{row.project.name}</span>}
        </div>
      );
    }},
    { title: 'Employee', key: 'employeeName', sortKey: 'employeeName', className: 'min-w-[110px]', render: r => {
      const row = r as unknown as EnrichedAllocation;
      return (
        <div className="flex flex-col">
          <span className="font-mono text-xs text-gray-700">{row.employeeId || '-'}</span>
          {row.employee?.fullName && <span className="text-xs text-gray-400 truncate max-w-[140px]" title={row.employee.fullName}>{row.employee.fullName}</span>}
        </div>
      );
    }},
    { title: 'Role', key: 'role', sortKey: 'role', render: r => { const row = r as unknown as EnrichedAllocation; return row.role ? <span className="text-xs font-medium text-gray-700 bg-gray-100 px-2 py-0.5 rounded">{row.role}</span> : '-'; } },
    { title: 'Start Date', key: 'startDate', sortKey: 'startDate', className: 'min-w-[100px]', render: r => <span className="text-xs text-gray-600">{formatDate((r as unknown as EnrichedAllocation).startDate)}</span> },
    { title: 'End Date', key: 'endDate', sortKey: 'endDate', className: 'min-w-[100px]', render: r => <span className="text-xs text-gray-600">{formatDate((r as unknown as EnrichedAllocation).endDate)}</span> },
    { title: 'Workload', key: 'workload', sortKey: 'workload', className: 'text-center min-w-[90px]', cellClassName: 'text-center', render: r => formatWorkload((r as unknown as EnrichedAllocation).workload) },
    { title: 'Seniority', key: 'seniority', sortKey: 'seniority', className: 'text-center min-w-[90px]', cellClassName: 'text-center', render: r => (
      <span className="text-xs font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">{formatDecimal((r as unknown as EnrichedAllocation).seniority)}</span>
    )},
    { title: 'Plan MD', key: 'planMd', sortKey: 'planMd', className: 'text-right min-w-[80px]', cellClassName: 'text-right font-mono text-xs', render: r => formatDecimal((r as unknown as EnrichedAllocation).planMd) },
    { title: 'Spent MD', key: 'spentMd', sortKey: 'spentMd', className: 'text-right min-w-[80px]', cellClassName: 'text-right font-mono text-xs', render: r => formatDecimal((r as unknown as EnrichedAllocation).spentMd) },
    { title: 'Remain MD', key: 'remainMd', sortKey: 'remainMd', className: 'text-right min-w-[80px]', cellClassName: 'text-right font-mono text-xs', render: r => {
      const row = r as unknown as EnrichedAllocation;
      const val = row.remainMd;
      if (val == null) return '-';
      const num = typeof val === 'string' ? parseFloat(val) : val;
      const color = num > 0 ? 'text-green-700' : num < 0 ? 'text-red-600 font-bold' : 'text-gray-500';
      return <span className={color}>{formatDecimal(val)}</span>;
    }},
    { title: 'Plan Sr MD', key: 'planSrMd', sortKey: 'planSrMd', className: 'text-right min-w-[90px]', cellClassName: 'text-right font-mono text-xs', render: r => formatDecimal((r as unknown as EnrichedAllocation).planSrMd) },
    { title: '', key: 'actions', render: r => {
      const row = r as unknown as EnrichedAllocation;
      return (
        <div className="flex gap-1 justify-end">
          <button onClick={(e) => { e.stopPropagation(); openEdit(row); }} className="p-1 text-gray-400 hover:text-indigo-600 rounded" title="Edit">
            <Pencil size={13} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); handleDelete(row); }} className="p-1 text-gray-400 hover:text-red-600 rounded" title="Delete">
            <Trash2 size={13} />
          </button>
        </div>
      );
    }},
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Allocations</h1>
          <p className="text-sm text-gray-500 mt-1">Raw allocation data synced from Google Sheets — all project resource assignments.</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="frappe-btn flex items-center gap-2 text-sm" onClick={openCreate}>
            <Plus size={14} /> New Allocation
          </button>
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Group By</label>
            <select
              className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white shadow-sm focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 outline-none"
              value={groupBy || ''}
              onChange={e => setGroupBy(e.target.value || null)}
            >
              <option value="">None</option>
              <option value="projectName">Project</option>
              <option value="employeeName">Employee</option>
              <option value="role">Role</option>
            </select>
          </div>
          {!loading && <span className="text-sm text-gray-400">{data.length} records</span>}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={data as never[]}
        isLoading={loading}
        groupBy={groupBy}
      />

      <AllocationFormDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialData={editingAllocation}
        onSuccess={() => { setDrawerOpen(false); fetchData(); }}
      />
    </div>
  );
}
