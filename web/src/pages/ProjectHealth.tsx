import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import { toast } from 'react-hot-toast';
import FilterDropdown from '../components/common/FilterDropdown';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import type { ProjectHealthReport } from '../types/api';

type HealthColor = 'Green' | 'Yellow' | 'Red' | 'Not Sent' | string;

const DOT = ({ s }: { s?: HealthColor | null }) => (
  <span
    className={`inline-block w-3 h-3 rounded-full ${
      s === 'Green' ? 'bg-green-500'
      : s === 'Yellow' ? 'bg-yellow-400'
      : s === 'Red' ? 'bg-red-500'
      : 'bg-gray-300'
    }`}
    title={s ?? 'N/A'}
  />
);

interface HealthScoreProps {
  pnl?: string | null;
  raid?: string | null;
  alloc?: string | null;
  milestone?: string | null;
}

function HealthScore({ pnl, raid, alloc, milestone }: HealthScoreProps) {
  const statuses = [pnl, raid, alloc, milestone];
  const greens = statuses.filter(s => s === 'Green').length;
  const reds = statuses.filter(s => s === 'Red').length;
  if (reds > 1) return <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded">At Risk</span>;
  if (greens === 4) return <span className="text-xs font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded">Healthy</span>;
  if (greens >= 2) return <span className="text-xs font-bold text-yellow-700 bg-yellow-50 px-2 py-0.5 rounded">Caution</span>;
  return <span className="text-xs font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded">Unknown</span>;
}

const toggle =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function ProjectHealth() {
  const [data, setData] = useState<ProjectHealthReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [groupBy, setGroupBy] = useState<string | null>(null);

  useEffect(() => {
    api.get('/api/project-health')
      .then(res => setData(res.data))
      .catch(err => toast.error(err?.response?.data?.error?.message || 'Failed to load project health'))
      .finally(() => setLoading(false));
  }, []);

  const statuses = useMemo(
    () => [...new Set(data.map(r => r.project?.status).filter((v): v is string => Boolean(v)))].sort(),
    [data],
  );

  const filtered = useMemo(() => data.filter(r => {
    if (selectedStatuses.length && !selectedStatuses.includes(r.project?.status ?? '')) return false;
    if (search && !r.project?.name?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [data, selectedStatuses, search]);

  const summary = useMemo(() => ({
    healthy: filtered.filter(r => [r.pnlStatus, r.raidStatus, r.allocationStatus, r.milestoneStatus].every(s => s === 'Green')).length,
    atRisk: filtered.filter(r => [r.pnlStatus, r.raidStatus, r.allocationStatus, r.milestoneStatus].filter(s => s === 'Red').length > 1).length,
    total: filtered.length,
  }), [filtered]);

  const columns: DataTableColumn[] = [
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-64', render: r => { const row = r as unknown as ProjectHealthReport; return <span className="font-medium text-gray-900 text-sm max-w-[256px] truncate block" title={row.project?.name}>{row.project?.name || row.projectId}</span>; } },
    { title: 'Status', key: 'project.status', sortKey: 'project.status', render: r => {
      const s = (r as unknown as ProjectHealthReport).project?.status ?? '';
      const cls = s.toUpperCase() === 'DELIVERING' ? 'text-green-700 bg-green-50' : s.toUpperCase() === 'PLANNING' ? 'text-blue-700 bg-blue-50' : 'text-gray-600 bg-gray-100';
      return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${cls}`}>{s || '-'}</span>;
    } },
    { title: 'PM', key: 'pm.fullName', sortKey: 'pm.fullName', render: r => <span className="text-sm text-gray-600">{(r as unknown as ProjectHealthReport).pm?.fullName || '-'}</span> },
    { title: 'Week', key: 'weekReport', sortKey: 'weekReport', render: r => <span className="font-mono text-xs text-indigo-600">{(r as unknown as ProjectHealthReport).weekReport}</span> },
    { title: 'PnL', key: 'pnlStatus', sortKey: 'pnlStatus', render: r => <div className="flex justify-center"><DOT s={(r as unknown as ProjectHealthReport).pnlStatus} /></div> },
    { title: 'RAID', key: 'raidStatus', sortKey: 'raidStatus', render: r => <div className="flex justify-center"><DOT s={(r as unknown as ProjectHealthReport).raidStatus} /></div> },
    { title: 'Alloc', key: 'allocationStatus', sortKey: 'allocationStatus', render: r => <div className="flex justify-center"><DOT s={(r as unknown as ProjectHealthReport).allocationStatus} /></div> },
    { title: 'Milestone', key: 'milestoneStatus', sortKey: 'milestoneStatus', render: r => <div className="flex justify-center"><DOT s={(r as unknown as ProjectHealthReport).milestoneStatus} /></div> },
    { title: 'Health', key: 'computedHealth', render: r => { const row = r as unknown as ProjectHealthReport; return <HealthScore pnl={row.pnlStatus} raid={row.raidStatus} alloc={row.allocationStatus} milestone={row.milestoneStatus} />; } },
    { title: 'Remarks', key: 'remarks', sortKey: 'remarks', className: 'w-60', render: r => { const rem = (r as unknown as ProjectHealthReport).remarks; return <span className="text-xs text-gray-400 max-w-[240px] truncate block" title={rem ?? ''}>{rem || '-'}</span>; } },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div><h1 className="text-2xl font-bold text-gray-900">Project Health</h1><p className="text-sm text-gray-500 mt-1">Latest weekly health status across all active projects.</p></div>
        <div className="frappe-card p-3 flex gap-5 text-center">
          <div><p className="text-2xl font-bold text-green-700">{summary.healthy}</p><p className="text-xs text-gray-400">Healthy</p></div>
          <div><p className="text-2xl font-bold text-red-600">{summary.atRisk}</p><p className="text-xs text-gray-400">At Risk</p></div>
          <div><p className="text-2xl font-bold text-gray-700">{summary.total}</p><p className="text-xs text-gray-400">Total</p></div>
        </div>
      </div>
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center">
        <input className="frappe-input h-8 py-0 px-2.5 text-sm w-48" placeholder="Search project…" value={search} onChange={e => setSearch(e.target.value)} />
        <FilterDropdown label="Status" options={statuses} selectedValues={selectedStatuses} onToggle={toggle(setSelectedStatuses)} />
        <div className="ml-auto flex items-center gap-3 text-xs text-gray-500">
          <div className="flex items-center gap-2 mr-2">
            <span className="text-sm font-medium text-gray-600">Group:</span>
            <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy ?? ''} onChange={e => setGroupBy(e.target.value || null)}>
              <option value="">None</option><option value="project.status">Status</option><option value="pm.fullName">PM</option>
            </select>
          </div>
          {([['bg-green-500', 'Green'], ['bg-yellow-400', 'Yellow'], ['bg-red-500', 'Red'], ['bg-gray-300', 'N/A']] as [string, string][]).map(([c, l]) => (
            <span key={l} className="flex items-center gap-1"><span className={`inline-block w-2.5 h-2.5 rounded-full ${c}`}></span>{l}</span>
          ))}
        </div>
      </div>
      <div className="frappe-card overflow-hidden">
        <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />
      </div>
    </div>
  );
}
