import { useState, useEffect, useMemo, Dispatch, SetStateAction } from 'react';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { LayoutGrid } from 'lucide-react';
import { toast } from 'react-hot-toast';
import type { Employee } from '../types/api';

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (value: string): void => {
    if (value === '__CLEAR__') { setter([]); return; }
    setter(prev => prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]);
  };

export default function Employees() {
  const [data, setData] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSquads, setSelectedSquads] = useState<string[]>([]);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedTypeNames, setSelectedTypeNames] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchData = async (): Promise<void> => {
      try {
        const res = await api.get('/api/employees');
        setData(res.data);
      } catch (err: unknown) {
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load employees');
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
      squads:      getUnique('squad', 'name'),
      chapters:    getUnique('chapter', 'name'),
      departments: getUnique('department'),
      roles:       getUnique('role'),
      typeNames:   getUnique('typeName'),
    };
  }, [data]);

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(emp => {
      const squad    = emp.squad?.name || '';
      const chapter  = emp.chapter?.name || '';
      const dept     = emp.department || '';
      const role     = emp.role || '';
      const typeName = emp.typeName || '';

      if (selectedSquads.length > 0 && !selectedSquads.includes(squad)) return false;
      if (selectedChapters.length > 0 && !selectedChapters.includes(chapter)) return false;
      if (selectedDepartments.length > 0 && !selectedDepartments.includes(dept)) return false;
      if (selectedRoles.length > 0 && !selectedRoles.includes(role)) return false;
      if (selectedTypeNames.length > 0 && !selectedTypeNames.includes(typeName)) return false;

      if (selectedTypeNames.length === 0) {
        const lowerType = typeName.toLowerCase();
        if (lowerType.includes('resignation') || lowerType.includes('freelancer')) return false;
      }

      if (q) {
        const hay = `${emp.fullName || ''} ${emp.email || ''} ${emp.jobTitle || ''} ${emp.id || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [data, selectedSquads, selectedChapters, selectedDepartments, selectedRoles, selectedTypeNames, search]);

  const columns: DataTableColumn[] = [
    { title: 'ID', key: 'id', sortKey: 'id', className: 'w-24 text-gray-500 font-mono text-xs hidden lg:table-cell' },
    { title: 'Full Name', key: 'fullName', sortKey: 'fullName', render: (r) => {
      const row = r as unknown as Employee;
      return (
        <div className="flex flex-col">
          <span className="font-medium text-gray-900">{row.fullName}</span>
          <span className="text-xs text-gray-500">{row.email}</span>
        </div>
      );
    }},
    { title: 'Department', key: 'department', sortKey: 'department' },
    { title: 'Title', key: 'jobTitle', sortKey: 'jobTitle', className: 'hidden md:table-cell' },
    { title: 'Role', key: 'role', sortKey: 'role' },
    { title: 'Squad', key: 'squad.name', sortKey: 'squad.name', render: (r) => (r as unknown as Employee).squad?.name || '-' },
    { title: 'Chapter', key: 'chapter.name', sortKey: 'chapter.name', render: (r) => (r as unknown as Employee).chapter?.name || '-', className: 'hidden lg:table-cell' },
    { title: 'Type', key: 'typeName', sortKey: 'typeName' },
    { title: 'Level', key: 'level', sortKey: 'level', render: (r) => {
      const lvl = (r as unknown as Employee).level || 'N/A';
      return (
        <span className="px-2 py-0.5 text-xs bg-blue-50 text-blue-700 border border-blue-100 rounded shadow-sm font-medium">
          {lvl}
        </span>
      );
    }},
    { title: 'Seniority', key: 'seniority', sortKey: 'seniority', render: (r) => (
      <span className="font-mono text-xs font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">{(r as unknown as Employee).seniority || 0}</span>
    )},
    { title: 'Join Date', key: 'startDate', sortKey: 'startDate', render: (r) => {
      const row = r as unknown as Employee;
      return <span className="text-xs text-gray-600">{row.startDate ? new Date(row.startDate).toLocaleDateString('en-GB') : '-'}</span>;
    }},
    { title: 'End Date', key: 'endDate', sortKey: 'endDate', render: (r) => {
      const row = r as unknown as Employee;
      return <span className="text-xs text-gray-400">{row.endDate ? new Date(row.endDate).toLocaleDateString('en-GB') : '-'}</span>;
    }},
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Employees</h1>
          <p className="text-sm text-gray-500 mt-1">Manage team members, roles, and squad allocations.</p>
        </div>
      </div>

      <div className="frappe-card w-full p-4 bg-white flex flex-wrap gap-4 items-center justify-between shadow-sm">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, email, title..."
            className="frappe-input h-8 py-0 px-3 text-sm w-52"
          />
          <FilterDropdown label="Department" options={filterOptions.departments} selectedValues={selectedDepartments} onToggle={toggleFilter(setSelectedDepartments)} />
          <FilterDropdown label="Squad" options={filterOptions.squads} selectedValues={selectedSquads} onToggle={toggleFilter(setSelectedSquads)} />
          <FilterDropdown label="Chapter" options={filterOptions.chapters} selectedValues={selectedChapters} onToggle={toggleFilter(setSelectedChapters)} />
          <FilterDropdown label="Role" options={filterOptions.roles} selectedValues={selectedRoles} onToggle={toggleFilter(setSelectedRoles)} />
          <FilterDropdown label="Type Name" options={filterOptions.typeNames} selectedValues={selectedTypeNames} onToggle={toggleFilter(setSelectedTypeNames)} />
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
            <option value="chapter.name">Chapter</option>
            <option value="department">Department</option>
            <option value="role">Role</option>
          </select>
        </div>
      </div>

      <DataTable columns={columns} data={filteredData as never[]} isLoading={loading} groupBy={groupBy} />
    </div>
  );
}
