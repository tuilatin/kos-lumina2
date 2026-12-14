import { useState, useEffect, useMemo, useCallback, Dispatch, SetStateAction } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { toast } from 'react-hot-toast';
import { Plus } from 'lucide-react';
import BudgetSubmitDrawer from '../components/forms/BudgetSubmitDrawer';
import type { Budget } from '../types/api';

const fmtMd = (v: string | number | null | undefined): string => {
  const n = parseFloat(String(v ?? ''));
  return isNaN(n) ? '-' : n.toFixed(1);
};

const STATUS_COLORS: Record<string, string> = {
  APPROVED:  'text-green-700 bg-green-50 border-green-200',
  SUBMITTED: 'text-orange-700 bg-orange-50 border-orange-200',
  PENDING:   'text-orange-700 bg-orange-50 border-orange-200',
  REJECTED:  'text-red-700 bg-red-50 border-red-200',
  DRAFT:     'text-gray-500 bg-gray-100 border-gray-200',
};

interface ActionModal {
  isOpen: boolean;
  type: string;
  budgetId: string | null;
  note: string;
}

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function Budgets() {
  const { user } = useAuth();
  const canReview = user?.role === 'Admin' || user?.role === 'PMO';
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedId = searchParams.get('budgetId');
  const [data, setData] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [submitDrawerOpen, setSubmitDrawerOpen] = useState(false);
  const [actionModal, setActionModal] = useState<ActionModal>({ isOpen: false, type: '', budgetId: null, note: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchBudgets = useCallback((): void => {
    setLoading(true);
    setLoadError(false);
    api.get('/api/budgets')
      .then(res => setData(res.data))
      .catch((err: unknown) => {
        setLoadError(true);
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load budgets');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchBudgets(); }, [fetchBudgets]);

  const statuses = useMemo(() => [...new Set(data.map(r => r.status).filter(Boolean))].sort(), [data]);

  const filtered = useMemo(() => data.filter(r => {
    if (focusedId) return r.id === focusedId;
    if (selectedStatuses.length && !selectedStatuses.includes(r.status)) return false;
    return true;
  }), [data, selectedStatuses, focusedId]);

  const clearBudgetFocus = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('budgetId');
    setSelectedStatuses([]);
    setSearchParams(next);
  };

  const handleActionSubmit = async (): Promise<void> => {
    if (!actionModal.budgetId || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await api.post(`/api/budgets/${actionModal.budgetId}/${actionModal.type}`, { note: actionModal.note });
      setActionModal({ isOpen: false, type: '', budgetId: null, note: '' });
      toast.success(`Budget ${actionModal.type === 'approve' ? 'approved' : 'rejected'} successfully`);
      fetchBudgets();
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to process budget action');
      if (e?.response?.status === 409) {
        setActionModal({ isOpen: false, type: '', budgetId: null, note: '' });
        fetchBudgets();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: DataTableColumn[] = [
    { title: 'Budget ID', key: 'id', sortKey: 'id', render: r => <span className="font-mono text-xs text-indigo-700">{(r as unknown as Budget).id}</span> },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-52', render: r => {
      const row = r as unknown as Budget;
      return <span className="font-medium text-gray-800 truncate block w-52" title={row.project?.name}>{row.project?.name || '-'}</span>;
    }},
    { title: 'Status', key: 'status', sortKey: 'status', render: r => {
      const row = r as unknown as Budget;
      const cls = STATUS_COLORS[row.status?.toUpperCase() ?? ''] || 'text-gray-600 bg-gray-100 border-gray-200';
      return <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${cls}`}>{row.status || '-'}</span>;
    }},
    { title: 'Active', key: 'isActive', sortKey: 'isActive', render: r => (
      <span className={`w-2 h-2 rounded-full inline-block ${(r as unknown as Budget).isActive ? 'bg-green-500' : 'bg-gray-300'}`}></span>
    )},
    { title: 'Alloc (MD)', key: 'allocMd', sortKey: 'allocMd', render: r => (
      <span className="font-mono font-semibold text-indigo-700">{fmtMd((r as unknown as Budget).allocMd)}</span>
    )},
    { title: 'Requested By', key: 'requestBy.fullName', sortKey: 'requestBy.fullName', render: r => (
      <span className="text-sm text-gray-700">{(r as unknown as Budget).requestBy?.fullName || '-'}</span>
    )},
    { title: 'Approved By', key: 'approvedBy.fullName', sortKey: 'approvedBy.fullName', render: r => (
      <span className="text-sm text-gray-700">{(r as unknown as Budget).approvedBy?.fullName || '-'}</span>
    )},
    { title: 'Request Date', key: 'requestDate', sortKey: 'requestDate', render: r => (
      <span className="text-xs text-gray-500">{formatDate((r as unknown as Budget).requestDate)}</span>
    )},
    { title: 'Approved Date', key: 'approvedDate', sortKey: 'approvedDate', render: r => (
      <span className="text-xs text-gray-500">{formatDate((r as unknown as Budget).approvedDate)}</span>
    )},
    { title: 'Note', key: 'note', className: 'w-48', render: r => {
      const row = r as unknown as Budget;
      return <span className="text-xs text-gray-400 line-clamp-2 block w-48" title={row.note || ''}>{row.note || '-'}</span>;
    }},
    { title: 'Action', key: 'action', render: r => {
      const row = r as unknown as Budget;
      if (canReview && ['SUBMITTED', 'PENDING'].includes((row.status || '').trim().toUpperCase())) {
        return (
          <div className="flex items-center gap-2">
            <button onClick={() => setActionModal({ isOpen: true, type: 'approve', budgetId: row.id, note: '' })} className="px-2 py-1 text-xs font-medium text-green-700 bg-green-100 rounded hover:bg-green-200 transition-colors">Approve</button>
            <button onClick={() => setActionModal({ isOpen: true, type: 'reject', budgetId: row.id, note: '' })} className="px-2 py-1 text-xs font-medium text-red-700 bg-red-100 rounded hover:bg-red-200 transition-colors">Reject</button>
          </div>
        );
      }
      return <span className="text-gray-400 text-xs">-</span>;
    }},
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Project Budgets</h1>
          <p className="text-sm text-gray-500 mt-1">Budget request and approval workflow with Man-day allocation tracking.</p>
        </div>
        <button className="frappe-btn flex items-center gap-2" onClick={() => setSubmitDrawerOpen(true)}>
          <Plus size={16} /> Submit Budget Request
        </button>
      </div>
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <FilterDropdown label="Status" options={statuses} selectedValues={selectedStatuses} onToggle={toggleFilter(setSelectedStatuses)} />
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy || ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option>
            <option value="status">Status</option>
            <option value="project.name">Project</option>
          </select>
        </div>
      </div>
      {focusedId && <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-indigo-100 bg-indigo-50 p-3 text-sm text-indigo-800">
        <span>Focused budget: {focusedId}</span>
        <button type="button" className="font-medium underline" onClick={clearBudgetFocus}>Show all budgets</button>
      </div>}
      {loadError ? <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Could not load budgets. <button type="button" onClick={fetchBudgets} className="underline">Retry</button>
      </div> : !loading && focusedId && filtered.length === 0 ?
        <p className="frappe-card p-6 text-sm text-gray-500">Budget unavailable or no longer accessible.</p> :
        <DataTable key={focusedId || 'all'} columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />}

      {actionModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 border border-gray-100">
            <h2 className={`text-lg font-bold mb-4 ${actionModal.type === 'approve' ? 'text-green-700' : 'text-red-700'}`}>
              {actionModal.type === 'approve' ? 'Approve' : 'Reject'} Budget {actionModal.budgetId}
            </h2>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Note (Optional)</label>
              <textarea
                className="w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[80px]"
                placeholder={`Reason for ${actionModal.type === 'approve' ? 'approval' : 'rejection'}...`}
                value={actionModal.note}
                onChange={e => setActionModal(prev => ({ ...prev, note: e.target.value }))}
                disabled={isSubmitting}
              />
              <p className="text-xs text-gray-500 mt-2">The requester will be notified after this decision is saved.</p>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setActionModal({ isOpen: false, type: '', budgetId: null, note: '' })}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-50"
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                onClick={handleActionSubmit}
                disabled={isSubmitting}
                className={`px-4 py-2 text-sm font-medium text-white rounded disabled:opacity-50 flex items-center gap-2 ${actionModal.type === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}
              >
                {isSubmitting ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BudgetSubmitDrawer
        isOpen={submitDrawerOpen}
        onClose={() => setSubmitDrawerOpen(false)}
        onSuccess={() => { setSubmitDrawerOpen(false); fetchBudgets(); }}
      />
    </div>
  );
}
