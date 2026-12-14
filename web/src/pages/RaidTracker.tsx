import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { AlertTriangle, ShieldAlert, Zap, HelpCircle, Edit, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';
import RaidFormDrawer from '../components/forms/RaidFormDrawer';
import Button from '../components/common/Button';
import type { RaidItem } from '../types/api';

const RAID_TYPE_CONFIG: Record<string, { icon: React.ReactNode; color: string }> = {
  Risk:       { icon: <AlertTriangle size={14} />, color: 'text-red-600 bg-red-50 border-red-200' },
  Assumption: { icon: <Zap size={14} />,           color: 'text-blue-600 bg-blue-50 border-blue-200' },
  Issue:      { icon: <ShieldAlert size={14} />,   color: 'text-orange-600 bg-orange-50 border-orange-200' },
  Dependency: { icon: <HelpCircle size={14} />,    color: 'text-green-600 bg-green-50 border-green-200' },
};

const IMPACT_COLORS: Record<string, string> = {
  High: 'text-red-700 bg-red-100',
  Medium: 'text-orange-700 bg-orange-100',
  Low: 'text-green-700 bg-green-100',
};

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function RaidTracker() {
  const [data, setData] = useState<RaidItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedImpacts, setSelectedImpacts] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const { can } = useAuth();

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedRaid, setSelectedRaid] = useState<RaidItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  const fetchRaid = (): void => {
    setLoading(true);
    api.get('/api/raid')
      .then(res => setData(res.data))
      .catch(err => toast.error(err?.response?.data?.error?.message || 'Failed to load RAID items'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchRaid(); }, []);

  const filterOptions = useMemo(() => ({
    types:    [...new Set(data.map(r => r.raidType))].sort() as string[],
    statuses: [...new Set(data.map(r => r.status).filter((v): v is string => v != null))].sort(),
    impacts:  [...new Set(data.map(r => r.impact).filter((v): v is NonNullable<typeof v> => v != null))].sort() as string[],
  }), [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(r => {
      if (selectedTypes.length && !selectedTypes.includes(r.raidType)) return false;
      if (selectedStatuses.length && !selectedStatuses.includes(r.status ?? '')) return false;
      if (selectedImpacts.length && !selectedImpacts.includes(r.impact ?? '')) return false;
      if (q) {
        const hay = `${r.description} ${r.project?.name ?? ''} ${r.mitigation ?? ''} ${r.owner?.fullName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedTypes, selectedStatuses, selectedImpacts, search]);

  const openEditRaid = (raid: RaidItem): void => {
    setSelectedRaid(raid);
    setIsDrawerOpen(true);
  };

  const handleDelete = async (raid: RaidItem): Promise<void> => {
    if (!window.confirm(`Delete RAID item "${raid.raidType}: ${raid.description?.slice(0, 60)}..."?`)) return;
    setIsDeleting(raid.id);
    try {
      await api.delete(`/api/raid/${raid.id}`);
      toast.success('RAID item deleted');
      fetchRaid();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Delete failed');
    } finally {
      setIsDeleting(null);
    }
  };

  const columns: DataTableColumn[] = [
    { title: 'Type', key: 'raidType', sortKey: 'raidType', render: r => {
      const row = r as unknown as RaidItem;
      const cfg = RAID_TYPE_CONFIG[row.raidType] ?? { icon: null, color: 'text-gray-600 bg-gray-50 border-gray-200' };
      return <span className={`flex items-center gap-1.5 w-max px-2 py-0.5 rounded border text-xs font-semibold ${cfg.color}`}>{cfg.icon} {row.raidType}</span>;
    } },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-48 whitespace-nowrap', render: r => {
      const row = r as unknown as RaidItem;
      return (
        <div className="flex flex-col w-48">
          <span className="font-medium text-gray-800 truncate block" title={row.project?.name}>{row.project?.name || row.projectId || '-'}</span>
          <span className="text-xs text-gray-400 font-mono">{row.projectId}</span>
        </div>
      );
    } },
    { title: 'Description', key: 'description', className: 'min-w-[16rem]', render: r => { const row = r as unknown as RaidItem; return <span className="text-sm text-gray-700 line-clamp-2 block" title={row.description}>{row.description || '-'}</span>; } },
    { title: 'Impact', key: 'impact', sortKey: 'impact', render: r => {
      const row = r as unknown as RaidItem;
      const c = IMPACT_COLORS[row.impact ?? ''] ?? 'text-gray-600 bg-gray-100';
      return <span className={`px-2 py-0.5 whitespace-nowrap rounded text-xs font-bold ${c}`}>{row.impact || '-'}</span>;
    } },
    { title: 'Likelihood', key: 'likelihood', sortKey: 'likelihood', render: r => <span className="text-sm text-gray-600 whitespace-nowrap">{(r as unknown as RaidItem).likelihood || '-'}</span> },
    { title: 'Owner', key: 'owner.fullName', sortKey: 'owner.fullName', className: 'whitespace-nowrap', render: r => <span className="text-sm">{(r as unknown as RaidItem).owner?.fullName || '-'}</span> },
    { title: 'Status', key: 'status', sortKey: 'status', render: r => {
      const s = (r as unknown as RaidItem).status ?? '';
      const sl = s.toLowerCase();
      const cls = (sl === 'closed' || sl === 'mitigated' || sl === 'accepted') ? 'text-green-700 bg-green-50' : sl === 'open' ? 'text-red-700 bg-red-50' : 'text-orange-700 bg-orange-50';
      return <span className={`px-2 py-0.5 whitespace-nowrap rounded text-xs font-semibold ${cls}`}>{s || '-'}</span>;
    } },
    { title: 'Mitigation', key: 'mitigation', className: 'min-w-[14rem]', render: r => { const row = r as unknown as RaidItem; return <span className="text-xs text-gray-500 line-clamp-2 block" title={row.mitigation ?? ''}>{row.mitigation || '-'}</span>; } },
    { title: 'Created', key: 'createdAt', sortKey: 'createdAt', render: r => <span className="text-xs whitespace-nowrap text-gray-400">{formatDate((r as unknown as RaidItem).createdAt)}</span> },
    { title: 'Target End', key: 'targetEndDate', sortKey: 'targetEndDate', render: r => <span className="text-xs whitespace-nowrap text-gray-500">{formatDate((r as unknown as RaidItem).targetEndDate)}</span> },
  ];

  if (can('raid', 'write')) {
    columns.push({
      title: '', key: 'actions', className: 'w-20 text-right', render: r => {
        const row = r as unknown as RaidItem;
        return (
          <div className="flex gap-1 justify-end">
            <button
              onClick={() => openEditRaid(row)}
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
        );
      },
    });
  }

  const defaultVisibleKeys = columns
    .map(col => col.key ?? col.sortKey ?? col.title)
    .filter((key): key is string => !['description', 'mitigation'].includes(key ?? ''));

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">RAID Tracker</h1>
          <p className="text-sm text-gray-500 mt-1">Monitor Risks, Actions, Issues, and Decisions across all projects.</p>
        </div>
        {can('raid', 'write') && (
          <Button onClick={() => { setSelectedRaid(null); setIsDrawerOpen(true); }} icon={Plus}>New RAID</Button>
        )}
      </div>

      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search description, project, owner..."
            className="frappe-input h-8 py-0 px-3 text-sm w-64"
          />
          <FilterDropdown label="Type" options={filterOptions.types} selectedValues={selectedTypes} onToggle={toggleFilter(setSelectedTypes)} />
          <FilterDropdown label="Status" options={filterOptions.statuses} selectedValues={selectedStatuses} onToggle={toggleFilter(setSelectedStatuses)} />
          <FilterDropdown label="Impact" options={filterOptions.impacts} selectedValues={selectedImpacts} onToggle={toggleFilter(setSelectedImpacts)} />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy ?? ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option><option value="raidType">Type</option><option value="status">Status</option><option value="project.name">Project</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filtered as never[]}
        isLoading={loading}
        groupBy={groupBy}
        defaultVisibleKeys={defaultVisibleKeys}
      />

      <RaidFormDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        initialData={selectedRaid}
        onSuccess={fetchRaid}
      />
    </div>
  );
}
