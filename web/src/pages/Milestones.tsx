import { useState, useEffect, useMemo, Dispatch, SetStateAction, useCallback } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { Edit, Plus, CheckCircle, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';
import MilestoneFormDrawer from '../components/forms/MilestoneFormDrawer';
import Button from '../components/common/Button';
import type { Milestone } from '../types/api';

const STATUS_COLORS: Record<string, string> = {
  'Completed':   'text-green-700 bg-green-50 border-green-200',
  'Delivered':   'text-green-700 bg-green-50 border-green-200',
  'In Progress': 'text-blue-700 bg-blue-50 border-blue-200',
  'Ongoing':     'text-blue-700 bg-blue-50 border-blue-200',
  'Not Started': 'text-gray-500 bg-gray-100 border-gray-200',
  'Delayed':     'text-red-700 bg-red-50 border-red-200',
  'At Risk':     'text-orange-700 bg-orange-50 border-orange-200',
};

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function Milestones() {
  const [data, setData] = useState<Milestone[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedPayments, setSelectedPayments] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const { can } = useAuth();

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedMilestone, setSelectedMilestone] = useState<Milestone | Partial<Milestone> | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const fetchMilestones = useCallback((): void => {
    setLoading(true);
    api.get('/api/milestones')
      .then(res => setData(res.data))
      .catch((err: unknown) => {
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load milestones');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(fetchMilestones);
  }, [fetchMilestones]);

  const filterOptions = useMemo(() => ({
    statuses: [...new Set(data.map(r => r.deliveryStatus).filter((v): v is string => Boolean(v)))].sort(),
    payments: [...new Set(data.map(r => r.paymentStatus).filter((v): v is string => Boolean(v)))].sort(),
  }), [data]);

  const filtered = useMemo(() => data.filter(r => {
    if (selectedStatuses.length && !selectedStatuses.includes(r.deliveryStatus || '')) return false;
    if (selectedPayments.length && !selectedPayments.includes(r.paymentStatus || '')) return false;
    if (dateFrom && r.endDate && new Date(r.endDate) < new Date(dateFrom)) return false;
    if (dateTo && r.endDate && new Date(r.endDate) > new Date(dateTo)) return false;
    return true;
  }), [data, selectedStatuses, selectedPayments, dateFrom, dateTo]);

  const openNewMilestone = (): void => { setSelectedMilestone(null); setIsDrawerOpen(true); };
  const openEditMilestone = (m: Milestone): void => { setSelectedMilestone(m); setIsDrawerOpen(true); };

  const markCompleted = async (milestone: Milestone): Promise<void> => {
    try {
      await api.patch(`/api/milestones/${milestone.id}`, { deliveryStatus: 'Completed' });
      toast.success('Milestone marked as Completed');
      fetchMilestones();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Update failed');
    }
  };

  const handleDelete = async (milestone: Milestone): Promise<void> => {
    if (!window.confirm(`Delete milestone "${milestone.deliverableName?.slice(0, 60)}"?`)) return;
    try {
      await api.delete(`/api/milestones/${milestone.id}`);
      toast.success('Milestone deleted');
      fetchMilestones();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Delete failed');
    }
  };

  const columns: DataTableColumn[] = [
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-48 whitespace-nowrap', render: r => {
      const row = r as unknown as Milestone;
      return <span className="font-medium text-gray-800 truncate block w-48" title={row.project?.name}>{row.project?.name || '-'}</span>;
    }},
    { title: 'Deliverable', key: 'deliverableName', sortKey: 'deliverableName', className: 'w-56', render: r => {
      const row = r as unknown as Milestone;
      return <span className="text-sm font-semibold text-gray-900 line-clamp-2 w-56" title={row.deliverableName}>{row.deliverableName || '-'}</span>;
    }},
    { title: 'Start', key: 'startDate', sortKey: 'startDate', render: r => <span className="text-xs text-gray-500 whitespace-nowrap">{formatDate((r as unknown as Milestone).startDate)}</span> },
    { title: 'End', key: 'endDate', sortKey: 'endDate', render: r => <span className="text-xs text-gray-500 whitespace-nowrap">{formatDate((r as unknown as Milestone).endDate)}</span> },
    { title: 'Delivery Status', key: 'deliveryStatus', sortKey: 'deliveryStatus', render: r => {
      const row = r as unknown as Milestone;
      const cls = STATUS_COLORS[row.deliveryStatus || ''] || 'text-gray-600 bg-gray-100 border-gray-200';
      return <span className={`px-2 py-0.5 whitespace-nowrap rounded border text-xs font-bold ${cls}`}>{row.deliveryStatus || '-'}</span>;
    }},
    { title: 'Acceptance Criteria', key: 'acceptanceCriteria', className: 'min-w-[14rem]', render: r => {
      const row = r as unknown as Milestone;
      return <span className="text-xs text-gray-500 line-clamp-2 block" title={row.acceptanceCriteria || ''}>{row.acceptanceCriteria || '-'}</span>;
    }},
    { title: 'Invoice Date', key: 'invoiceDate', sortKey: 'invoiceDate', render: r => <span className="text-xs text-gray-500 whitespace-nowrap">{formatDate((r as unknown as Milestone).invoiceDate)}</span> },
    { title: 'Payment Status', key: 'paymentStatus', sortKey: 'paymentStatus', render: r => {
      const row = r as unknown as Milestone;
      const isPaid = (row.paymentStatus || '').toLowerCase().includes('paid');
      return <span className={`px-2 py-0.5 whitespace-nowrap rounded text-xs font-semibold ${isPaid ? 'text-green-700 bg-green-50' : 'text-orange-700 bg-orange-50'}`}>{row.paymentStatus || '-'}</span>;
    }},
    { title: 'Payment Milestone', key: 'paymentMilestone', render: r => <span className="text-xs text-gray-500 whitespace-nowrap">{(r as unknown as Milestone).paymentMilestone || '-'}</span> },
  ];

  if (can('milestones', 'write')) {
    columns.push({
      title: '', key: 'actions', className: 'w-28 text-right', render: r => {
        const row = r as unknown as Milestone;
        return (
          <div className="flex gap-1 justify-end">
            {row.deliveryStatus !== 'Completed' && row.deliveryStatus !== 'Delivered' && (
              <button onClick={() => markCompleted(row)} className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded transition-colors" title="Mark Completed">
                <CheckCircle size={16} />
              </button>
            )}
            <button onClick={() => openEditMilestone(row)} className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors" title="Edit">
              <Edit size={16} />
            </button>
            <button onClick={() => handleDelete(row)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors" title="Delete">
              <Trash2 size={16} />
            </button>
          </div>
        );
      },
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Milestone Tracker</h1>
          <p className="text-sm text-gray-500 mt-1">Track project deliverables, delivery status, and payment milestones.</p>
        </div>
        {can('milestones', 'write') && (
          <Button onClick={openNewMilestone} icon={Plus}>New Milestone</Button>
        )}
      </div>

      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <FilterDropdown label="Delivery Status" options={filterOptions.statuses} selectedValues={selectedStatuses} onToggle={toggleFilter(setSelectedStatuses)} />
          <FilterDropdown label="Payment Status" options={filterOptions.payments} selectedValues={selectedPayments} onToggle={toggleFilter(setSelectedPayments)} />
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-500">End date:</span>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-36" placeholder="From" title="End date from" />
            <span className="text-xs text-gray-400">–</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-36" placeholder="To" title="End date to" />
            {(dateFrom || dateTo) && (
              <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-xs text-gray-400 hover:text-red-500 px-1" title="Clear dates">✕</button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy || ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option>
            <option value="project.name">Project</option>
            <option value="deliveryStatus">Status</option>
          </select>
        </div>
      </div>

      <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />

      <MilestoneFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        initialData={selectedMilestone}
        onSuccess={fetchMilestones}
      />
    </div>
  );
}
