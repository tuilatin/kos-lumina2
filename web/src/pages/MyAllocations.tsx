import { useState, useEffect, useMemo } from 'react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Briefcase, ClipboardCheck, Calendar, Clock, AlertCircle, CheckCircle, History, Info, TrendingUp, Percent, Hash, Timer, Zap } from 'lucide-react';
import { formatDate, formatWorkloadPercent, normalizeWorkloadPercent } from '../utils/allocationLogic';
import { formatClaimPercent } from '../utils/claimViewModel';
import { toast } from 'react-hot-toast';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import type { Allocation, AllocClaim } from '../types/api';

type UnifiedAllocation = Partial<Allocation> & {
  type: 'official' | 'new_request';
  hasClaim: boolean;
  claim?: AllocClaim;
  projectName?: string;
};

type MyAllocationsResponse = {
  activeAllocations: Allocation[];
  pastAllocations: Allocation[];
  claims: AllocClaim[];
};

const fmtMd = (v: string | number | null | undefined): string => {
  const n = parseFloat(String(v ?? ''));
  return isNaN(n) ? '—' : n.toFixed(1);
};

const fmtNormalizedWorkload = (v: string | number | null | undefined): string =>
  formatWorkloadPercent(v).replace('-', '—');

const normalizedWorkloadColor = (v: string | number | null | undefined): string => {
  const pct = normalizeWorkloadPercent(v);
  if (pct >= 100) return 'text-red-600';
  if (pct >= 70) return 'text-indigo-700';
  if (pct >= 50) return 'text-amber-600';
  return 'text-green-600';
};

const STATUS_BADGE: Record<string, string> = {
  'DELIVERING': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'IN PROGRESS': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'ACTIVE': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'PLANNING': 'bg-sky-50 text-sky-700 border-sky-200',
  'KICKOFF': 'bg-sky-50 text-sky-700 border-sky-200',
  'PENDING': 'bg-amber-50 text-amber-700 border-amber-200',
  'QUALIFY': 'bg-violet-50 text-violet-700 border-violet-200',
  'CLOSED': 'bg-gray-50 text-gray-400 border-gray-200',
  'CANCELLED': 'bg-red-50 text-red-500 border-red-200',
  'LIQUIDATION': 'bg-orange-50 text-orange-600 border-orange-200',
};

interface ClaimStatusConfig {
  bg: string;
  border: string;
  text: string;
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  dot: string;
}

