import { useState, useEffect, useMemo } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ShieldCheck, Search, ChevronDown, Mail, Settings } from 'lucide-react';
import { toast } from 'react-hot-toast';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import type { RbacEmployee, RbacPermission } from '../types/api';

declare global {
  interface Window { __ALL_ROLES: string[]; }
}

const ROLE_COLORS: Record<string, string> = {
  Admin:             'bg-red-100 text-red-700 border-red-200',
  PMO:               'bg-purple-100 text-purple-700 border-purple-200',
  'Project Manager': 'bg-blue-100 text-blue-700 border-blue-200',
  'Account Manager': 'bg-orange-100 text-orange-700 border-orange-200',
  'Squad Lead':      'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Chapter Lead':    'bg-cyan-100 text-cyan-700 border-cyan-200',
  Employee:          'bg-gray-100 text-gray-600 border-gray-200',
};

const getRoleColor = (role: string): string => ROLE_COLORS[role] || 'bg-indigo-100 text-indigo-700 border-indigo-200';

interface RoleBadgeProps { role: string; editable: boolean; onSelect: (r: string) => void; }

function RoleBadge({ role, editable, onSelect }: RoleBadgeProps) {
  const [open, setOpen] = useState(false);
  const cls = ROLE_COLORS[role] || ROLE_COLORS.Employee;
  if (!editable) return <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${cls}`}>{role || 'Employee'}</span>;
  return (
    <div className="relative">
      <button onClick={() => setOpen(p => !p)}
        className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold border cursor-pointer hover:opacity-80 transition-opacity ${cls}`}>
        {role || 'Employee'} <ChevronDown size={11} />
      </button>
      {open && (
        <div className="absolute z-20 top-7 left-0 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-36">
          {window.__ALL_ROLES.map(r => (
            <button key={r} onClick={() => { onSelect(r); setOpen(false); }}
              className={`w-full text-left px-3 py-1.5 text-xs font-semibold hover:bg-gray-50 flex items-center gap-2 ${r === role ? 'text-indigo-700' : 'text-gray-700'}`}>
              <span className={`w-2 h-2 rounded-full inline-block ${getRoleColor(r).split(' ')[0]}`}></span>
              {r}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RbacManager() {
  const { isAdmin } = useAuth();
  const [employees, setEmployees] = useState<RbacEmployee[]>([]);
  const [permissions, setPermissions] = useState<RbacPermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [tab, setTab] = useState<'users' | 'matrix' | 'system'>('users');
  const [triggeringCron, setTriggeringCron] = useState('');
  const [projectWritebackMode, setProjectWritebackMode] = useState('db_only');
  const [savingWritebackMode, setSavingWritebackMode] = useState(false);
  const [weeklyReportRecipient, setWeeklyReportRecipient] = useState('');
  const [savingWeeklyReportRecipient, setSavingWeeklyReportRecipient] = useState(false);

  const triggerCron = async (type: string): Promise<void> => {
    const targetSquad = prompt(`[TESTING] Enter a squad name for the test report (leave blank for all squads):`);
    if (targetSquad === null) return;

    setTriggeringCron(type);
    try {
      const endpoint = type === 'weekly' ? '/api/cron/weekly-summary' : '/api/cron/monthly-summary';
      await api.post(endpoint, { targetEmail: 'test-pmo@example.test', targetSquadName: targetSquad || undefined });
      alert(`✅ ${type === 'weekly' ? 'Weekly' : 'Monthly'} summary triggered! Check the local Mailpit inbox.`);
    } catch {
      alert(`❌ Failed to trigger ${type} cron.`);
    } finally {
      setTriggeringCron('');
    }
  };

  useEffect(() => {
    Promise.all([
      api.get('/api/rbac/roles'),
      api.get('/api/rbac/permissions'),
      api.get('/api/settings/project-writeback-mode'),
      api.get('/api/settings/weekly-report-recipient'),
    ]).then(([empRes, permRes, settingsRes, weeklyRecipientRes]) => {
      setEmployees(empRes.data);
      setPermissions(permRes.data);
      setProjectWritebackMode(settingsRes.data?.mode || 'db_only');
      setWeeklyReportRecipient(weeklyRecipientRes.data?.email || '');
    }).catch((err: unknown) => {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to load RBAC settings');
    }).finally(() => setLoading(false));
  }, []);

  const handleProjectWritebackModeSave = async (): Promise<void> => {
    setSavingWritebackMode(true);
    try {
      const res = await api.patch('/api/settings/project-writeback-mode', { mode: projectWritebackMode });
      setProjectWritebackMode(res.data?.mode || projectWritebackMode);
      alert('Project edit sync mode saved.');
    } catch {
      alert('Failed to save project edit sync mode.');
    } finally {
      setSavingWritebackMode(false);
    }
  };

  const handleWeeklyRecipientSave = async (): Promise<void> => {
    setSavingWeeklyReportRecipient(true);
    try {
      const res = await api.patch('/api/settings/weekly-report-recipient', { email: weeklyReportRecipient });
      setWeeklyReportRecipient(res.data?.email || weeklyReportRecipient);
      alert('Weekly report recipient saved.');
    } catch {
      alert('Failed to save weekly report recipient.');
    } finally {
      setSavingWeeklyReportRecipient(false);
    }
  };

  const handleRoleChange = async (empId: string, newRole: string): Promise<void> => {
    setSaving(empId);
    try {
      await api.patch(`/api/rbac/roles/${empId}`, { role: newRole });
      setEmployees(prev => prev.map(e => e.id === empId ? { ...e, role: newRole } : e));
    } catch {
      alert('Failed to update role.');
    } finally {
      setSaving(null);
    }
  };

  const filtered = useMemo(() => employees.filter(e => {
    if (filterRole && (e.role || 'Employee') !== filterRole) return false;
    if (search && !e.fullName?.toLowerCase().includes(search.toLowerCase()) && !e.email?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [employees, search, filterRole]);

  const dynamicRoles = useMemo(() => {
    const s = new Set(['Admin', 'PMO', 'Project Manager', 'Account Manager', 'Squad Lead', 'Chapter Lead', 'Employee']);
    permissions.forEach(p => s.add(p.role));
    employees.forEach(e => { if (e.role) s.add(e.role); });
    return Array.from(s).sort();
  }, [permissions, employees]);

  window.__ALL_ROLES = dynamicRoles;

  const allResources = useMemo(() => [...new Set(permissions.map(p => p.resource))].filter(r => r !== '*').sort(), [permissions]);

  const matrix = useMemo(() => {
    const m: Record<string, Record<string, string[]>> = {};
    dynamicRoles.forEach(r => { m[r] = {}; allResources.forEach(res => { m[r][res] = []; }); });
    permissions.forEach(p => {
      if (p.resource === '*') {
        allResources.forEach(res => { if (!m[p.role]) m[p.role] = {}; (m[p.role][res] = m[p.role][res] || []).push('*'); });
      } else {
        if (m[p.role] && m[p.role][p.resource] !== undefined) m[p.role][p.resource].push(p.action);
      }
    });
    return m;
  }, [permissions, allResources, dynamicRoles]);

  const userColumns: DataTableColumn[] = [
    { title: 'Employee', key: 'fullName', sortKey: 'fullName', render: e => <span className="font-medium text-gray-900 text-sm">{(e as unknown as RbacEmployee).fullName}</span> },
    { title: 'Email', key: 'email', sortKey: 'email', render: e => <span className="text-xs text-gray-500 font-mono">{(e as unknown as RbacEmployee).email}</span> },
    { title: 'Job Title', key: 'jobTitle', sortKey: 'jobTitle', render: e => <span className="text-xs text-gray-500">{(e as unknown as RbacEmployee).jobTitle || '-'}</span> },
    { title: 'Squad', key: 'squad.name', sortKey: 'squad.name', render: e => <span className="text-xs text-gray-500">{(e as unknown as RbacEmployee).squad?.name || '-'}</span> },
    { title: 'Role', key: 'role', sortKey: 'role', render: e => {
      const emp = e as unknown as RbacEmployee;
      return <RoleBadge role={emp.role || 'Employee'} editable={emp.id !== 'DEMO-ADMIN'} onSelect={(r) => handleRoleChange(emp.id, r)} />;
    }},
    { title: '', key: 'savingStatus', render: e => saving === (e as unknown as RbacEmployee).id ? <span className="animate-pulse text-indigo-500 text-xs">Saving…</span> : null },
  ];

  const matrixData = allResources.map(res => ({ resource: res }));

  const matrixColumns: DataTableColumn[] = [
    { title: 'Resource', key: 'resource', className: 'min-w-[140px] bg-gray-50', render: r => <span className="font-mono text-xs text-gray-700 font-medium">{(r as unknown as { resource: string }).resource}</span> },
    ...dynamicRoles.map(role => ({
      title: role,
      key: `role_${role}`,
      className: 'min-w-[90px] text-center',
      cellClassName: 'text-center',
      render: (row: Record<string, unknown>) => {
        const res = (row as { resource: string }).resource;
        const actions = matrix[role]?.[res] || [];
        const hasWild = actions.includes('*');
        const hasRead = hasWild || actions.includes('read');
        const hasWrite = hasWild || actions.includes('write');
        if (hasWild) return <span className="text-green-600 font-bold">✦ all</span>;
        return (
          <div className="flex items-center justify-center gap-1">
            {hasRead && <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-50 text-blue-700 font-semibold">read</span>}
            {hasWrite && <span className="px-1.5 py-0.5 rounded text-[10px] bg-green-50 text-green-700 font-semibold">write</span>}
            {!hasRead && !hasWrite && <span className="text-gray-300">—</span>}
          </div>
        );
      },
    })),
  ];

  if (!isAdmin) return (
    <div className="flex flex-col items-center justify-center h-64 text-gray-500">
      <ShieldCheck size={48} className="mb-3 text-gray-300" />
      <p className="font-semibold">Access Denied</p>
      <p className="text-sm text-gray-400 mt-1">Only Admins can manage roles and permissions.</p>
    </div>
  );

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2 mb-1"><Settings size={24} className="text-indigo-600" /> Settings</h1>
        <p className="text-sm text-gray-500">Manage user roles, access permissions, and system tools across Lumina PMO.</p>
      </div>

      <div className="border-b border-gray-200 flex gap-1">
        {([['users', 'User Roles'], ['matrix', 'Permission Matrix'], ['system', 'System Tools']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id as 'users' | 'matrix' | 'system')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === id ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <>
          <div className="frappe-card p-4 flex flex-wrap gap-3 items-center">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input className="frappe-input h-8 py-0 pl-8 pr-3 text-sm w-52" placeholder="Search name or email…" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select className="frappe-input h-8 py-0 px-2 text-sm w-36" value={filterRole} onChange={e => setFilterRole(e.target.value)}>
              <option value="">All Roles</option>
              {dynamicRoles.map(r => <option key={r}>{r}</option>)}
            </select>
            <span className="text-xs text-gray-400 ml-auto">{filtered.length} users</span>
          </div>
          <div className="frappe-card overflow-hidden">
            <DataTable columns={userColumns} data={filtered as never[]} isLoading={loading} />
          </div>
        </>
      )}

      {tab === 'matrix' && (
        <div className="frappe-card overflow-hidden">
          <DataTable columns={matrixColumns} data={matrixData as never[]} isLoading={loading} />
        </div>
      )}

      {tab === 'system' && (
        <div className="space-y-4">
          <div className="frappe-card p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
              <Settings size={20} className="text-gray-500" /> Project Edit Sync
            </h3>
            <p className="text-sm text-gray-500 mb-5">Choose how Lumina handles editable Project fields after saving to the local DB.</p>
            <div className="flex flex-col gap-4 rounded-lg border border-gray-200 p-4">
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => setProjectWritebackMode('db_only')}
                  className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${projectWritebackMode === 'db_only' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}>
                  DB only
                </button>
                <button type="button" onClick={() => setProjectWritebackMode('db_and_sheets')} disabled title="Google Sheets writeback is disabled in local."
                  className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${projectWritebackMode === 'db_and_sheets' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}>
                  DB + Google Sheets
                </button>
              </div>
              <p className="text-xs text-gray-500">Local uses DB only. Google Sheets sync and writeback are disabled.</p>
              <div>
                <button type="button" onClick={handleProjectWritebackModeSave} disabled={savingWritebackMode}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50">
                  {savingWritebackMode ? 'Saving...' : 'Save Sync Mode'}
                </button>
              </div>
            </div>
          </div>

          <div className="frappe-card p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
              <Settings size={20} className="text-gray-500" /> Background Jobs & Emails
            </h3>
            <p className="text-sm text-gray-500 mb-6">Scheduled jobs are disabled in local. Reports sent from Project Detail are captured in the local Mailpit inbox.</p>
            <div className="p-4 border border-gray-200 rounded-lg flex flex-col gap-4">
              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-semibold text-gray-800">Weekly Report Recipient (To)</h4>
                <p className="text-xs text-gray-500 mt-1 mb-3">This email is used as the primary To recipient when PM sends weekly report from Project Detail.</p>
                <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                  <input type="email" className="frappe-input h-9 py-1.5 px-3 text-sm w-full sm:max-w-md"
                    placeholder="pmo.delivery@example.test"
                    value={weeklyReportRecipient}
                    onChange={(e) => setWeeklyReportRecipient(e.target.value)} />
                  <button type="button" onClick={handleWeeklyRecipientSave} disabled={savingWeeklyReportRecipient}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50">
                    {savingWeeklyReportRecipient ? 'Saving...' : 'Save Recipient'}
                  </button>
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-gray-800">Trigger PMO Summary Emails</h4>
                <p className="text-xs text-gray-500 mt-1 mb-3">Automated summary emails are unavailable in this sandbox.</p>
                <div className="flex gap-3">
                  <button onClick={() => triggerCron('weekly')} disabled title="Scheduled integration jobs are disabled in local."
                    className="bg-indigo-100 text-indigo-700 hover:bg-indigo-200 px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 transition-colors disabled:opacity-50">
                    <Mail size={16} /> {triggeringCron === 'weekly' ? 'Sending...' : 'Trigger Weekly Email'}
                  </button>
                  <button onClick={() => triggerCron('monthly')} disabled title="Scheduled integration jobs are disabled in local."
                    className="bg-indigo-100 text-indigo-700 hover:bg-indigo-200 px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 transition-colors disabled:opacity-50">
                    <Mail size={16} /> {triggeringCron === 'monthly' ? 'Sending...' : 'Trigger Monthly Email'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
