import { useState, useEffect, useMemo, useRef, useCallback, Dispatch, SetStateAction } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import DataTable from '../components/common/DataTable';
import type { DataTableColumn } from '../components/common/DataTable';
import FilterDropdown from '../components/common/FilterDropdown';
import { formatDate } from '../utils/allocationLogic';
import { claimPercent, formatClaimPercent, normalizeClaimStatus, canCreateClaim, canReviewClaim } from '../utils/claimViewModel';
import { CheckCircle, XCircle, Clock, AlertTriangle, MessageSquare, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/common/Modal';
import { toast } from 'react-hot-toast';
import Button from '../components/common/Button';
import ClaimFormDrawer from '../components/forms/ClaimFormDrawer';
import type { AllocClaim } from '../types/api';

type ClaimRow = AllocClaim & { squadName: string };

const toggleFilter =
  (setter: Dispatch<SetStateAction<string[]>>) =>
  (value: string): void => {
    if (value === '__CLEAR__') { setter([]); return; }
    setter(prev => prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]);
  };

const getStatusBadge = (status: string | null | undefined): React.ReactNode => {
  const s = normalizeClaimStatus(status).toUpperCase();
  if (s === 'PENDING') return <span className="flex items-center gap-1 text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded text-xs w-max"><Clock size={12}/> Pending</span>;
  if (s === 'APPROVED' || s === 'APPROVE') return <span className="flex items-center gap-1 text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded text-xs w-max"><CheckCircle size={12}/> Approved</span>;
  if (s === 'REJECTED' || s === 'REJECT') return <span className="flex items-center gap-1 text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded text-xs w-max"><XCircle size={12}/> Rejected</span>;
  return <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-xs w-max">{status}</span>;
};

