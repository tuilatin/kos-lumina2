import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Users, AlertTriangle, TrendingUp, Milestone, Zap, CreditCard, PiggyBank, CalendarCheck } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { formatDate } from '../utils/allocationLogic';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import { useAuth } from '../context/AuthContext';
import RaidFormDrawer from '../components/forms/RaidFormDrawer';
import ActionFormDrawer from '../components/forms/ActionFormDrawer';
import MilestoneFormDrawer from '../components/forms/MilestoneFormDrawer';
import ProjectEditDrawer from '../components/forms/ProjectEditDrawer';
import Modal from '../components/common/Modal';
import Button from '../components/common/Button';
import api from '../lib/api';
import { getPnlMetric, getPnlProgress, getProjectDescriptionText, getWeeklyStatus, isPnlMetricMissing } from '../utils/projectDetailViewModel';
import type { ProjectDetailData, RaidItem, Action, Milestone as MilestoneType, PnlReport, WeeklyReport, ProjectAlloc, Payment, Budget, Contract } from '../types/api';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtMd = (v: string | number | null | undefined): string => {
  const n = parseFloat(String(v ?? ''));
  return isNaN(n) ? '—' : n.toFixed(2);
};

const STATUS_BADGE: Record<string, string> = {
  DELIVERING:  'bg-green-100 text-green-800',
  PLANNING:    'bg-blue-100 text-blue-800',
  QUALIFY:     'bg-sky-100 text-sky-800',
  LIQUIDATION: 'bg-yellow-100 text-yellow-800',
  CLOSED:      'bg-gray-100 text-gray-600',
  CANCELLED:   'bg-red-100 text-red-700',
};

const RAID_COLORS: Record<string, string> = {
  Risk: 'text-red-700 bg-red-50', Issue: 'text-orange-700 bg-orange-50',
  Action: 'text-blue-700 bg-blue-50', Decision: 'text-green-700 bg-green-50',
};

const TABS = [
  { id: 'overview',     label: 'Overview',     icon: <TrendingUp size={15} /> },
  { id: 'allocations',  label: 'Allocations',  icon: <Users size={15} /> },
  { id: 'milestones',   label: 'Milestones',   icon: <Milestone size={15} /> },
  { id: 'raid',         label: 'RAID',         icon: <AlertTriangle size={15} /> },
  { id: 'pnl',          label: 'PnL',          icon: <TrendingUp size={15} /> },
  { id: 'finance',      label: 'Finance',      icon: <CreditCard size={15} /> },
  { id: 'actions',      label: 'Actions',      icon: <Zap size={15} /> },
  { id: 'reports',      label: 'Weekly',       icon: <CalendarCheck size={15} /> },
];

function getIsoWeekLabel(date = new Date()): string {
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utcDate.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utcDate.getUTCFullYear()}W${String(weekNo).padStart(2, '0')}`;
}

function ragDotClass(status: string | null | undefined): string {
  const s = String(status || '').trim().toLowerCase();
  if (!s) return 'bg-gray-300';
  if (['green', 'g', 'ok', 'done', 'completed'].includes(s)) return 'bg-green-500';
  if (['yellow', 'amber', 'warning', 'at-risk', 'atrisk'].includes(s)) return 'bg-yellow-400';
  if (['red', 'critical', 'blocked'].includes(s)) return 'bg-red-500';
  return 'bg-gray-300';
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface StatCardProps { label: string; value: string | number; sub?: string; color?: 'indigo' | 'green' | 'orange' | 'red'; }

function StatCard({ label, value, sub, color = 'indigo' }: StatCardProps) {
  const cls: Record<string, string> = { indigo: 'text-indigo-700', green: 'text-green-700', orange: 'text-orange-600', red: 'text-red-600' };
  return (
    <div className="frappe-card p-4">
      <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">{label}</p>
      <p className={`text-2xl font-bold ${cls[color]}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

interface PnlCellProps { value: string | number | null | undefined; className?: string; }

function PnlCell({ value, className = '' }: PnlCellProps) {
  if (value == null) return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium text-amber-700 bg-amber-50">Missing input</span>;
  return <span className={className}>{fmtMd(value)}</span>;
}

function MissingBadge() {
  return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium text-amber-700 bg-amber-50">Missing input</span>;
}

