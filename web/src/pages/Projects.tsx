import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { LayoutGrid, ExternalLink, Plus } from 'lucide-react';
import { toast } from 'react-hot-toast';
import ProjectEditDrawer from '../components/forms/ProjectEditDrawer';
import type { Project } from '../types/api';

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (value: string): void => {
    if (value === '__CLEAR__') { setter([]); return; }
    setter(prev => prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]);
  };

export default function Projects() {
  const navigate = useNavigate();
  const [data, setData] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const openCreate = (): void => { setSelectedProject(null); setDrawerOpen(true); };
  const openEdit = (project: Project): void => { setSelectedProject(project); setDrawerOpen(true); };
  const closeDrawer = (): void => setDrawerOpen(false);
  const handleSuccess = async (): Promise<void> => {
    try {
      const res = await api.get('/api/projects');
      setData(res.data);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to refresh projects');
    }
  };

  const [selectedSquads, setSelectedSquads] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedPMs, setSelectedPMs] = useState<string[]>([]);
  const [selectedAMs, setSelectedAMs] = useState<string[]>([]);
  const [selectedDMs, setSelectedDMs] = useState<string[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async (): Promise<void> => {
      try {
        const res = await api.get('/api/projects');
        setData(res.data);
      } catch (err: unknown) {
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load projects');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const filterOptions = useMemo(() => {
    const rows = data as unknown as Record<string, Record<string, unknown>>[];
    const getUnique = (key: string, nestedKey?: string | null): string[] => {
      return [...new Set(rows.map(item => {
        if (nestedKey && item[key]) return String((item[key] as Record<string, unknown>)[nestedKey] || '').trim();
        return String(item[key] || '').trim();
      }).filter(Boolean))].sort();
    };
    return {
      squads: getUnique('squad', 'name'),
      statuses: getUnique('status'),
      pms: getUnique('pm', 'fullName'),
      ams: getUnique('am', 'fullName'),
      dms: getUnique('dm', 'fullName'),
      types: getUnique('type'),
    };
  }, [data]);

  const filteredData = useMemo(() => {
    return data.filter(proj => {
      const squad = proj.squad?.name || '';
      const status = proj.status || '';
      const pm = proj.pm?.fullName || '';
      const am = proj.am?.fullName || '';
      const dm = proj.dm?.fullName || '';
      const type = proj.type || '';

      if (selectedSquads.length > 0 && !selectedSquads.includes(squad)) return false;
      if (selectedPMs.length > 0 && !selectedPMs.includes(pm)) return false;
      if (selectedAMs.length > 0 && !selectedAMs.includes(am)) return false;
      if (selectedDMs.length > 0 && !selectedDMs.includes(dm)) return false;
      if (selectedTypes.length > 0 && !selectedTypes.includes(type)) return false;
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(status)) return false;

      if (selectedStatuses.length === 0) {
        const lowerStatus = status.toLowerCase();
        if (lowerStatus.includes('closed') || lowerStatus.includes('lost') || lowerStatus.includes('cancelled')) {
          return false;
        }
      }

      return true;
    });
  }, [data, selectedSquads, selectedStatuses, selectedPMs, selectedAMs, selectedDMs, selectedTypes]);

  const columns: DataTableColumn[] = [
    { title: 'Project ID', key: 'id', sortKey: 'id', className: 'w-24 text-gray-500 font-mono text-xs hidden lg:table-cell' },
    { title: 'Project Name', key: 'name', sortKey: 'name', className: 'w-1/4', render: (r) => {
      const row = r as unknown as Project;
      return (
        <div className="flex flex-col gap-0.5">
          <button onClick={() => navigate(`/projects/${row.id}`)}
            className="font-medium text-indigo-700 hover:text-indigo-900 hover:underline text-left flex items-center gap-1 group">
            {row.name}
            <ExternalLink size={12} className="opacity-0 group-hover:opacity-60 transition-opacity" />
          </button>
          {row.subType && <span className="text-xs text-gray-500">{row.subType}</span>}
        </div>
      );
    }},
    { title: 'Type', key: 'type', sortKey: 'type', className: 'hidden md:table-cell' },
    { title: 'Client', key: 'client.name', sortKey: 'client.name', render: (r) => (r as unknown as Project).client?.name || '-' },
    { title: 'Squad', key: 'squad.name', sortKey: 'squad.name', render: (r) => (r as unknown as Project).squad?.name || '-' },
    { title: 'PM', key: 'pm.fullName', sortKey: 'pm.fullName', render: (r) => (r as unknown as Project).pm?.fullName || '-' },
    { title: 'AM', key: 'am.fullName', sortKey: 'am.fullName', render: (r) => (r as unknown as Project).am?.fullName || '-', className: 'hidden lg:table-cell' },
    { title: 'DM', key: 'dm.fullName', sortKey: 'dm.fullName', render: (r) => (r as unknown as Project).dm?.fullName || '-', className: 'hidden lg:table-cell' },
    { title: 'Status', key: 'status', sortKey: 'status', render: (r) => {
      const row = r as unknown as Project;
      const s = (row.status || '').toUpperCase();
      const isGreen = ['ACTIVE', 'WON', 'DELIVERING', 'LIVE'].includes(s);
      const isRed = ['CLOSED', 'LOST', 'CANCELLED', 'LIQUIDATION'].includes(s);
      const isYellow = ['PENDING', 'PIPELINE', 'HOLD', 'PLANNING', 'QUALIFY'].includes(s);
      return (
        <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${
          isGreen ? 'bg-green-100 text-green-700 border border-green-200' :
          isRed ? 'bg-red-100 text-red-700 border border-red-200' :
          isYellow ? 'bg-yellow-100 text-yellow-700 border border-yellow-200' :
          'bg-gray-100 text-gray-700 border border-gray-200'
        }`}>
          {row.status || 'N/A'}
        </span>
      );
    }},
    { title: 'Timeline', key: 'startDate', sortKey: 'startDate', render: (r) => {
      const row = r as unknown as Project;
      const start = row.startDate ? new Date(row.startDate).toLocaleDateString('en-GB') : '?';
      const end = row.endDate ? new Date(row.endDate).toLocaleDateString('en-GB') : '?';
      return <span className="text-xs text-gray-600">{start} → {end}</span>;
    }},
    { title: 'Report Type', key: 'reportType', sortKey: 'reportType', className: 'text-xs text-gray-500' },
    { title: 'Sale MD', key: 'saleMd', sortKey: 'saleMd', className: 'text-right', render: (r) => (
      <span className="font-mono text-xs font-medium text-emerald-600">{(r as unknown as Project).saleMd || 0}</span>
    )},
    { title: 'Alloc MD', key: 'allocMd', sortKey: 'allocMd', className: 'text-right', render: (r) => (
      <span className="font-mono text-xs font-medium text-blue-600">{(r as unknown as Project).allocMd || 0}</span>
    )},
    { title: 'Total Cost MD', key: 'totalCostMd', sortKey: 'totalCostMd', className: 'text-right', render: (r) => (
      <span className="font-mono text-xs font-medium text-red-500">{(r as unknown as Project).totalCostMd || 0}</span>
    )},
    { title: 'Expense MD', key: 'expenseMd', sortKey: 'expenseMd', className: 'text-right hidden xl:table-cell', render: (r) => (
      <span className="font-mono text-xs font-medium text-orange-500">{(r as unknown as Project).expenseMd || 0}</span>
    )},
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Projects</h1>
          <p className="text-sm text-gray-500 mt-1">Track comprehensive PMO project data, allocations, and operations.</p>
        </div>
        <button className="frappe-btn flex items-center gap-2" onClick={openCreate}>
          <Plus size={16} /> New Project
        </button>
      </div>

      <div className="frappe-card w-full p-4 bg-white flex flex-wrap gap-4 items-center justify-between shadow-sm">
        <div className="flex flex-wrap gap-2 items-center">
          <FilterDropdown label="Squad" options={filterOptions.squads} selectedValues={selectedSquads} onToggle={toggleFilter(setSelectedSquads)} />
          <FilterDropdown label="Status" options={filterOptions.statuses} selectedValues={selectedStatuses} onToggle={toggleFilter(setSelectedStatuses)} />
          <div className="w-px h-6 bg-gray-200 mx-1"></div>
          <FilterDropdown label="PM" options={filterOptions.pms} selectedValues={selectedPMs} onToggle={toggleFilter(setSelectedPMs)} />
          <FilterDropdown label="AM" options={filterOptions.ams} selectedValues={selectedAMs} onToggle={toggleFilter(setSelectedAMs)} />
          <FilterDropdown label="DM" options={filterOptions.dms} selectedValues={selectedDMs} onToggle={toggleFilter(setSelectedDMs)} />
          <div className="w-px h-6 bg-gray-200 mx-1"></div>
          <FilterDropdown label="Type" options={filterOptions.types} selectedValues={selectedTypes} onToggle={toggleFilter(setSelectedTypes)} />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600 flex items-center gap-1">
            <LayoutGrid size={14} /> Group By:
          </span>
          <select
            className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-40"
            value={groupBy || ''}
            onChange={(e) => setGroupBy(e.target.value || null)}
          >
            <option value="">None</option>
            <option value="squad.name">Squad</option>
            <option value="pm.fullName">Project Manager</option>
            <option value="am.fullName">Account Manager</option>
            <option value="dm.fullName">Delivery Manager</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredData as never[]}
        isLoading={loading}
        groupBy={groupBy}
        onRowClick={(row) => openEdit(row as unknown as Project)}
      />

      <ProjectEditDrawer
        isOpen={drawerOpen}
        onClose={closeDrawer}
        project={selectedProject}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
