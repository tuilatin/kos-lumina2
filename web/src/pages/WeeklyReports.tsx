import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import { toast } from 'react-hot-toast';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import type { WeeklyReport } from '../types/api';

const STATUS_DOT: Record<string, string> = {
  Done: 'bg-green-500',
  Pending: 'bg-orange-400',
  'Not Sent': 'bg-gray-300',
  Sent: 'bg-blue-500',
};

function StatusDot({ label }: { label?: string | null }) {
  const dot = (label && STATUS_DOT[label]) || 'bg-gray-300';
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <span className={`w-2 h-2 rounded-full ${dot} inline-block`}></span>
      {label || '-'}
    </span>
  );
}

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (v: string): void => {
    if (v === '__CLEAR__') { setter([]); return; }
    setter(p => p.includes(v) ? p.filter(x => x !== v) : [...p, v]);
  };

export default function WeeklyReports() {
  const [data, setData] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSentStatuses, setSelectedSentStatuses] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [weekFrom, setWeekFrom] = useState('');
  const [weekTo, setWeekTo] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/api/weekly-reports')
      .then(res => setData(res.data))
      .catch(err => toast.error(err?.response?.data?.error?.message || 'Failed to load weekly reports'))
      .finally(() => setLoading(false));
  }, []);

  const sentOptions = useMemo(
    () => [...new Set(data.map(r => r.sentStatus).filter((v): v is string => Boolean(v)))].sort(),
    [data],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(r => {
      if (selectedSentStatuses.length && !selectedSentStatuses.includes(r.sentStatus ?? '')) return false;
      if (weekFrom && r.weekReport && r.weekReport < weekFrom) return false;
      if (weekTo && r.weekReport && r.weekReport > weekTo) return false;
      if (q) {
        const hay = `${r.project?.name ?? ''} ${r.pm?.fullName ?? ''} ${r.weekReport ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, selectedSentStatuses, weekFrom, weekTo, search]);

  const columns: DataTableColumn[] = [
    { title: 'Week', key: 'weekReport', sortKey: 'weekReport', render: r => <span className="font-mono text-sm font-semibold text-indigo-700">{(r as unknown as WeeklyReport).weekReport || '-'}</span> },
    { title: 'Project', key: 'project.name', sortKey: 'project.name', className: 'w-48', render: r => { const row = r as unknown as WeeklyReport; return <span className="font-medium text-gray-800 truncate block w-48" title={row.project?.name}>{row.project?.name || '-'}</span>; } },
    { title: 'PM', key: 'pm.fullName', sortKey: 'pm.fullName', render: r => <span className="text-sm text-gray-700">{(r as unknown as WeeklyReport).pm?.fullName || '-'}</span> },
    { title: 'PnL', key: 'pnlStatus', sortKey: 'pnlStatus', render: r => <StatusDot label={(r as unknown as WeeklyReport).pnlStatus} /> },
    { title: 'RAID', key: 'raidStatus', sortKey: 'raidStatus', render: r => <StatusDot label={(r as unknown as WeeklyReport).raidStatus} /> },
    { title: 'Allocation', key: 'allocationStatus', sortKey: 'allocationStatus', render: r => <StatusDot label={(r as unknown as WeeklyReport).allocationStatus} /> },
    { title: 'Milestone', key: 'milestoneStatus', sortKey: 'milestoneStatus', render: r => <StatusDot label={(r as unknown as WeeklyReport).milestoneStatus} /> },
    { title: 'Sent Status', key: 'sentStatus', sortKey: 'sentStatus', render: r => {
      const isSent = ((r as unknown as WeeklyReport).sentStatus ?? '').toLowerCase() === 'sent';
      return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${isSent ? 'text-green-700 bg-green-50' : 'text-orange-700 bg-orange-50'}`}>{(r as unknown as WeeklyReport).sentStatus || '-'}</span>;
    } },
    { title: 'Sent Time', key: 'sentTime', sortKey: 'sentTime', render: r => {
      const t = (r as unknown as WeeklyReport).sentTime;
      if (!t) return <span className="text-xs text-gray-400">-</span>;
      const d = new Date(t);
      return <span className="text-xs text-gray-500">{d.toLocaleDateString('en-GB')} {d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>;
    } },
  ];

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-gray-900">Weekly Reports</h1><p className="text-sm text-gray-500 mt-1">PM submission status: PnL, RAID, Allocation, and Milestone completion per week.</p></div>
      <div className="frappe-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search project, PM..."
            className="frappe-input h-8 py-0 px-3 text-sm w-48"
          />
          <FilterDropdown label="Sent Status" options={sentOptions} selectedValues={selectedSentStatuses} onToggle={toggleFilter(setSelectedSentStatuses)} />
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-500">Week:</span>
            <input type="text" value={weekFrom} onChange={e => setWeekFrom(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-24" placeholder="2026-W01" title="Week from (e.g. 2026-W01)" />
            <span className="text-xs text-gray-400">–</span>
            <input type="text" value={weekTo} onChange={e => setWeekTo(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-24" placeholder="2026-W52" title="Week to (e.g. 2026-W52)" />
            {(weekFrom || weekTo) && (
              <button onClick={() => { setWeekFrom(''); setWeekTo(''); }} className="text-xs text-gray-400 hover:text-red-500 px-1" title="Clear">✕</button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-36" value={groupBy ?? ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option><option value="weekReport">Week</option><option value="project.name">Project</option><option value="sentStatus">Sent Status</option>
          </select>
        </div>
      </div>
      <DataTable columns={columns} data={filtered as never[]} isLoading={loading} groupBy={groupBy} />
    </div>
  );
}