const CLAIM_STATUS: Record<string, ClaimStatusConfig> = {
  'Pending':   { bg: 'bg-amber-50',   border: 'border-amber-200',   text: 'text-amber-800',   icon: Clock,         label: 'Pending Review',           dot: 'bg-amber-400' },
  'claimed':   { bg: 'bg-amber-50',   border: 'border-amber-200',   text: 'text-amber-800',   icon: History,       label: 'Change Request Pending',   dot: 'bg-amber-400' },
  'Approved':  { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-800', icon: CheckCircle,   label: 'Approved',                 dot: 'bg-emerald-400' },
  'confirmed': { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-800', icon: CheckCircle,   label: 'Confirmed',                dot: 'bg-emerald-400' },
  'Rejected':  { bg: 'bg-red-50',     border: 'border-red-200',     text: 'text-red-800',     icon: AlertCircle,   label: 'Rejected',                 dot: 'bg-red-400' },
  'rejected':  { bg: 'bg-red-50',     border: 'border-red-200',     text: 'text-red-800',     icon: AlertCircle,   label: 'Request Rejected',         dot: 'bg-red-400' },
};

interface MetricCellProps { icon: React.ReactNode; label: string; value: string; valueClass?: string; }
function MetricCell({ icon, label, value, valueClass = '' }: MetricCellProps) {
  return (
    <div className="bg-gray-50/80 rounded-lg p-2.5 text-center border border-gray-100/80 hover:bg-gray-50 transition-colors">
      <div className="flex items-center justify-center gap-1 text-gray-400 mb-1">{icon}<span className="text-[9px] uppercase tracking-wider font-semibold">{label}</span></div>
      <p className={valueClass}>{value}</p>
    </div>
  );
}

interface StatPillProps { label: string; value: string | number; accent?: boolean; warning?: boolean; danger?: boolean; highlight?: boolean; }
function StatPill({ label, value, accent, warning, danger, highlight }: StatPillProps) {
  let cls = 'bg-white/10 border-white/15';
  if (accent) cls = 'bg-white/20 border-white/30';
  if (warning) cls = 'bg-amber-400/20 border-amber-300/30';
  if (danger) cls = 'bg-red-400/20 border-red-300/30';
  return (
    <div className={`rounded-xl border backdrop-blur-sm px-3 py-2 text-center ${cls}`}>
      <p className={`text-lg font-bold ${highlight ? 'text-red-200' : ''}`}>{value}</p>
      <p className="text-[10px] text-indigo-100 font-medium uppercase tracking-wider">{label}</p>
    </div>
  );
}

export default function MyAllocations() {
  const { user } = useAuth();
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [claims, setClaims] = useState<AllocClaim[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchData = async (): Promise<void> => {
      try {
        const res = await api.get<MyAllocationsResponse>('/api/my-allocations');
        setAllocations([...(res.data.activeAllocations || []), ...(res.data.pastAllocations || [])]);
        setClaims(res.data.claims || []);
      } catch (err: unknown) {
        const e = err as { response?: { data?: { error?: { message?: string } } } };
        toast.error(e?.response?.data?.error?.message || 'Failed to load your allocations');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [user]);

  const unifiedAllocations = useMemo((): UnifiedAllocation[] => {
    const merged: UnifiedAllocation[] = [];
    const claimedProjectIds = new Set<string | null | undefined>();
    const sortedClaims = [...claims].sort((a, b) =>
      new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
    );

    allocations.forEach(alloc => {
      const matchingClaim = sortedClaims.find(c => c.projectId === alloc.projectId && c.status !== 'Approved' && c.status !== 'confirmed');
      if (matchingClaim) {
        claimedProjectIds.add(alloc.projectId);
        merged.push({ type: 'official', hasClaim: true, claim: matchingClaim, ...alloc });
      } else {
        merged.push({ type: 'official', hasClaim: false, ...alloc });
      }
    });

    sortedClaims.forEach(claim => {
      if (!claimedProjectIds.has(claim.projectId) && claim.status !== 'Approved' && claim.status !== 'confirmed') {
        merged.push({ type: 'new_request', hasClaim: true, claim, projectId: claim.projectId ?? undefined, projectName: (claim.projectName || claim.projectId) ?? undefined });
      }
    });
    return merged;
  }, [allocations, claims]);

  const active = useMemo(() => { const now = new Date(); return unifiedAllocations.filter(a => a.type === 'official' && a.endDate && new Date(a.endDate) >= now); }, [unifiedAllocations]);
  const past = useMemo(() => { const now = new Date(); return unifiedAllocations.filter(a => a.type === 'official' && a.endDate && new Date(a.endDate) < now); }, [unifiedAllocations]);
  const newRequests = useMemo(() => unifiedAllocations.filter(a => a.type === 'new_request'), [unifiedAllocations]);
  const pendingCount = useMemo(() => unifiedAllocations.filter(a => a.hasClaim && a.claim?.status && ['Pending', 'claimed'].includes(a.claim.status)).length, [unifiedAllocations]);
  const rejectedCount = useMemo(() => unifiedAllocations.filter(a => a.hasClaim && a.claim?.status && ['Rejected', 'rejected'].includes(a.claim.status)).length, [unifiedAllocations]);

  const totalPlanMd = useMemo(() => active.reduce((s, a) => s + (parseFloat(String(a.planMd ?? '')) || 0), 0), [active]);
  const totalRemainMd = useMemo(() => active.reduce((s, a) => s + (parseFloat(String(a.remainMd ?? '')) || 0), 0), [active]);

  const pastColumns: DataTableColumn[] = [
    { title: 'Project', key: 'project.name', sortKey: 'project.name', render: r => {
      const a = r as unknown as UnifiedAllocation;
      return (
        <div>
          <p className="font-medium text-gray-900 text-sm">{a.project?.name || a.projectId}</p>
          <p className="text-[10px] font-mono text-gray-400">{a.projectId}</p>
        </div>
      );
    }},
    { title: 'Role', key: 'role', sortKey: 'role', render: r => <span className="text-xs bg-gray-50 text-gray-600 px-2 py-0.5 rounded border border-gray-100">{(r as unknown as UnifiedAllocation).role || '-'}</span> },
    { title: 'Workload', key: 'workload', sortKey: 'workload', render: r => { const a = r as unknown as UnifiedAllocation; return <span className={`font-mono text-sm font-bold ${normalizedWorkloadColor(a.workload)}`}>{fmtNormalizedWorkload(a.workload)}</span>; } },
    { title: 'Plan MD', key: 'planMd', sortKey: 'planMd', render: r => <span className="font-mono text-sm text-gray-700">{fmtMd((r as unknown as UnifiedAllocation).planMd)}</span> },
    { title: 'Spent MD', key: 'spentMd', sortKey: 'spentMd', render: r => <span className="font-mono text-sm text-gray-700">{fmtMd((r as unknown as UnifiedAllocation).spentMd)}</span> },
    { title: 'Period', key: 'startDate', sortKey: 'startDate', render: r => { const a = r as unknown as UnifiedAllocation; return <span className="text-xs text-gray-400 whitespace-nowrap">{formatDate(a.startDate)} — {formatDate(a.endDate)}</span>; } },
  ];

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        <p className="text-sm text-gray-400">Loading your allocations…</p>
      </div>
    </div>
  );
  if (!user) return <div className="flex items-center justify-center h-64 text-gray-500 text-sm">Could not identify your account.</div>;

  const renderAllocationCard = (item: UnifiedAllocation, idx: string): React.ReactNode => {
    const isOfficial = item.type === 'official';
    const claim = item.claim;
    const projName = item.project?.name || item.projectName || item.projectId;
    const projStatus = item.project?.status || '';
    const claimInfo = claim?.status ? (CLAIM_STATUS[claim.status] || CLAIM_STATUS['Pending']) : null;
    const remainVal = parseFloat(String(item.remainMd ?? ''));

    return (
      <div key={idx} className={`group rounded-xl border bg-white shadow-sm hover:shadow-lg transition-all duration-300 overflow-hidden ${claim ? 'border-amber-200/80' : 'border-gray-100 hover:border-indigo-100'}`}>
        <div className="p-5">
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1 min-w-0 pr-3">
              <h3 className="font-semibold text-gray-900 text-[15px] leading-snug truncate group-hover:text-indigo-700 transition-colors">{projName}</h3>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[11px] font-mono text-gray-400 bg-gray-50 px-1.5 py-0.5 rounded">{item.projectId}</span>
                {item.role && <span className="text-[11px] text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-medium">{item.role}</span>}
              </div>
            </div>
            {projStatus && (
              <span className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wide border ${STATUS_BADGE[projStatus.toUpperCase()] || 'bg-gray-50 text-gray-400 border-gray-200'}`}>
                {projStatus}
              </span>
            )}
          </div>

          {isOfficial && (
            <>
              <div className="grid grid-cols-4 gap-2 mb-4">
                <MetricCell icon={<Percent size={12} />} label="Workload" value={fmtNormalizedWorkload(item.workload)} valueClass={`text-sm font-bold ${normalizedWorkloadColor(item.workload)}`} />
                <MetricCell icon={<Timer size={12} />} label="Plan MD" value={fmtMd(item.planMd)} valueClass="text-sm font-bold text-gray-800" />
                <MetricCell icon={<Zap size={12} />} label="Spent" value={fmtMd(item.spentMd)} valueClass="text-sm font-bold text-gray-700" />
                <MetricCell icon={<Hash size={12} />} label="Remain" value={fmtMd(item.remainMd)} valueClass={`text-sm font-bold ${remainVal > 0 ? 'text-emerald-600' : remainVal < 0 ? 'text-red-600' : 'text-gray-400'}`} />
              </div>

              <div className="mb-3">
                <div className="flex justify-between items-center text-[10px] text-gray-400 mb-1">
                  <span>{formatDate(item.startDate)}</span>
                  <span className="font-medium text-gray-500">{fmtMd(item.spentMd)} / {fmtMd(item.planMd)} MD</span>
                  <span>{formatDate(item.endDate)}</span>
                </div>
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      (parseFloat(String(item.spentMd ?? '')) / parseFloat(String(item.planMd ?? ''))) > 0.9 ? 'bg-red-400' :
                      (parseFloat(String(item.spentMd ?? '')) / parseFloat(String(item.planMd ?? ''))) > 0.7 ? 'bg-amber-400' : 'bg-indigo-400'
                    }`}
                    style={{ width: `${Math.min(100, ((parseFloat(String(item.spentMd ?? '')) || 0) / (parseFloat(String(item.planMd ?? '')) || 1)) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                <span>Seniority: <strong className="text-indigo-600 font-semibold">{item.seniority || '—'}</strong></span>
                <span className="text-gray-200">·</span>
                <span>Plan Sr MD: <strong className="text-indigo-600 font-semibold">{fmtMd(item.planSrMd)}</strong></span>
              </div>
            </>
          )}

          {!isOfficial && (
            <div className="flex items-center gap-3 p-3 bg-amber-50/50 rounded-lg border border-amber-100">
              <TrendingUp size={18} className="text-amber-500 shrink-0" />
              <span className="text-xs text-amber-700">New allocation request — not yet officially booked</span>
            </div>
          )}
        </div>

        {claim && claimInfo && (
          <div className={`${claimInfo.bg} border-t ${claimInfo.border} px-5 py-3.5`}>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${claimInfo.dot} animate-pulse`} />
                <span className={`text-xs font-bold uppercase tracking-wide ${claimInfo.text}`}>{claimInfo.label}</span>
              </div>
              <span className="text-[10px] font-mono text-gray-400 bg-white/60 px-2 py-0.5 rounded">#{claim.id?.slice(0, 8)}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-gray-500 mb-0.5">Proposed Period</p>
                <p className="font-semibold text-gray-800">{formatDate(claim.claimStart)} — {formatDate(claim.claimEnd)}</p>
              </div>
              <div>
                <p className="text-gray-500 mb-0.5">Proposed Workload</p>
                <p className="font-bold text-gray-800 text-sm">{formatClaimPercent(claim.claimWorkload, claim.source)}</p>
              </div>
              {claim.role && (
                <div>
                  <p className="text-gray-500 mb-0.5">Proposed Role</p>
                  <p className="font-semibold text-gray-800">{claim.role}</p>
                </div>
              )}
            </div>
            {claim.note && (
              <div className="mt-2.5 flex items-start gap-2 text-xs bg-white/40 rounded-lg p-2.5 border border-white/60">
                <Info size={12} className="shrink-0 mt-0.5 text-gray-400" />
                <span className="text-gray-700"><strong>Note:</strong> {claim.note}</span>
              </div>
            )}
            {claim.approvalNote && (
              <div className={`mt-2 flex items-start gap-2 text-xs rounded-lg p-2.5 ${claim.status === 'rejected' || claim.status === 'Rejected' ? 'bg-red-100/60 border border-red-200/60' : 'bg-emerald-100/60 border border-emerald-200/60'}`}>
                <Info size={12} className="shrink-0 mt-0.5 text-gray-400" />
                <span className="text-gray-700"><strong>Feedback:</strong> {claim.approvalNote}</span>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-500 p-6 text-white shadow-lg shadow-indigo-200/50">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-2xl font-bold text-white border border-white/30 shadow-inner">
            {user.fullName?.charAt(0) || '?'}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold truncate">{user.fullName}</h1>
            <p className="text-indigo-100 text-sm mt-0.5">{user.jobTitle || '—'} · {user.email}</p>
            <div className="flex gap-3 mt-1.5">
              <span className="text-[10px] bg-white/15 px-2 py-0.5 rounded-md font-medium">ID: {user.id}</span>
              <span className="text-[10px] bg-white/15 px-2 py-0.5 rounded-md font-medium">Level: {user.level || '—'}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mt-6">
          <StatPill label="Active" value={active.length} accent />
          {pendingCount > 0 && <StatPill label="Pending" value={pendingCount} warning />}
          {rejectedCount > 0 && <StatPill label="Action Req." value={rejectedCount} danger />}
          <StatPill label="Past" value={past.length} />
          <StatPill label="Total Plan" value={`${totalPlanMd.toFixed(0)} MD`} />
          <StatPill label="Remaining" value={`${totalRemainMd.toFixed(0)} MD`} highlight={totalRemainMd < 0} />
        </div>
      </div>

      <section>
        <div className="flex items-center gap-2 mb-4">
          <div className="p-1.5 rounded-lg bg-indigo-50"><Briefcase size={16} className="text-indigo-500" /></div>
          <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wide">Active Allocations</h2>
          <span className="ml-auto text-xs bg-indigo-50 text-indigo-600 font-bold px-2.5 py-0.5 rounded-full">{active.length}</span>
        </div>
        {active.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-gray-200 p-10 text-center">
            <ClipboardCheck size={40} className="mx-auto mb-3 text-gray-200" />
            <p className="text-sm text-gray-400">No active allocations at the moment.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {active.map((a, i) => renderAllocationCard(a, `active-${i}`))}
          </div>
        )}
      </section>

      {newRequests.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 rounded-lg bg-amber-50"><TrendingUp size={16} className="text-amber-500" /></div>
            <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wide">New Allocation Requests</h2>
            <span className="ml-auto text-xs bg-amber-50 text-amber-600 font-bold px-2.5 py-0.5 rounded-full">{newRequests.length}</span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {newRequests.map((a, i) => renderAllocationCard(a, `new-${i}`))}
          </div>
        </section>
      )}

      {past.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 rounded-lg bg-gray-100"><Calendar size={16} className="text-gray-400" /></div>
            <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wide">Past Allocations</h2>
            <span className="ml-auto text-xs bg-gray-100 text-gray-500 font-bold px-2.5 py-0.5 rounded-full">{past.length}</span>
          </div>
          <div className="rounded-xl border border-gray-100 overflow-hidden shadow-sm">
            <DataTable columns={pastColumns} data={past as never[]} />
          </div>
        </section>
      )}
    </div>
  );
}
