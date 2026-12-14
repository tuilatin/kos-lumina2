import { useEffect, useMemo, useState } from 'react';
import {
  Activity, CheckSquare, Clock, Coffee, LayoutDashboard, Users,
} from 'lucide-react';
import {
  Area, AreaChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import api from '../lib/api';
import { toast } from 'react-hot-toast';
import { getMonthKey, processAvailability } from '../utils/allocationLogic';

// ─── Types ────────────────────────────────────────────────────────────────────

interface DashboardMetrics {
  totalEmployees: number;
  activeProjects: number;
  pendingClaims: number;
  pendingRaids: number;
}

interface SyncIssue {
  key: string;
  label: string;
  count: number;
  samples?: unknown[];
}

interface SyncResult {
  sheetId: string;
  sheet: string;
  model?: string;
  status: string;
  totalRows: number;
  syncedCount: number;
  skippedCount: number;
  deletedCount: number;
  skipped?: Record<string, number>;
  issues?: SyncIssue[];
  notes?: string[];
}

interface SyncMapping { id: string; name: string; type: string; }

interface SyncState {
  isOpen: boolean;
  mappings: SyncMapping[];
  selectedKeys: string[];
  isSyncing: boolean;
  progress: number;
  total: number;
  currentSheet: string;
  logs: string[];
  failedKeys: string[];
  results: SyncResult[];
}

interface AvailabilityRow {
  squadName?: string;
  [key: string]: unknown;
}

interface SquadStats {
  squad: string;
  benchCount: number;
  overloadCount: number;
  normalCount: number;
  totalCount: number;
  benchPct: number;
  normalPct: number;
  overloadPct: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const formatDetails = (details: unknown): string => {
  if (!details) return 'Unknown error';
  if (typeof details === 'string') return details;
  if (typeof details === 'object') {
    if ((details as Record<string, unknown>).message) return String((details as Record<string, unknown>).message);
    try { return JSON.stringify(details); } catch { return 'Unknown error'; }
  }
  return String(details);
};

const emptySyncResult = (sheetId: string, details: unknown): SyncResult => ({
  sheetId,
  sheet: sheetId,
  model: '',
  status: 'error',
  totalRows: 0,
  syncedCount: 0,
  skippedCount: 0,
  deletedCount: 0,
  issues: [{ key: 'requestFailed', label: 'Sync API request failed', count: 1, samples: [formatDetails(details)] }],
  notes: [],
});

// ─── Sub-components ───────────────────────────────────────────────────────────

interface StatCardProps { title: string; value: string | number; icon: React.ReactNode; highlight?: string; }

function StatCard({ title, value, icon, highlight = '' }: StatCardProps) {
  return (
    <div className="frappe-card p-5 flex items-start justify-between">
      <div>
        <p className="text-sm font-medium text-gray-500 mb-1">{title}</p>
        <p className={`text-3xl font-bold text-gray-900 ${highlight}`}>{value}</p>
      </div>
      <div className="p-3 bg-gray-50 rounded-lg shadow-inner">{icon}</div>
    </div>
  );
}

interface SyncMetricProps { label: string; value: string | number; tone: string; }

function SyncMetric({ label, value, tone }: SyncMetricProps) {
  const tones: Record<string, string> = {
    blue:  'bg-blue-50 border-blue-200 text-blue-700',
    slate: 'bg-slate-50 border-slate-200 text-slate-700',
    amber: 'bg-amber-50 border-amber-200 text-amber-700',
    green: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    rose:  'bg-rose-50 border-rose-200 text-rose-700',
  };
  return (
    <div className={`rounded-xl border px-4 py-3 ${tones[tone] || tones.slate}`}>
      <div className="text-[11px] uppercase tracking-wide font-bold">{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function Dashboard() {
  const [metrics, setMetrics] = useState<DashboardMetrics>({ totalEmployees: 0, activeProjects: 0, pendingClaims: 0, pendingRaids: 0 });
  const [allocations, setAllocations] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSquadMonth, setSelectedSquadMonth] = useState('');
  const [syncState, setSyncState] = useState<SyncState>({
    isOpen: false, mappings: [], selectedKeys: [], isSyncing: false,
    progress: 0, total: 0, currentSheet: '', logs: [], failedKeys: [], results: [],
  });

  const fetchData = async (): Promise<void> => {
    try {
      const [metricRes, allocRes] = await Promise.all([
        api.get('/api/dashboard/metrics'),
        api.get('/api/availability'),
      ]);
      setMetrics(metricRes.data);
      setAllocations(allocRes.data);
    } catch {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openSyncModal = async (): Promise<void> => {
    try {
      const res = await api.get('/api/sync/mappings');
      setSyncState(prev => ({
        ...prev, isOpen: true, mappings: res.data,
        selectedKeys: res.data.map((item: SyncMapping) => item.id),
        isSyncing: false, progress: 0, total: 0, currentSheet: '', logs: [], failedKeys: [], results: [],
      }));
    } catch {
      alert('Could not load the list of sheets.');
    }
  };

  const toggleSyncSelection = (key: string): void => {
    setSyncState(prev => ({
      ...prev,
      selectedKeys: prev.selectedKeys.includes(key)
        ? prev.selectedKeys.filter(item => item !== key)
        : [...prev.selectedKeys, key],
    }));
  };

  const executeSync = async (keysOverride?: string[]): Promise<void> => {
    const keys = keysOverride ?? syncState.selectedKeys;
    if (keys.length === 0) return;

    setSyncState(prev => ({ ...prev, isSyncing: true, progress: 0, total: keys.length, currentSheet: '', logs: [], failedKeys: [], results: [] }));

    const failed: string[] = [];

    for (let index = 0; index < keys.length; index += 1) {
      const key = keys[index];
      setSyncState(prev => ({ ...prev, currentSheet: key }));

      try {
        const res = await api.post('/api/sync/sheet', { sheetId: key });
        const result: SyncResult | undefined = res.data?.result;
        const logLine = result
          ? `OK ${key}: ${result.syncedCount}/${result.totalRows} rows, skipped ${result.skippedCount}`
          : `OK ${key}`;
        setSyncState(prev => ({
          ...prev, progress: index + 1,
          logs: [...prev.logs, logLine],
          results: result ? [...prev.results, result] : prev.results,
        }));
      } catch (error: unknown) {
        failed.push(key);
        const err = error as { response?: { data?: { error?: { message?: string }; details?: unknown }; }; message?: string };
        const errPayload = err?.response?.data?.error?.message ?? err?.response?.data?.details ?? err?.message;
        setSyncState(prev => ({
          ...prev, progress: index + 1,
          logs: [...prev.logs, `ERROR ${key}: ${formatDetails(errPayload)}`],
          results: [...prev.results, emptySyncResult(key, errPayload)],
        }));
      }
    }

    setSyncState(prev => ({ ...prev, isSyncing: false, currentSheet: 'Completed', failedKeys: failed }));
    await fetchData();
  };

  const retryFailed = (): void => {
    if (syncState.failedKeys.length === 0) return;
    setSyncState(prev => ({ ...prev, selectedKeys: prev.failedKeys }));
    executeSync(syncState.failedKeys);
  };

  const { currentBenchCount, chartData, processedRows, availableMonths } = useMemo(() => {
    if (allocations.length === 0) return { currentBenchCount: 0, chartData: [], processedRows: [] as AvailabilityRow[], availableMonths: [] as string[] };

    const { data, monthHeaders } = processAvailability(allocations, 'total') as { data: AvailabilityRow[]; monthHeaders: string[] };
    if (!monthHeaders || monthHeaders.length === 0) return { currentBenchCount: 0, chartData: [], processedRows: [] as AvailabilityRow[], availableMonths: [] as string[] };

    const now = new Date();
    const currentMonthKey = getMonthKey(now.getFullYear(), now.getMonth()) as string;
    const targetKey = monthHeaders.includes(currentMonthKey) ? currentMonthKey : monthHeaders[0];
    const forecastStartIndex = Math.max(0, monthHeaders.indexOf(targetKey));
    const forecastMonths = monthHeaders.slice(forecastStartIndex, forecastStartIndex + 6);

    let benchTotal = 0;
    data.forEach(row => {
      const value = row[targetKey];
      if (typeof value === 'number') { if (100 - value < 50) benchTotal += 1; }
    });

    const chartRows = forecastMonths.map(month => {
      let totalWorkload = 0, userCount = 0, overloaded = 0, bench = 0;
      data.forEach(row => {
        const value = row[month];
        if (typeof value === 'number') {
          const workload = 100 - value;
          totalWorkload += workload; userCount += 1;
          if (workload > 100) overloaded += 1;
          if (workload < 50) bench += 1;
        }
      });
      return { name: month, AvgUtilization: userCount > 0 ? Math.round(totalWorkload / userCount) : 0, Overloaded: overloaded, Bench: bench };
    });

    return { currentBenchCount: benchTotal, chartData: chartRows, processedRows: data, availableMonths: monthHeaders };
  }, [allocations]);

  useEffect(() => {
    if (availableMonths.length > 0 && !selectedSquadMonth) {
      const now = new Date();
      const currentMonthKey = getMonthKey(now.getFullYear(), now.getMonth()) as string;
      setSelectedSquadMonth(availableMonths.includes(currentMonthKey) ? currentMonthKey : availableMonths[0]);
    }
  }, [availableMonths, selectedSquadMonth]);

  const squadList = useMemo((): SquadStats[] => {
    if (!processedRows.length || !selectedSquadMonth) return [];
    const squadMap: Record<string, { bench: number; overloaded: number; total: number }> = {};
    processedRows.forEach(row => {
      const value = row[selectedSquadMonth];
      if (typeof value !== 'number') return;
      const workload = 100 - value;
      const squad = row.squadName || '-';
      if (!squadMap[squad]) squadMap[squad] = { bench: 0, overloaded: 0, total: 0 };
      squadMap[squad].total += 1;
      if (workload < 50) squadMap[squad].bench += 1;
      if (workload > 100) squadMap[squad].overloaded += 1;
    });
    return Object.keys(squadMap).map(squad => {
      const { bench, overloaded, total } = squadMap[squad];
      const normal = total - bench - overloaded;
      return {
        squad, benchCount: bench, overloadCount: overloaded, normalCount: normal, totalCount: total,
        benchPct: (bench / total) * 100, normalPct: (normal / total) * 100, overloadPct: (overloaded / total) * 100,
      };
    }).sort((a, b) => b.totalCount - a.totalCount).filter(item => item.squad !== '-');
  }, [processedRows, selectedSquadMonth]);

  const syncOverview = useMemo(() => ({
    synced:  syncState.results.reduce((sum, item) => sum + (item.syncedCount || 0), 0),
    rows:    syncState.results.reduce((sum, item) => sum + (item.totalRows || 0), 0),
    skipped: syncState.results.reduce((sum, item) => sum + (item.skippedCount || 0), 0),
    deleted: syncState.results.reduce((sum, item) => sum + (item.deletedCount || 0), 0),
  }), [syncState.results]);

  if (loading && !syncState.isOpen) {
    return <div className="text-sm text-gray-500 h-screen flex items-center justify-center">Loading dashboard...</div>;
  }

  return (
    <div className="space-y-6 relative">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-1">High-level PMO metrics and capacity forecasts.</p>
        </div>
        <button onClick={openSyncModal} disabled title="Google Sheets integration is disabled in the local sandbox." className="frappe-btn flex items-center gap-2 disabled:opacity-50">
          <Activity size={16} /> Sync from Google Sheets
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard title="Total Headcount" value={metrics.totalEmployees} icon={<Users size={24} className="text-indigo-600" />} />
        <StatCard title="Available Bench (<50%)" value={currentBenchCount} icon={<Coffee size={24} className="text-amber-600" />} highlight={currentBenchCount > 0 ? 'text-amber-600' : ''} />
        <StatCard title="Active Projects" value={metrics.activeProjects} icon={<LayoutDashboard size={24} className="text-green-600" />} />
        <StatCard title="Pending Alloc Claims" value={metrics.pendingClaims} icon={<Clock size={24} className="text-orange-600" />} highlight={metrics.pendingClaims > 0 ? 'text-orange-600' : ''} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
        <div className="frappe-card p-6 lg:col-span-2">
          <h3 className="text-lg font-bold text-gray-900 mb-4">6-Month Capacity Forecast</h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 25, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorAvg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#818cf8" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} dx={-10} domain={[0, 100]} tickFormatter={(value: number) => `${value}%`} />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  formatter={(value, name) => [`${Number(value)}%`, name === 'AvgUtilization' ? 'Utilization' : String(name)]}
                />
                <Area type="monotone" dataKey="AvgUtilization" stroke="#4f46e5" strokeWidth={2} fillOpacity={1} fill="url(#colorAvg)">
                  <LabelList dataKey="AvgUtilization" position="top" offset={10} formatter={(value: unknown) => `${Number(value)}%`} style={{ fill: '#4f46e5', fontSize: 12, fontWeight: 600 }} />
                </Area>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="frappe-card p-6 flex flex-col justify-center items-center bg-gradient-to-br from-indigo-50 to-white border-indigo-100">
          <h3 className="text-lg font-bold text-gray-900 mb-2">Pending Actions</h3>
          <p className="text-sm text-gray-500 text-center mb-6">Review Workload claims and RAID logs to keep your teams unblocked.</p>
          <div className="w-full space-y-3">
            <button className="w-full text-left px-4 py-3 bg-white border border-gray-200 rounded-lg shadow-sm hover:border-indigo-300 hover:shadow transition-all flex justify-between items-center group">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-50 rounded-md text-orange-600"><CheckSquare size={18} /></div>
                <span className="font-medium text-gray-700 group-hover:text-indigo-700 transition-colors">Allocation Claims</span>
              </div>
              <span className="bg-orange-100 text-orange-800 text-xs font-bold px-2 py-1 rounded-full">{metrics.pendingClaims}</span>
            </button>
            <div className="w-full text-left px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg flex justify-between items-center opacity-60 grayscale cursor-not-allowed">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-50 rounded-md text-red-600"><Activity size={18} /></div>
                <span className="font-medium text-gray-700">RAID Escalations</span>
              </div>
              <span className="bg-red-100 text-red-800 text-xs font-bold px-2 py-1 rounded-full">{metrics.pendingRaids}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 mt-6">
        <div className="frappe-card p-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
            <div>
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                Capacity Distribution
                <select value={selectedSquadMonth} onChange={(event) => setSelectedSquadMonth(event.target.value)}
                  className="ml-2 bg-gray-50 border border-gray-200 text-sm rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-300 font-semibold text-indigo-700">
                  {availableMonths.map(month => <option key={month} value={month}>{month}</option>)}
                </select>
              </h3>
              <p className="text-sm text-gray-500 mt-1">Real-time breakdown of resource allocation</p>
            </div>
            <div className="flex flex-wrap justify-end gap-4 text-xs font-semibold uppercase tracking-wider bg-gray-50 px-3 py-2 rounded-lg border border-gray-100">
              <span className="flex items-center gap-1.5" title="Less than 50% Workload"><span className="w-2.5 h-2.5 rounded shadow-sm bg-gradient-to-tr from-amber-500 to-amber-400" /> Available (&lt;50%)</span>
              <span className="flex items-center gap-1.5" title="Between 50% and 100% Workload"><span className="w-2.5 h-2.5 rounded shadow-sm bg-gray-200" /> Optimal (50-100%)</span>
              <span className="flex items-center gap-1.5" title="More than 100% Workload"><span className="w-2.5 h-2.5 rounded shadow-sm bg-gradient-to-tr from-rose-500 to-rose-400" /> Overloaded (&gt;100%)</span>
            </div>
          </div>

          <div className="columns-1 md:columns-2 xl:columns-3 gap-x-10 max-h-[360px] overflow-y-auto custom-scrollbar pr-4">
            {squadList.map(sq => (
              <div key={sq.squad} className="flex items-center gap-4 group break-inside-avoid mb-6">
                <div className="w-16 flex-shrink-0 text-right border-r border-gray-100 pr-3">
                  <div className="font-bold text-gray-800 group-hover:text-indigo-600 transition-colors">{sq.squad}</div>
                  <div className="text-[10px] text-gray-400 font-medium whitespace-nowrap">{sq.totalCount} mem</div>
                </div>
                <div className="flex-1 h-3.5 flex overflow-hidden rounded-full bg-gray-50 shadow-inner group-hover:shadow-md transition-shadow">
                  {sq.benchPct > 0 && <div style={{ width: `${sq.benchPct}%` }} className="bg-gradient-to-r from-amber-400 to-amber-500 transition-all duration-500" title={`Available: ${sq.benchCount}`} />}
                  {sq.normalPct > 0 && <div style={{ width: `${sq.normalPct}%` }} className="bg-gray-200 transition-all duration-500" title={`Optimal: ${sq.normalCount}`} />}
                  {sq.overloadPct > 0 && <div style={{ width: `${sq.overloadPct}%` }} className="bg-gradient-to-r from-rose-400 to-rose-500 transition-all duration-500" title={`Overloaded: ${sq.overloadCount}`} />}
                </div>
                <div className="w-[72px] flex-shrink-0 flex justify-end gap-3 text-xs font-semibold">
                  <span className="w-6 text-right text-amber-600" title="Available (<50%)">{sq.benchCount > 0 ? sq.benchCount : '-'}</span>
                  <span className="w-6 text-right text-rose-600" title="Overloaded (>100%)">{sq.overloadCount > 0 ? sq.overloadCount : '-'}</span>
                </div>
              </div>
            ))}
            {squadList.length === 0 && (
              <div className="col-span-full text-center py-8 text-gray-400 italic">No capacity data available for {selectedSquadMonth}</div>
            )}
          </div>
        </div>
      </div>

      {syncState.isOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[99] flex items-center justify-center p-4 shadow-2xl">
          <div className="bg-white rounded-xl shadow-2xl border border-gray-100 max-w-5xl w-full p-6 animate-in fade-in zoom-in duration-200">
            <h2 className="text-xl font-bold text-gray-900 mb-1">Sync data from Google Sheets</h2>
            <p className="text-sm text-gray-500 mb-5">Select the sheets to import into the Lumina database.</p>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 max-h-64 overflow-y-auto mb-5 p-1 custom-scrollbar">
              {syncState.mappings.map(mapping => {
                const isSelected = syncState.selectedKeys.includes(mapping.id);
                return (
                  <label key={mapping.id} className={`flex items-center gap-3 p-3 rounded-lg border transition-all cursor-pointer ${isSelected ? 'bg-indigo-50 border-indigo-200 shadow-sm' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <input type="checkbox" className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 bg-white" checked={isSelected} onChange={() => toggleSyncSelection(mapping.id)} disabled={syncState.isSyncing} />
                    <div className="flex flex-col">
                      <span className="text-sm font-semibold text-gray-800">{mapping.name}</span>
                      <span className="text-[10px] font-medium text-gray-400 uppercase tracking-wider">{mapping.type}</span>
                    </div>
                  </label>
                );
              })}
            </div>

            {syncState.total > 0 && (
              <div className="mb-5 bg-gray-50 p-4 rounded-lg border border-gray-100">
                <div className="flex justify-between text-xs font-semibold text-gray-600 mb-2 tracking-wide">
                  <span>{syncState.isSyncing ? `Syncing: ${syncState.currentSheet}` : syncState.currentSheet}</span>
                  <span>{Math.round((syncState.progress / syncState.total) * 100)}% ({syncState.progress}/{syncState.total})</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                  <div className="bg-indigo-600 h-full rounded-full transition-all duration-500 ease-out relative" style={{ width: `${(syncState.progress / syncState.total) * 100}%` }}>
                    {syncState.isSyncing && <div className="absolute top-0 left-0 right-0 bottom-0 bg-white/20 animate-pulse" />}
                  </div>
                </div>
                <div className="mt-3 flex flex-col gap-1 text-[11px] font-mono text-gray-500 max-h-16 overflow-y-auto">
                  {syncState.logs.slice(-4).map((line, index) => <span key={index}>{line}</span>)}
                </div>
              </div>
            )}

            {syncState.results.length > 0 && (
              <div className="mb-5 space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <SyncMetric label="Synced" value={syncOverview.synced} tone="blue" />
                  <SyncMetric label="Total rows" value={syncOverview.rows} tone="slate" />
                  <SyncMetric label="Skipped" value={syncOverview.skipped} tone={syncOverview.skipped > 0 ? 'amber' : 'green'} />
                  <SyncMetric label="Replaced / deleted" value={syncOverview.deleted} tone="rose" />
                </div>

                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-[1.4fr_120px_140px_1.8fr] gap-3 px-4 py-3 bg-gray-50 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    <span>Sheet</span><span>Status</span><span>Metrics</span><span>Issues / Notes</span>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
                    {syncState.results.map((result, index) => {
                      const isError = result.status === 'error';
                      const hasWarning = !isError && (result.status === 'warning' || result.skippedCount > 0);
                      const badgeClass = isError ? 'bg-rose-100 text-rose-700' : hasWarning ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700';
                      const badgeLabel = isError ? 'Failed' : hasWarning ? 'Warning' : 'Success';
                      return (
                        <div key={`${result.sheetId}-${index}`} className="grid grid-cols-[1.4fr_120px_140px_1.8fr] gap-3 px-4 py-3 text-sm items-start">
                          <div>
                            <div className="font-semibold text-gray-900">{result.sheet}</div>
                            <div className="text-[11px] text-gray-400 uppercase tracking-wide">{result.model || '(unknown model)'}</div>
                          </div>
                          <div><span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold ${badgeClass}`}>{badgeLabel}</span></div>
                          <div className="text-[12px] leading-5 text-gray-600">
                            <div>Synced: <span className="font-semibold text-gray-900">{result.syncedCount}</span></div>
                            <div>Total rows: <span className="font-semibold text-gray-900">{result.totalRows}</span></div>
                            <div>Skipped: <span className={`font-semibold ${result.skippedCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>{result.skippedCount}</span></div>
                            {result.deletedCount > 0 && <div>Deleted: <span className="font-semibold text-rose-700">{result.deletedCount}</span></div>}
                          </div>
                          <div className="space-y-2">
                            {result.issues && result.issues.length > 0 ? (
                              <div className="flex flex-wrap gap-2">
                                {result.issues.map(issue => {
                                  const issueClass = isError ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-amber-50 border-amber-200 text-amber-800';
                                  const sampleClass = isError ? 'text-rose-700' : 'text-amber-700';
                                  return (
                                    <div key={`${result.sheetId}-${issue.key}`} className={`px-2.5 py-1.5 rounded-lg border text-[11px] ${issueClass}`}>
                                      <span className="font-semibold">{issue.label}:</span> {issue.count}
                                      {issue.samples && issue.samples.length > 0 && (
                                        <div className={`mt-1 break-words ${sampleClass}`}>{formatDetails(issue.samples[0])}</div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="text-[12px] text-emerald-700 font-medium">No data issues detected.</div>
                            )}
                            {result.notes && result.notes.length > 0 && (
                              <div className="space-y-1">
                                {result.notes.map((note, noteIndex) => (
                                  <div key={`${result.sheetId}-note-${noteIndex}`} className="text-[12px] text-gray-500">{note}</div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-between items-center pt-2">
              <button
                onClick={() => setSyncState(prev => ({ ...prev, selectedKeys: prev.selectedKeys.length === prev.mappings.length ? [] : prev.mappings.map(item => item.id) }))}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
                disabled={syncState.isSyncing}>
                {syncState.selectedKeys.length === syncState.mappings.length ? 'Deselect all' : 'Select all'}
              </button>
              <div className="flex gap-3 items-center">
                {!syncState.isSyncing && (
                  <button onClick={() => setSyncState(prev => ({ ...prev, isOpen: false }))} className="px-4 py-2 bg-white border border-gray-200 shadow-sm rounded-lg text-gray-600 hover:bg-gray-50 text-sm font-semibold transition-colors">
                    Close
                  </button>
                )}
                {!syncState.isSyncing && syncState.failedKeys.length > 0 && (
                  <button onClick={retryFailed} className="px-4 py-2 bg-orange-50 border border-orange-300 rounded-lg text-orange-700 hover:bg-orange-100 text-sm font-semibold transition-colors flex items-center gap-1.5">
                    <span>Retry failed sheets ({syncState.failedKeys.length})</span>
                  </button>
                )}
                <button onClick={() => executeSync()} disabled={syncState.isSyncing || syncState.selectedKeys.length === 0} className="frappe-btn flex items-center justify-center gap-2 min-w-[180px]">
                  {syncState.isSyncing ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Activity size={16} />}
                  {syncState.isSyncing ? 'Syncing...' : 'Start sync'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
