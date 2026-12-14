import { useState, useEffect, useMemo } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { Edit, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';
import ActionFormDrawer from '../components/forms/ActionFormDrawer';
import Button from '../components/common/Button';
import type { Action } from '../types/api';

const PRIORITY_COLORS = { High: 'text-red-700 bg-red-50 border-red-200', Medium: 'text-orange-700 bg-orange-50 border-orange-200', Low: 'text-green-700 bg-green-50 border-green-200' };
const STATUS_COLORS = { Open: 'text-blue-700 bg-blue-50', 'In Progress': 'text-orange-700 bg-orange-50', Done: 'text-green-700 bg-green-50', Closed: 'text-gray-500 bg-gray-100', Cancelled: 'text-gray-400 bg-gray-50' };

export default function ActionCenter() {
  const [data, setData] = useState<Action[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedPriorities, setSelectedPriorities] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const { can } = useAuth();

  // Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [selectedAction, setSelectedAction] = useState<Action | null>(null);

  const fetchActions = () => {
    setLoading(true);
    api.get('/api/actions')
      .then(res => setData(res.data))
      .catch(err => toast.error(err?.response?.data?.error?.message || 'Failed to load actions'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchActions();
  }, []);

  const filterOptions = useMemo(() => ({
    statuses: [...new Set(data.map(r => r.status).filter((x): x is string => Boolean(x)))].sort(),
    priorities: [...new Set(data.map(r => r.priority).filter((x): x is string => Boolean(x)))].sort(),
    types: [...new Set(data.map(r => r.actionType).filter((x): x is string => Boolean(x)))].sort()
  }), [data]);

  const toggleFilter = (setter: Dispatch<SetStateAction<string[]>>) => (v: string) => {
    if (v === '__CLEAR__') return setter([]);
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(r => {
      if (selectedStatuses.length && !selectedStatuses.includes(r.status ?? '')) return false;
      if (selectedPriorities.length && !selectedPriorities.includes(r.priority ?? '')) return false;
      if (selectedTypes.length && !selectedTypes.includes(r.actionType ?? '')) return false;
      if (q) {
        const hay = `${r.title || ''} ${r.description || ''} ${r.project?.name || ''} ${r.pic?.fullName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedStatuses, selectedPriorities, selectedTypes, search]);

  const openNewAction = () => {
    setSelectedAction(null);
    setIsDrawerOpen(true);
  };

  const openEditAction = (action: Action) => {
    setSelectedAction(action);
    setIsDrawerOpen(true);
  };

  const handleDelete = async (action: Action) => {
    if (!window.confirm(`Delete action "${action.title?.slice(0, 60)}"?`)) return;
    setIsDeleting(action.id);
    try {
      await api.delete(`/api/actions/${action.id}`);
      toast.success('Action item deleted');
      fetchActions();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Delete failed');
    } finally {
      setIsDeleting(null);
    }
  };

  const columns = [
    { title: 'Title', key: 'title', sortKey: 'title', className: 'w-64', render: (r: Action) => <span className="font-medium text-gray-900 line-clamp-2 block w-64" title={r.title}>{r.title}</span> },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-44', render: (r: Action) => <span className="text-sm text-gray-700 truncate block w-44" title={r.project?.name}>{r.project?.name || r.projectId || '-'}</span> },
    { title: 'PIC', key: 'pic.fullName', sortKey: 'pic.fullName', render: (r: Action) => <span className="text-sm text-gray-700 whitespace-nowrap">{r.pic?.fullName || '-'}</span> },
    { title: 'Type', key: 'actionType', sortKey: 'actionType', render: (r: Action) => <span className="bg-indigo-50 w-max text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded text-xs font-semibold">{r.actionType || '-'}</span> },
    { title: 'Priority', key: 'priority', sortKey: 'priority', render: (r: Action) => {
      const cls = PRIORITY_COLORS[r.priority as keyof typeof PRIORITY_COLORS] || 'text-gray-600 bg-gray-100 border-gray-200';
      return <span className={`px-2 py-0.5 w-max rounded border text-xs font-bold ${cls}`}>{r.priority || '-'}</span>;
    }},
    { title: 'Status', key: 'status', sortKey: 'status', render: (r: Action) => {
      const cls = STATUS_COLORS[r.status as keyof typeof STATUS_COLORS] || 'text-gray-600 bg-gray-100';
      return <span className={`px-2 py-0.5 w-max rounded text-xs font-semibold ${cls}`}>{r.status || '-'}</span>;
    }},
    { title: 'Description', key: 'description', className: 'min-w-[14rem]', render: (r: Action) => <span className="text-xs text-gray-500 line-clamp-2 block" title={r.description ?? undefined}>{r.description || '-'}</span> },
    { title: 'Created', key: 'createdAt', sortKey: 'createdAt', render: (r: Action) => <span className="text-xs text-gray-400 whitespace-nowrap">{formatDate(r.createdAt)}</span> },
    { title: 'Updated', key: 'updatedAt', sortKey: 'updatedAt', render: (r: Action) => <span className="text-xs text-gray-400 whitespace-nowrap">{formatDate(r.updatedAt)}</span> },
  ];

  if (can('actions', 'write')) {
    columns.push({
      title: '', key: 'actions', className: 'w-20 text-right', render: (row: Action) => (
        <div className="flex gap-1 justify-end">
          <button
            onClick={() => openEditAction(row)}
            className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
            title="Edit"
          >
            <Edit size={16} />
          </button>
          <button
            onClick={() => handleDelete(row)}
            disabled={isDeleting === row.id}
            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            title="Delete"
          >
            <Trash2 size={16} />
          </button>
        </div>
      )
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Action Center</h1>
          <p className="text-sm text-gray-500 mt-1">Cross-project action items, task assignments, and follow-ups.</p>
        </div>
        {can('actions', 'write') && (
          <Button onClick={openNewAction} icon={Plus}>New Action</Button>
        )}
      </div>
      
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search title, project, PIC..."
            className="frappe-input h-8 py-0 px-3 text-sm w-60"
          />
          <FilterDropdown label="Status" options={filterOptions.statuses} selectedValues={selectedStatuses} onToggle={toggleFilter(setSelectedStatuses)} />
          <FilterDropdown label="Priority" options={filterOptions.priorities} selectedValues={selectedPriorities} onToggle={toggleFilter(setSelectedPriorities)} />
          <FilterDropdown label="Type" options={filterOptions.types} selectedValues={selectedTypes} onToggle={toggleFilter(setSelectedTypes)} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy || ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option><option value="status">Status</option><option value="priority">Priority</option><option value="project.name">Project</option>
          </select>
        </div>
      </div>
      
      <DataTable columns={columns as unknown as import('../components/common/DataTable').DataTableColumn[]} data={filtered as unknown as import('../components/common/DataTable').DataTableRow[]} isLoading={loading} groupBy={groupBy} />

      <ActionFormDrawer 
        isOpen={isDrawerOpen} 
        onClose={() => setIsDrawerOpen(false)} 
        initialData={selectedAction}
        onSuccess={fetchActions}
      />
    </div>
  );
}