export default function AllocationClaims() {
  const [rawData, setRawData] = useState<AllocClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const { can, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { key: navigationKey } = useLocation();
  const focusId = searchParams.get('claimId');
  const [loadError, setLoadError] = useState(false);
  const actionInFlight = useRef(false);
  const fetchVersion = useRef(0);

  const [selectedClaim, setSelectedClaim] = useState<ClaimRow | null>(null);
  const [claimAction, setClaimAction] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [approvalNote, setApprovalNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isClaimDrawerOpen, setIsClaimDrawerOpen] = useState(false);

  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedSquads, setSelectedSquads] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const fetchClaims = useCallback(async (): Promise<void> => {
    const version = ++fetchVersion.current;
    try {
      setLoading(true);
      setLoadError(false);
      const res = await api.get('/api/allocations/claims');
      if (version === fetchVersion.current) setRawData(res.data);
    } catch (err: unknown) {
      if (version !== fetchVersion.current) return;
      setLoadError(true);
      setRawData([]);
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to load allocation claims');
    } finally {
      if (version === fetchVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Router keys also change when a notification revisits the same claim URL.
    void fetchClaims();
    return () => { fetchVersion.current += 1; };
  }, [fetchClaims, navigationKey]);

  const filterOptions = useMemo(() => ({
    statuses: [...new Set(rawData.map(item => String(item.status || '').trim()).filter(Boolean))].sort(),
    squads: [...new Set(rawData.map(r => r.employee?.squad?.name).filter((v): v is string => Boolean(v)))].sort(),
  }), [rawData]);

  const filteredData = useMemo((): ClaimRow[] =>
    rawData.map(row => ({
      ...row,
      squadName: row.employee?.squad?.name || '-',
    })).filter(row => {
      if (focusId) return row.id === focusId;
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(row.status)) return false;
      if (selectedSquads.length > 0 && !selectedSquads.includes(row.squadName)) return false;
      if (dateFrom && row.createdAt && new Date(row.createdAt) < new Date(dateFrom)) return false;
      if (dateTo && row.createdAt && new Date(row.createdAt) > new Date(dateTo)) return false;
      return true;
    }),
  [rawData, selectedStatuses, selectedSquads, dateFrom, dateTo, focusId]);

  const clearFocus = () => {
    const next = new URLSearchParams(searchParams); next.delete('claimId'); setSearchParams(next);
    setSelectedStatuses([]); setSelectedSquads([]); setDateFrom(''); setDateTo('');
  };

  const openActionModal = (claim: ClaimRow, action: 'APPROVED' | 'REJECTED'): void => {
    setSelectedClaim(claim);
    setClaimAction(action);
    setApprovalNote('');
  };

  const submitAction = async (): Promise<void> => {
    if (!selectedClaim || !claimAction || actionInFlight.current) return;
    try {
      actionInFlight.current = true;
      setIsSubmitting(true);
      await api.patch(`/api/allocations/claims/${selectedClaim.id}`, { status: claimAction, approvalNote });
      toast.success(`Claim ${claimAction.toLowerCase()} successfully`);
      setSelectedClaim(null);
      fetchClaims();
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { error?: { message?: string } } } };
      toast.error(e?.response?.data?.error?.message || 'Failed to update claim');
      if (e?.response?.status === 409) { setSelectedClaim(null); await fetchClaims(); }
    } finally {
      actionInFlight.current = false;
      setIsSubmitting(false);
    }
  };

  const columns: DataTableColumn[] = [
    { title: 'Date', key: 'createdAt', sortKey: 'createdAt', render: r => (
      <span className="text-gray-500 text-sm whitespace-nowrap">{formatDate((r as unknown as ClaimRow).createdAt)}</span>
    )},
    { title: 'Employee', key: 'employee.fullName', sortKey: 'employee.fullName', className: 'w-48 whitespace-nowrap', render: r => {
      const row = r as unknown as ClaimRow;
      return (
        <div className="flex flex-col w-48">
          <span className="font-medium text-gray-900 truncate" title={row.employee?.fullName}>{row.employee?.fullName || row.employeeId}</span>
          <span className="text-xs text-gray-500 truncate" title={row.squadName}>{row.squadName}</span>
        </div>
      );
    }},
    { title: 'Project', key: 'projectName', sortKey: 'projectName', className: 'w-48 whitespace-nowrap', render: r => {
      const row = r as unknown as ClaimRow;
      return (
        <div className="flex flex-col w-48">
          <span className="font-medium text-gray-800 truncate" title={row.projectName}>{row.projectName}</span>
          <span className="text-xs text-gray-400 font-mono truncate">{row.projectId}</span>
        </div>
      );
    }},
    { title: 'Time Range Change', key: 'dates', render: r => {
      const row = r as unknown as ClaimRow;
      return (
        <div className="flex gap-4 items-center text-sm whitespace-nowrap">
          <div className="flex flex-col text-gray-400">
            <span className="line-through">{formatDate(row.planStart)} - {formatDate(row.planEnd)}</span>
          </div>
          <span>→</span>
          <div className="flex flex-col text-gray-800 font-medium whitespace-nowrap">
            <span>{formatDate(row.claimStart)} - {formatDate(row.claimEnd)}</span>
          </div>
        </div>
      );
    }},
    { title: 'Workload Change', key: 'workload', render: r => {
      const row = r as unknown as ClaimRow;
      const p = claimPercent(row.planWorkload, row.source) ?? 0;
      const c = claimPercent(row.claimWorkload, row.source) ?? 0;
      const isIncrease = c > p;
      const isDecrease = c < p;
      return (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="text-gray-400 line-through w-12 text-right">{formatClaimPercent(row.planWorkload, row.source)}</span>
          <span>→</span>
          <span className={`font-bold w-12 text-left ${isIncrease ? 'text-orange-600' : isDecrease ? 'text-green-600' : 'text-gray-800'}`}>
            {formatClaimPercent(row.claimWorkload, row.source)}
          </span>
          {isIncrease && <AlertTriangle size={14} className="text-orange-500" />}
        </div>
      );
    }},
    { title: 'Status', key: 'status', sortKey: 'status', render: r => getStatusBadge((r as unknown as ClaimRow).status) },
    { title: 'Remarks', key: 'note', className: 'min-w-[12rem]', render: r => {
      const row = r as unknown as ClaimRow;
      return (
        <div className="flex flex-col gap-1 text-xs">
          {row.note && <span className="text-gray-600 flex items-start gap-1"><MessageSquare size={10} className="mt-0.5 shrink-0"/> <span className="line-clamp-2" title={row.note}>{row.note}</span></span>}
          {row.approvalNote && <span className="text-indigo-600 flex items-start gap-1 border-t border-indigo-100 pt-1" title={row.approvalNote}><span className="shrink-0">&rarr;</span> <span className="line-clamp-2">{row.approvalNote}</span></span>}
        </div>
      );
    }},
  ];

  if (canReviewClaim(user?.role, can('claims', 'write'))) {
    columns.push({
      title: 'Actions', key: 'actions', className: 'w-24 text-right', render: r => {
        const row = r as unknown as ClaimRow;
        if (normalizeClaimStatus(row.status) !== 'pending') return null;
        return (
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => openActionModal(row, 'APPROVED')}
              className="p-1.5 text-green-600 hover:bg-green-50 rounded transition-colors"
              title="Approve"
            >
              <CheckCircle size={18} />
            </button>
            <button
              onClick={() => openActionModal(row, 'REJECTED')}
              className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
              title="Reject"
            >
              <XCircle size={18} />
            </button>
          </div>
        );
      },
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Allocation Claims</h1>
          <p className="text-sm text-gray-500 mt-1">Request workload changes and review pending allocation claims.</p>
        </div>
        {canCreateClaim(user?.role, can('claims', 'read')) && (
          <Button onClick={() => setIsClaimDrawerOpen(true)} icon={Plus} className="whitespace-nowrap">New Claim</Button>
        )}
      </div>

      <div className="frappe-card w-full p-4 bg-white flex flex-wrap gap-4 items-center justify-between shadow-sm">
        <div className="flex flex-wrap gap-2 items-center">
          <FilterDropdown label="Status" options={filterOptions.statuses} selectedValues={selectedStatuses} onToggle={toggleFilter(setSelectedStatuses)} />
          <FilterDropdown label="Squad" options={filterOptions.squads} selectedValues={selectedSquads} onToggle={toggleFilter(setSelectedSquads)} />
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            <span className="text-xs text-gray-500">Submitted:</span>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-36" title="From date" />
            <span className="text-xs text-gray-400">–</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="frappe-input h-8 py-0 px-2 text-xs w-36" title="To date" />
            {(dateFrom || dateTo) && (
              <button onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-xs text-gray-400 hover:text-red-500 px-1" title="Clear">✕</button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-600">Group By:</span>
          <select className="frappe-input h-8 py-0 px-2 text-sm bg-gray-50 w-40" value={groupBy || ''} onChange={e => setGroupBy(e.target.value || null)}>
            <option value="">None</option>
            <option value="status">Status</option>
            <option value="projectName">Project</option>
            <option value="employee.fullName">Employee</option>
          </select>
        </div>
      </div>

      {focusId && <div className="flex flex-wrap items-center gap-3 text-sm"><span>Showing claim {focusId}</span><Button variant="secondary" onClick={clearFocus}>Show all claims</Button></div>}
      {loadError ? <div role="alert" className="frappe-card p-4 text-red-700">Could not load claims. <Button variant="secondary" onClick={fetchClaims}>Retry</Button></div>
      : !loading && focusId && !filteredData.length ? <div className="frappe-card p-4">Claim is unavailable or no longer accessible.</div>
      : <DataTable
        key={navigationKey}
        columns={columns}
        data={filteredData as never[]}
        isLoading={loading}
        groupBy={groupBy}
      />}

      <ClaimFormDrawer
        isOpen={isClaimDrawerOpen}
        onClose={() => setIsClaimDrawerOpen(false)}
        onSuccess={fetchClaims}
      />

      <Modal
        isOpen={!!selectedClaim}
        onClose={() => setSelectedClaim(null)}
        title={`${claimAction === 'APPROVED' ? 'Approve' : 'Reject'} Claim`}
        footer={
          <>
            <Button onClick={() => setSelectedClaim(null)} variant="secondary" disabled={isSubmitting}>Cancel</Button>
            <Button
              onClick={submitAction}
              variant={claimAction === 'APPROVED' ? 'primary' : 'danger'}
              className={claimAction === 'APPROVED' ? '!bg-green-600 hover:!bg-green-700' : ''}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Saving...' : `Confirm ${claimAction}`}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            You are about to <strong>{claimAction?.toLowerCase()}</strong> the workload claim from <strong>{selectedClaim?.employee?.fullName}</strong> on <strong>{selectedClaim?.projectName}</strong>.
          </p>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Approval Note (Optional)</label>
            <textarea
              className="frappe-input w-full p-2 h-24"
              placeholder="e.g. Budget approved for extra workload"
              value={approvalNote}
              onChange={(e) => setApprovalNote(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