const EditPencil = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
  </svg>
);

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { can } = useAuth();
  const [project, setProject] = useState<ProjectDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  const [isRaidOpen, setIsRaidOpen] = useState(false);
  const [selectedRaid, setSelectedRaid] = useState<Partial<RaidItem> | null>(null);

  const [isActionOpen, setIsActionOpen] = useState(false);
  const [selectedAction, setSelectedAction] = useState<Partial<Action> | null>(null);

  const [isMilestoneOpen, setIsMilestoneOpen] = useState(false);
  const [selectedMilestone, setSelectedMilestone] = useState<Partial<MilestoneType> | null>(null);

  const [isProjectEditOpen, setIsProjectEditOpen] = useState(false);
  const [isSendReportOpen, setIsSendReportOpen] = useState(false);
  const [weekReportInput, setWeekReportInput] = useState(getIsoWeekLabel());
  const [sendingReport, setSendingReport] = useState(false);

  const fetchProject = useCallback((): void => {
    setLoading(true);
    api.get(`/api/projects/${id}`)
      .then(res => setProject(res.data))
      .catch((err: unknown) => {
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load project');
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { fetchProject(); }, [fetchProject]);

  const handleSendWeeklyReport = async (): Promise<void> => {
    const weekReport = String(weekReportInput || '').trim();
    if (!weekReport) { toast.error('Week Report is required.'); return; }
    setSendingReport(true);
    try {
      const res = await api.post(`/api/projects/${id}/weekly-reports/send`, { weekReport });
      toast.success(res.data?.message || 'Weekly report sent.');
      const warnings: string[] = Array.isArray(res.data?.warnings) ? res.data.warnings : [];
      warnings.forEach(warning => toast(warning));
      setIsSendReportOpen(false);
      fetchProject();
    } finally {
      setSendingReport(false);
    }
  };

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400 text-sm">Loading project…</div>;
  if (!project) return <div className="flex items-center justify-center h-64 text-red-500 text-sm">Project not found.</div>;

  const statusCls = STATUS_BADGE[(project.status || '').toUpperCase()] || 'bg-gray-100 text-gray-600';
  const closedRaidStatuses = new Set(['closed', 'done', 'resolved', 'cancelled']);
  const openRaid = (project.raidItems || []).filter(r => !closedRaidStatuses.has(String(r.status || '').toLowerCase()));
  const pendingActions = (project.actionItems || []).length;
  const latestPnl = project.pnlReports?.[0];
  const latestReport = project.weeklyReports?.[0];
  const descriptionText = getProjectDescriptionText(project.description);

  const allocCols: DataTableColumn[] = [
    { title: 'Employee', render: (a) => {
      const row = a as unknown as ProjectAlloc;
      return <span className="font-medium text-gray-900">{row.employee?.fullName || row.employeeId}</span>;
    }},
    { title: 'Job Title', render: (a) => <span className="text-sm text-gray-500">{(a as unknown as ProjectAlloc).employee?.jobTitle || '-'}</span> },
    { title: 'Level', render: (a) => <span className="font-mono text-xs">{(a as unknown as ProjectAlloc).employee?.level || '-'}</span> },
    { title: 'Effort', render: (a) => <span className="font-mono font-bold text-indigo-700">{fmtMd((a as unknown as ProjectAlloc).workload)}</span> },
    { title: 'Start', render: (a) => <span className="text-xs text-gray-500">{formatDate((a as unknown as ProjectAlloc).startDate)}</span> },
    { title: 'End', render: (a) => <span className="text-xs text-gray-500">{formatDate((a as unknown as ProjectAlloc).endDate)}</span> },
  ];

  const milestoneCols: DataTableColumn[] = [
    { title: 'Milestone', render: (m) => {
      const row = m as unknown as MilestoneType;
      return <span className="font-medium text-gray-900">{row.deliverableName || '-'}</span>;
    }},
    { title: 'Status', render: (m) => {
      const row = m as unknown as MilestoneType;
      const doneStatuses = new Set(['done', 'completed', 'delivered']);
      const isDone = doneStatuses.has(String(row.deliveryStatus || '').toLowerCase());
      return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${isDone ? 'text-green-700 bg-green-50' : 'text-orange-700 bg-orange-50'}`}>{row.deliveryStatus || '-'}</span>;
    }},
    { title: 'Payment', render: (m) => {
      const row = m as unknown as MilestoneType;
      const paid = row.paymentStatus === 'Received' || row.paymentStatus === 'Paid';
      return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${paid ? 'text-green-700 bg-green-50' : 'text-yellow-700 bg-yellow-50'}`}>{row.paymentStatus || '-'}</span>;
    }},
    { title: 'Acceptance', className: 'max-w-xs truncate', render: (m) => <span className="text-xs text-gray-500">{(m as unknown as MilestoneType).acceptanceCriteria || '-'}</span> },
    { title: 'Start', render: (m) => <span className="text-xs text-gray-400">{formatDate((m as unknown as MilestoneType).startDate)}</span> },
    { title: 'End', render: (m) => <span className="text-xs text-gray-400">{formatDate((m as unknown as MilestoneType).endDate)}</span> },
    { title: '', className: 'w-10 text-right', render: (m) => (
      <button onClick={() => { setSelectedMilestone(m as unknown as MilestoneType); setIsMilestoneOpen(true); }} className="text-gray-400 hover:text-indigo-600">
        <EditPencil />
      </button>
    )},
  ];

  const raidCols: DataTableColumn[] = [
    { title: 'Type', render: (r) => {
      const row = r as unknown as RaidItem;
      return <span className={`px-2 py-0.5 rounded text-xs font-bold ${RAID_COLORS[row.raidType] || 'text-gray-600 bg-gray-100'}`}>{row.raidType}</span>;
    }},
    { title: 'Description', className: 'w-72 max-w-xs', render: (r) => <span className="text-sm text-gray-700 truncate block">{(r as unknown as RaidItem).description || '-'}</span> },
    { title: 'Status', render: (r) => <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">{(r as unknown as RaidItem).status}</span> },
    { title: 'Impact', render: (r) => <span className="text-xs text-gray-500">{(r as unknown as RaidItem).impact || '-'}</span> },
    { title: 'Owner', render: (r) => <span className="text-sm">{(r as unknown as RaidItem).owner?.fullName || '-'}</span> },
    { title: 'Due', render: (r) => <span className="text-xs text-gray-400">{formatDate((r as unknown as RaidItem).targetEndDate)}</span> },
    { title: '', className: 'w-10 text-right', render: (r) => (
      <button onClick={() => { setSelectedRaid(r as unknown as RaidItem); setIsRaidOpen(true); }} className="text-gray-400 hover:text-indigo-600">
        <EditPencil />
      </button>
    )},
  ];

  const pnlCols: DataTableColumn[] = [
    { title: 'Week', render: (p) => <span className="font-mono text-sm font-semibold text-indigo-700">{(p as unknown as PnlReport).weekReport}</span> },
    { title: 'Revenue MD', render: (p) => <PnlCell value={getPnlMetric(p, 'revenue') as number | null} className="font-mono font-semibold text-green-700" /> },
    { title: 'Cost MD', render: (p) => <PnlCell value={getPnlMetric(p, 'cost') as number | null} className="font-mono font-semibold text-orange-600" /> },
    { title: 'Profit MD', render: (p) => <PnlCell value={getPnlMetric(p, 'profit') as number | null} className="font-mono font-bold" /> },
    { title: 'Margin %', render: (p) => {
      const margin = getPnlMetric(p, 'marginPct') as number | null;
      if (margin == null) return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium text-amber-700 bg-amber-50">Missing input</span>;
      return <span className={`text-xs font-bold ${margin >= 0 ? 'text-green-700' : 'text-red-600'}`}>{Number(margin).toFixed(1)}%</span>;
    }},
    { title: 'Progress %', render: (p) => (
      <div className="flex items-center gap-2">
        <div className="w-20 h-1.5 rounded-full bg-gray-200">
          <div className="h-full rounded-full bg-indigo-500" style={{ width: `${getPnlProgress(p)}%` }}></div>
        </div>
        {isPnlMetricMissing(p, 'revenue') && getPnlProgress(p) === 0
          ? <span className="text-xs text-amber-700">Missing input</span>
          : <span className="text-xs text-gray-500">{getPnlProgress(p).toFixed(0)}%</span>}
      </div>
    )},
  ];

  const paymentCols: DataTableColumn[] = [
    { title: 'Name', render: (p) => <span className="text-sm font-medium">{(p as unknown as Payment).paymentName || '-'}</span> },
    { title: 'Type', render: (p) => <span className="text-xs">{(p as unknown as Payment).paymentType || '-'}</span> },
    { title: 'Status', render: (p) => {
      const row = p as unknown as Payment;
      const paid = row.paymentStatus?.toLowerCase().includes('paid');
      return <span className={`px-1.5 py-0.5 rounded text-xs ${paid ? 'text-green-700 bg-green-50' : 'text-orange-700 bg-orange-50'}`}>{row.paymentStatus}</span>;
    }},
    { title: 'MD', render: (p) => <span className="font-mono text-sm">{fmtMd((p as unknown as Payment).salesMd)}</span> },
    { title: 'Date', render: (p) => <span className="text-xs text-gray-400">{formatDate((p as unknown as Payment).invoiceDate)}</span> },
  ];

  const budgetCols: DataTableColumn[] = [
    { title: 'Status', render: (b) => {
      const row = b as unknown as Budget;
      return <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${row.status === 'Approved' ? 'text-green-700 bg-green-50' : 'text-orange-700 bg-orange-50'}`}>{row.status}</span>;
    }},
    { title: 'Alloc MD', render: (b) => {
      const row = b as unknown as Budget;
      const n = Number(row.allocMd);
      if (!Number.isFinite(n)) return <MissingBadge />;
      return <span className="font-mono font-bold text-indigo-700">{fmtMd(row.allocMd)}</span>;
    }},
    { title: 'Requested By', render: (b) => <span className="text-sm">{(b as unknown as Budget).requestBy?.fullName || '-'}</span> },
    { title: 'Date', render: (b) => {
      const row = b as unknown as Budget;
      if (!row.requestDate) return <MissingBadge />;
      return <span className="text-xs text-gray-400">{formatDate(row.requestDate)}</span>;
    }},
  ];

  const contractCols: DataTableColumn[] = [
    { title: 'Contract ID', render: (c) => <span className="font-mono text-xs text-gray-700">{(c as unknown as Contract).id || '-'}</span> },
    { title: 'Client', render: (c) => {
      const row = c as unknown as Contract;
      return <span className="text-sm">{row.client?.name || project.client?.name || '-'}</span>;
    }},
    { title: 'Sales MD', render: (c) => <span className="font-mono font-semibold text-green-700">{fmtMd((c as unknown as Contract).salesMd)}</span> },
  ];

  const actionCols: DataTableColumn[] = [
    { title: 'Priority', render: (a) => {
      const row = a as unknown as Action;
      return <span className={`px-2 py-0.5 rounded text-xs font-bold ${row.priority === 'High' ? 'text-red-700 bg-red-50' : row.priority === 'Medium' ? 'text-orange-700 bg-orange-50' : 'text-gray-600 bg-gray-100'}`}>{row.priority}</span>;
    }},
    { title: 'Action', className: 'w-72', render: (a) => {
      const row = a as unknown as Action;
      return <span className="text-sm text-gray-700">{row.title || row.description || '-'}</span>;
    }},
    { title: 'PIC', render: (a) => <span className="text-sm">{(a as unknown as Action).pic?.fullName || '-'}</span> },
    { title: 'Status', render: (a) => <span className="px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-600">{(a as unknown as Action).status}</span> },
    { title: '', className: 'w-10 text-right', render: (a) => (
      <button onClick={() => { setSelectedAction(a as unknown as Action); setIsActionOpen(true); }} className="text-gray-400 hover:text-indigo-600">
        <EditPencil />
      </button>
    )},
  ];

  const reportCols: DataTableColumn[] = [
    { title: 'Week', render: (r) => <span className="font-mono font-bold text-indigo-700">{(r as unknown as WeeklyReport).weekReport}</span> },
    { title: 'PnL', render: (r) => <span className={`inline-block w-3 h-3 rounded-full ${ragDotClass((r as unknown as WeeklyReport).pnlStatus)}`}></span> },
    { title: 'RAID', render: (r) => <span className={`inline-block w-3 h-3 rounded-full ${ragDotClass((r as unknown as WeeklyReport).raidStatus)}`}></span> },
    { title: 'Alloc', render: (r) => {
      const status = getWeeklyStatus(r as unknown as WeeklyReport);
      return <span className={`inline-block w-3 h-3 rounded-full ${ragDotClass(status)}`}></span>;
    }},
    { title: 'Milestone', render: (r) => <span className={`inline-block w-3 h-3 rounded-full ${ragDotClass((r as unknown as WeeklyReport).milestoneStatus)}`}></span> },
    { title: 'Remarks', className: 'max-w-xs truncate', render: (r) => <span className="text-xs text-gray-500">{(r as unknown as WeeklyReport).remarks || '-'}</span> },
  ];

  return (
    <div className="space-y-5">
      <div>
        <button onClick={() => navigate('/projects')} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-3 transition-colors">
          <ArrowLeft size={16} /> Back to Projects
        </button>
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold text-gray-900 truncate">{project.name}</h1>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusCls}`}>{project.status}</span>
              {can('projects', 'write') && (
                <Button variant="secondary" onClick={() => setIsProjectEditOpen(true)}>Edit</Button>
              )}
            </div>
            <div className="flex items-center gap-4 text-sm text-gray-500">
              <span className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">{project.id}</span>
              {project.client && <span>Client: <span className="font-medium text-gray-700">{project.client.name}</span></span>}
              {project.type && <span>{project.type}</span>}
              {project.startDate && <span>{formatDate(project.startDate)} → {formatDate(project.endDate)}</span>}
            </div>
            <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
              {project.pm && <span>PM: <span className="font-medium text-gray-700">{project.pm.fullName}</span></span>}
              {project.am && <span>AM: <span className="font-medium text-gray-700">{project.am.fullName}</span></span>}
              {project.dm && <span>DM: <span className="font-medium text-gray-700">{project.dm.fullName}</span></span>}
              {project.squad && <span>Squad: <span className="font-medium text-gray-700">{project.squad.name}</span></span>}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <StatCard label="Alloc MD" value={fmtMd(project.allocMd)} />
        <StatCard label="Sale MD" value={fmtMd(project.saleMd)} color="green" />
        <StatCard label="Total Cost" value={fmtMd(project.totalCostMd)} color="orange" />
        <StatCard label="Expense MD" value={fmtMd(project.expenseMd)} color="red" />
        <StatCard label="Open RAID" value={openRaid.length} color={openRaid.length > 0 ? 'red' : 'indigo'} />
        <StatCard label="Pending Actions" value={pendingActions} color={pendingActions > 0 ? 'orange' : 'indigo'} />
      </div>

      <div className="border-b border-gray-200">
        <nav className="flex gap-1">
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}>
              {tab.icon}{tab.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {latestPnl && (
            <div className="frappe-card p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">Latest PnL — Week {latestPnl.weekReport}</h3>
              <div className="grid grid-cols-3 gap-3">
                {([['Revenue MD', getPnlMetric(latestPnl, 'revenue'), 'green'], ['Cost MD', getPnlMetric(latestPnl, 'cost'), 'orange'], ['Profit MD', getPnlMetric(latestPnl, 'profit'), (getPnlMetric(latestPnl, 'profit') as number) > 0 ? 'green' : 'red']] as [string, number | null, string][]).map(([l, v, c]) => (
                  <div key={l}>
                    <p className="text-xs text-gray-400">{l}</p>
                    <p className={`font-bold ${c === 'green' ? 'text-green-700' : c === 'red' ? 'text-red-600' : 'text-orange-600'}`}>{fmtMd(v)}</p>
                  </div>
                ))}
              </div>
              {latestPnl?.pnlDataQuality?.hasMissingFormulaData && (
                <p className="mt-3 text-xs text-amber-700">Some formula-driven PnL fields are missing source input.</p>
              )}
            </div>
          )}
          {latestReport && (
            <div className="frappe-card p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">Latest Weekly Report — Week {latestReport.weekReport}</h3>
              <div className="grid grid-cols-4 gap-2">
                {([['PnL', latestReport.pnlStatus], ['RAID', latestReport.raidStatus], ['Alloc', getWeeklyStatus(latestReport)], ['Milestone', latestReport.milestoneStatus]] as [string, string | null | undefined][]).map(([l, v]) => (
                  <div key={l} className="text-center">
                    <p className="text-xs text-gray-400 mb-1">{l}</p>
                    <span className={`inline-block w-3 h-3 rounded-full ${ragDotClass(v)}`}></span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {descriptionText && (
            <div className="frappe-card p-4 col-span-2">
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Description</h3>
              <p className="text-sm text-gray-600 whitespace-pre-line">{descriptionText}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'allocations' && (
        <div className="frappe-card overflow-hidden">
          <DataTable columns={allocCols} data={(project.allocations || []) as never[]} />
        </div>
      )}

      {activeTab === 'milestones' && (
        <div className="frappe-card overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="font-semibold text-sm text-gray-700">Project Milestones</div>
            {can('milestones', 'write') && <Button onClick={() => { setSelectedMilestone({ projectId: project.id }); setIsMilestoneOpen(true); }}>Add Milestone</Button>}
          </div>
          <DataTable columns={milestoneCols} data={(project.milestones || []) as never[]} />
        </div>
      )}

      {activeTab === 'raid' && (
        <div className="frappe-card overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="font-semibold text-sm text-gray-700">RAID Log</div>
            {can('raid', 'write') && <Button onClick={() => { setSelectedRaid({ projectId: project.id }); setIsRaidOpen(true); }}>Add RAID</Button>}
          </div>
          <DataTable columns={raidCols} data={(project.raidItems || []) as never[]} />
        </div>
      )}

      {activeTab === 'pnl' && (
        <div className="frappe-card overflow-hidden">
          <DataTable columns={pnlCols} data={(project.pnlReports || []) as never[]} />
        </div>
      )}

      {activeTab === 'finance' && (
        <div className="space-y-5">
          <div className="frappe-card overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 font-semibold text-sm text-gray-700 flex items-center gap-2"><PiggyBank size={16} /> Budgets</div>
            <DataTable columns={budgetCols} data={(project.budgets || []) as never[]} />
          </div>
          <div className="frappe-card overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 font-semibold text-sm text-gray-700 flex items-center gap-2"><CreditCard size={16} /> Contracts</div>
            <DataTable columns={contractCols} data={(project.contracts || []) as never[]} />
          </div>
          <div className="frappe-card overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 font-semibold text-sm text-gray-700 flex items-center gap-2"><CreditCard size={16} /> Payments</div>
            <DataTable columns={paymentCols} data={(project.payments || []) as never[]} />
          </div>
        </div>
      )}

      {activeTab === 'actions' && (
        <div className="frappe-card overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="font-semibold text-sm text-gray-700">Action Items</div>
             {can('actions', 'write') && <Button className="px-2.5 py-1 text-xs" onClick={() => { setSelectedAction({ projectId: project.id }); setIsActionOpen(true); }}>Add Action</Button>}
          </div>
          <DataTable columns={actionCols} data={(project.actionItems || []) as never[]} />
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="frappe-card overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="font-semibold text-sm text-gray-700">Weekly Reports</div>
            {can('weekly-reports', 'write') && (
               <Button className="px-2.5 py-1 text-xs" onClick={() => setIsSendReportOpen(true)}>Send Weekly Report</Button>
            )}
          </div>
          <DataTable columns={reportCols} data={(project.weeklyReports || []) as never[]} />
        </div>
      )}

      <RaidFormDrawer isOpen={isRaidOpen} onClose={() => setIsRaidOpen(false)} initialData={selectedRaid} onSuccess={fetchProject} />
      <ActionFormDrawer isOpen={isActionOpen} onClose={() => setIsActionOpen(false)} initialData={selectedAction} onSuccess={fetchProject} />
      <MilestoneFormDrawer isOpen={isMilestoneOpen} onClose={() => setIsMilestoneOpen(false)} initialData={selectedMilestone} onSuccess={fetchProject} />
      <ProjectEditDrawer isOpen={isProjectEditOpen} onClose={() => setIsProjectEditOpen(false)} project={project} onSuccess={fetchProject} />

      <Modal
        isOpen={isSendReportOpen}
        onClose={() => !sendingReport && setIsSendReportOpen(false)}
        title="Send Weekly Report"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setIsSendReportOpen(false)} disabled={sendingReport}>Cancel</Button>
            <Button onClick={handleSendWeeklyReport} disabled={sendingReport}>{sendingReport ? 'Sending...' : 'Send Weekly Report'}</Button>
          </>
        )}
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Email will be sent to PMO inbox with CC to Project Manager, Delivery Manager, and Account Manager (if available).</p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Week Report</label>
            <input type="text" className="frappe-input w-full" placeholder="2026W21" value={weekReportInput} onChange={(e) => setWeekReportInput(e.target.value)} disabled={sendingReport} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
