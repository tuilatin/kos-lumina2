import { useEffect, useState } from 'react';
import { AlertTriangle, Lock, Unlock } from 'lucide-react';
import api from '../../lib/api';
import type { PeriodLock, SkillQuarter } from '../../types/skillDashboard';

interface PeriodLockBannerProps {
  year: number;
  quarter: SkillQuarter;
  isLocked: boolean;
  lockedBy?: string | null;
  lockedAt?: string | null;
  canLock: boolean;
  canUnlock: boolean;
  onLockChange?: (periodLock: PeriodLock) => void;
  onNewAssessment?: () => void;
  onEditAssessment?: () => void;
}

type LockAction = 'lock' | 'unlock';

export default function PeriodLockBanner({
  year,
  quarter,
  isLocked,
  lockedBy = null,
  lockedAt = null,
  canLock,
  canUnlock,
  onLockChange,
  onNewAssessment,
  onEditAssessment,
}: PeriodLockBannerProps) {
  const [locked, setLocked] = useState(isLocked);
  const [lockDetails, setLockDetails] = useState({ lockedBy, lockedAt });
  const [pendingAction, setPendingAction] = useState<LockAction | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocked(isLocked);
    setLockDetails({ lockedBy, lockedAt });
  }, [isLocked, lockedBy, lockedAt, year, quarter]);

  const confirmAction = async () => {
    if (!pendingAction || saving) return;
    setSaving(true);
    setError(null);
    try {
      const path = `/api/skill-dashboard/periods/${year}/${quarter}/${pendingAction}`;
      const response = await api.post<PeriodLock>(path, {}, { skipErrorToast: true });
      setLocked(response.data.isLocked);
      setLockDetails({
        lockedBy: response.data.lockedBy,
        lockedAt: response.data.lockedAt,
      });
      onLockChange?.(response.data);
      setPendingAction(null);
    } catch (requestError: unknown) {
      const apiError = requestError as {
        response?: { data?: { error?: { message?: string } } };
        message?: string;
      };
      setError(apiError.response?.data?.error?.message || apiError.message || 'Unable to update the assessment period.');
    } finally {
      setSaving(false);
    }
  };

  const formattedLockedAt = lockDetails.lockedAt
    ? new Date(lockDetails.lockedAt).toLocaleString('en-US')
    : null;

  return (
    <section className="space-y-3" aria-label="Assessment period status">
      <div
        data-testid="period-lock-status"
        className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 ${
          locked
            ? 'border-amber-300 bg-amber-50 text-amber-900'
            : 'border-emerald-200 bg-emerald-50 text-emerald-800'
        }`}
      >
        <div className="space-y-1">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
              locked
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {locked ? <Lock size={13} aria-hidden="true" /> : <Unlock size={13} aria-hidden="true" />}
            {locked ? 'Period Locked' : 'Period Open'}
          </span>
          {locked && (
            <>
              <p className="text-sm">
                Locked by {lockDetails.lockedBy || 'Unknown'}
                {formattedLockedAt ? ` on ${formattedLockedAt}` : ''}
              </p>
              <p className="text-sm font-medium">
                This assessment period ({quarter} {year}) is locked. Creating or editing assessments is disabled.
              </p>
            </>
          )}
        </div>
        {locked ? (
          canUnlock && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setPendingAction('unlock');
              }}
              className="rounded-md border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
            >
              Unlock Period
            </button>
          )
        ) : (
          canLock && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setPendingAction('lock');
              }}
              className="rounded-md border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              Lock Period
            </button>
          )
        )}
      </div>

      {(onNewAssessment || onEditAssessment) && (
        <div className="flex flex-wrap gap-2">
          {onNewAssessment && (
            <button
              type="button"
              onClick={onNewAssessment}
              disabled={locked}
              title={locked ? `This assessment period (${quarter} ${year}) is locked.` : undefined}
              aria-label={locked ? `New Assessment unavailable: ${quarter} ${year} is locked` : 'New Assessment'}
              className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              New Assessment
            </button>
          )}
          {onEditAssessment && (
            <button
              type="button"
              onClick={onEditAssessment}
              disabled={locked}
              title={locked ? `This assessment period (${quarter} ${year}) is locked.` : undefined}
              aria-label={locked ? `Edit Assessment unavailable: ${quarter} ${year} is locked` : 'Edit Assessment'}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Edit Assessment
            </button>
          )}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      {pendingAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="period-lock-confirm-title"
            data-testid="period-lock-confirm-modal"
            className="w-full max-w-xl rounded-lg border border-amber-200 bg-white shadow-xl"
          >
            <div className="border-b border-amber-100 bg-amber-50 px-5 py-4">
              <h2 id="period-lock-confirm-title" className="flex items-center gap-2 font-semibold text-amber-950">
                <AlertTriangle size={18} aria-hidden="true" />
                {pendingAction === 'lock' ? 'Confirm Lock Period' : 'Confirm Unlock Period'}
              </h2>
            </div>
            <div className="space-y-4 p-5 text-sm text-gray-700">
              <p>
                {pendingAction === 'lock'
                  ? `Are you sure you want to lock ${quarter} ${year}? New assessments and edits will be blocked until unlocked.`
                  : `Are you sure you want to unlock ${quarter} ${year}? Assessments in this period will become editable again.`}
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPendingAction(null)}
                  className="rounded-md border border-gray-300 px-3 py-2 font-medium text-gray-700 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void confirmAction()}
                  className="rounded-md bg-amber-700 px-3 py-2 font-semibold text-white disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : pendingAction === 'lock'
                      ? 'Confirm Lock'
                      : 'Confirm Unlock'}
                </button>
              </div>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
