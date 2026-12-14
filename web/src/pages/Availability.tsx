import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import { getMonthKey, processAvailability } from '../utils/allocationLogic';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { LayoutGrid, AlertCircle, Filter, Eye } from 'lucide-react';
import { toast } from 'react-hot-toast';

interface AvailabilityRow {
  employeeId: string;
  employeeName: string;
  squadName: string;
  typeName: string;
  seniority: number;
  chapterName?: string;
  [key: string]: unknown;
}

interface BreakdownItem {
  projName: string;
  workload: number;
}

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (value: string): void => {
    if (value === '__CLEAR__') { setter([]); return; }
    setter(prev => prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]);
  };

export default function Availability() {
  const [rawData, setRawData] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSquads, setSelectedSquads] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [workloadPreset, setWorkloadPreset] = useState('ALL');
  const [viewMode, setViewMode] = useState<'total' | 'billable'>('total');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchData = async (): Promise<void> => {
      try {
        const res = await api.get('/api/availability');
        setRawData(res.data);
      } catch (err: unknown) {
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load availability data');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const { processedData, visibleMonths } = useMemo((): { processedData: AvailabilityRow[]; visibleMonths: string[] } => {
    if (rawData.length === 0) return { processedData: [], visibleMonths: [] };
    const { data, monthHeaders } = processAvailability(rawData, viewMode) as { data: AvailabilityRow[]; monthHeaders: string[] };
    return { processedData: data, visibleMonths: monthHeaders };
  }, [rawData, viewMode]);

  const filterOptions = useMemo(() => ({
    squads: [...new Set(processedData.map(r => r.squadName).filter((v): v is string => Boolean(v) && v !== '-'))].sort(),
    types:  [...new Set(processedData.map(r => r.typeName).filter((v): v is string => Boolean(v) && v !== '-'))].sort(),
  }), [processedData]);

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return processedData.filter(row => {
      if (selectedSquads.length > 0 && !selectedSquads.includes(row.squadName)) return false;
      if (selectedTypes.length > 0 && !selectedTypes.includes(row.typeName)) return false;
      if (q) {
        const hay = `${row.employeeName || ''} ${row.employeeId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (workloadPreset !== 'ALL') {
        const now = new Date();
        const currentMonthKey = getMonthKey(now.getFullYear(), now.getMonth()) as string;
        const availability = row[currentMonthKey];
        if (typeof availability !== 'number') return false;
        if (workloadPreset === 'FREE' && availability < 50) return false;
        if (workloadPreset === 'BUSY' && availability > 20) return false;
        if (workloadPreset === 'CRITICAL' && availability >= 0) return false;
      }

      return true;
    });
  }, [processedData, selectedSquads, selectedTypes, workloadPreset, search]);

  const baseColumns = useMemo<DataTableColumn[]>(() => [
    { title: 'Employee', key: 'employeeName', sortKey: 'employeeName', className: 'w-48 whitespace-nowrap', render: r => {
      const row = r as unknown as AvailabilityRow;
      return (
        <div className="flex flex-col w-48">
          <span className="font-medium text-gray-900 truncate" title={row.employeeName}>{row.employeeName}</span>
          <span className="text-[10px] font-mono text-gray-400">{row.employeeId}</span>
        </div>
      );
    }},
    { title: 'Squad',    key: 'squadName', sortKey: 'squadName', className: 'w-28 whitespace-nowrap', render: r => <span className="text-xs text-gray-600">{(r as unknown as AvailabilityRow).squadName}</span> },
    { title: 'Type',     key: 'typeName',  sortKey: 'typeName',  className: 'w-28 whitespace-nowrap', render: r => <span className="text-xs text-gray-500">{(r as unknown as AvailabilityRow).typeName}</span> },
    { title: 'Seniority', key: 'seniority', sortKey: 'seniority', className: 'text-center w-20', cellClassName: 'text-center', render: r => (
      <span className="font-medium text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">{(r as unknown as AvailabilityRow).seniority}</span>
    )},
  ], []);

  const monthColumns: DataTableColumn[] = visibleMonths.map(month => ({
    title: month,
    key: month,
    sortKey: month,
    className: 'text-center min-w-[75px]',
    cellClassName: 'text-center',
    render: (r) => {
      const row = r as unknown as AvailabilityRow;
      const avail = row[month] as number | undefined;
      const workload = (row[`_wl_${month}`] as number | undefined) ?? 0;
      const breakdown = (row[`_bd_${month}`] as BreakdownItem[] | undefined) ?? [];

      if (typeof avail !== 'number') return <span className="text-gray-300">-</span>;

      let colorClass: string;
      let bgStyle: string;
      if (avail >= 80) {
        colorClass = 'text-emerald-700 font-bold';
        bgStyle = 'bg-emerald-50 border-emerald-200';
      } else if (avail >= 50) {
        colorClass = 'text-blue-700';
        bgStyle = 'bg-blue-50 border-blue-200';
      } else if (avail >= 20) {
        colorClass = 'text-amber-700';
        bgStyle = 'bg-amber-50 border-amber-200';
      } else if (avail >= 0) {
        colorClass = 'text-orange-700 font-semibold';
        bgStyle = 'bg-orange-50 border-orange-200';
      } else {
        colorClass = 'text-red-700 font-bold';
        bgStyle = 'bg-red-100 border-red-300';
      }

      const tooltip = breakdown.length > 0
        ? `Workload: ${workload}%\n${breakdown.map(b => `${b.projName}: ${b.workload}%`).join('\n')}`
        : `Workload: ${workload}%`;

      return (
        <span className={`inline-block px-2 py-0.5 text-xs rounded border cursor-help ${bgStyle} ${colorClass}`} title={tooltip}>
          {avail}%
        </span>
      );
    },
  }));

  const columns: DataTableColumn[] = useMemo(() => [...baseColumns, ...monthColumns], [baseColumns, monthColumns]);

  const defaultVisibleKeys = useMemo(() => {
    const now = new Date();
    const defaultMonths: string[] = [];
    for (let i = -1; i <= 4; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      defaultMonths.push(getMonthKey(d.getFullYear(), d.getMonth()) as string);
    }
    const baseKeys = baseColumns.map(c => c.key).filter((k): k is string => k != null);
    return [...baseKeys, ...defaultMonths];
  }, [baseColumns]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Resource Availability</h1>
          <p className="text-sm text-gray-500 mt-1">
            One row per employee — showing monthly availability ({viewMode === 'total' ? 'all projects' : 'billable only'}).
          </p>
        </div>
        <div className="text-sm text-gray-400">
          {!loading && <span>{filteredData.length} employees</span>}
        </div>
      </div>

      <div className="frappe-card w-full p-4 bg-white flex flex-wrap gap-4 items-center justify-between shadow-sm">
        <div className="flex flex-wrap gap-3 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search employee..."
            className="frappe-input h-8 py-0 px-3 text-sm w-44"
          />
          <div className="w-px h-6 bg-gray-200"></div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1"><Eye size={12} /> View</span>
            <div className="flex bg-gray-100 p-0.5 rounded-lg border border-gray-200">
              <button
                onClick={() => setViewMode('total')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${viewMode === 'total' ? 'bg-white shadow text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Idle
              </button>
              <button
                onClick={() => setViewMode('billable')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${viewMode === 'billable' ? 'bg-white shadow text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Max Available
              </button>
            </div>
          </div>

          <div className="w-px h-6 bg-gray-200"></div>

          <FilterDropdown label="Squad" options={filterOptions.squads} selectedValues={selectedSquads} onToggle={toggleFilter(setSelectedSquads)} />
          <FilterDropdown label="Type"  options={filterOptions.types}  selectedValues={selectedTypes}  onToggle={toggleFilter(setSelectedTypes)} />

          <div className="w-px h-6 bg-gray-200"></div>

          <div className="flex items-center gap-1 bg-gray-50 p-0.5 rounded-lg border border-gray-200">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider px-2 flex items-center gap-1"><Filter size={12} /> Avail.</span>
            <button onClick={() => setWorkloadPreset('ALL')}      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${workloadPreset === 'ALL'      ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>All</button>
            <button onClick={() => setWorkloadPreset('FREE')}     className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${workloadPreset === 'FREE'     ? 'bg-emerald-100 text-emerald-800' : 'text-gray-500 hover:text-gray-700'}`}>Free (≥50%)</button>
            <button onClick={() => setWorkloadPreset('BUSY')}     className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${workloadPreset === 'BUSY'     ? 'bg-amber-100 text-amber-800' : 'text-gray-500 hover:text-gray-700'}`}>Busy (≤20%)</button>
            <button onClick={() => setWorkloadPreset('CRITICAL')} className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors flex items-center gap-1 ${workloadPreset === 'CRITICAL' ? 'bg-red-100 text-red-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
              <AlertCircle size={12} /> Overloaded
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600 flex items-center gap-1"><LayoutGrid size={14} /> Group By:</span>
          <select className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white shadow-sm focus:ring-2 focus:ring-indigo-200 focus:border-indigo-300 outline-none" value={groupBy || ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option>
            <option value="squadName">Squad</option>
            <option value="chapterName">Chapter</option>
            <option value="typeName">Type</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-4 text-[10px] font-medium text-gray-500 px-1">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-50 border border-emerald-200"></span> ≥80% Free</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-blue-50 border border-blue-200"></span> 50-79%</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-50 border border-amber-200"></span> 20-49%</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-orange-50 border border-orange-200"></span> 1-19%</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-100 border border-red-300"></span> Overloaded</span>
        <span className="ml-auto text-gray-400 italic">Hover cells to see project breakdown</span>
      </div>

      <DataTable
        columns={columns}
        data={filteredData as never[]}
        isLoading={loading}
        groupBy={groupBy}
        defaultVisibleKeys={defaultVisibleKeys}
      />
    </div>
  );
}
