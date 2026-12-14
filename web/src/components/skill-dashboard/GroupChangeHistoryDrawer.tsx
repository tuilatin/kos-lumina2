import { useEffect, useState, useCallback, useMemo } from 'react';
import { AlertCircle, History, RotateCcw } from 'lucide-react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import type { EmployeeRef, Skill, SkillAuditLogEntry } from '../../types/skillDashboard';

export interface GroupChangeHistoryDrawerProps {
  isOpen: boolean;
  groupId: string;
  groupName: string;
  skills?: Array<Pick<Skill, 'id' | 'name' | 'code'>>;
  employees?: EmployeeRef[];
  onClose: () => void;
}

function getActionBadgeClass(action: string): string {
  switch (action) {
    case 'CREATE':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'UPDATE':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200';
  }
}

function formatAuditTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function extractAssessmentSkillId(entry: SkillAuditLogEntry): string | null {
  const afterSkillId = entry.afterData?.skillId;
  if (typeof afterSkillId === 'string' && afterSkillId) return afterSkillId;
  const beforeSkillId = entry.beforeData?.skillId;
  if (typeof beforeSkillId === 'string' && beforeSkillId) return beforeSkillId;
  return null;
}

function summarizeAssessmentChanges(
  entry: SkillAuditLogEntry,
  skillNameById: Map<string, string>,
  employeeNameById: Map<string, string>,
): { headline: string; details: string[] } {
  const before = entry.beforeData;
  const after = entry.afterData;
  const skillId = extractAssessmentSkillId(entry);
  const skillLabel = (skillId && skillNameById.get(skillId)) || skillId || 'Skill';
  const rawEmployeeId =
    (typeof after?.employeeId === 'string' && after.employeeId) ||
    (typeof before?.employeeId === 'string' && before.employeeId) ||
    '';
  const employeeLabel = (rawEmployeeId && employeeNameById.get(rawEmployeeId)) || rawEmployeeId || 'Employee';
  const periodLabel = entry.year && entry.quarter ? `${entry.year} - ${entry.quarter}` : '';

  const headline = `${employeeLabel} · ${skillLabel}${periodLabel ? ` (${periodLabel})` : ''}`;
  const details: string[] = [];

  if (entry.action === 'CREATE' && after) {
    if (after.level !== undefined && after.level !== null) {
      details.push(`Initial Level: ${String(after.level)}`);
    }
    if (after.note) {
      details.push(`Note: ${String(after.note)}`);
    }
    return {
      headline,
      details: details.length > 0 ? details : ['Created skill assessment record.'],
    };
  }

  if (before && after) {
    if (before.level !== after.level) {
      details.push(`Level: ${String(before.level ?? '-')} → ${String(after.level ?? '-')}`);
    }
    if ((before.note ?? '') !== (after.note ?? '')) {
      const prevNote = before.note ? String(before.note) : 'No notes';
      const nextNote = after.note ? String(after.note) : 'No notes';
      details.push(`Note: "${prevNote}" → "${nextNote}"`);
    }
  }

  return {
    headline,
    details: details.length > 0 ? details : ['Updated skill assessment record.'],
  };
}

export default function GroupChangeHistoryDrawer({
  isOpen,
  groupId,
  groupName,
  skills = [],
  employees = [],
  onClose,
}: GroupChangeHistoryDrawerProps) {
  const [logs, setLogs] = useState<SkillAuditLogEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const skillIdSet = useMemo(() => new Set(skills.map((s) => s.id)), [skills]);
  const skillNameById = useMemo(
    () => new Map(skills.map((s) => [s.id, s.name])),
    [skills],
  );
  const employeeNameById = useMemo(
    () => new Map(employees.map((e) => [e.id, e.fullName])),
    [employees],
  );

  const fetchHistory = useCallback(async (isMounted?: () => boolean) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<SkillAuditLogEntry[]>('/api/skill-dashboard/audit-logs', {
        params: { entityType: 'ASSESSMENT', limit: 200 },
      });
      if (!isMounted || isMounted()) {
        const allAssessmentLogs = Array.isArray(res.data) ? res.data : [];
        const filtered = allAssessmentLogs.filter((entry) => {
          const skillId = extractAssessmentSkillId(entry);
          return skillId !== null && skillIdSet.has(skillId);
        });
        setLogs(filtered);
      }
    } catch (err: unknown) {
      if (!isMounted || isMounted()) {
        const apiError = err as {
          response?: { data?: { error?: { message?: string } } };
          message?: string;
        };
        setError(
          apiError?.response?.data?.error?.message ||
            apiError?.message ||
            'Unable to load group assessment change history.',
        );
      }
    } finally {
      if (!isMounted || isMounted()) {
        setLoading(false);
      }
    }
  }, [skillIdSet]);

  useEffect(() => {
    if (!isOpen || !groupId) return;
    let mounted = true;
    void fetchHistory(() => mounted);
    return () => {
      mounted = false;
    };
  }, [isOpen, groupId, fetchHistory]);

  return (
    <SideDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <History size={18} className="text-amber-600 shrink-0" />
          <span className="truncate">Group Change History</span>
        </div>
      }
      width="w-full sm:w-[560px]"
      testId="group-change-history-drawer"
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-900">
          Showing assessment add/edit history for capability group:{' '}
          <strong data-testid="group-history-drawer-group-name" className="font-semibold">
            {groupName}
          </strong>
        </div>

        {loading && (
          <div data-testid="group-history-loading" className="space-y-3 animate-pulse">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-20 rounded-xl border border-gray-200 bg-gray-100" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div
            data-testid="group-history-error"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 space-y-2.5"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchHistory()}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {!loading && !error && logs.length === 0 && (
          <div
            data-testid="group-history-empty"
            className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-8 text-center text-xs text-gray-500"
          >
            No assessment change history recorded for this capability group yet.
          </div>
        )}

        {!loading && !error && logs.length > 0 && (
          <div data-testid="group-history-list" className="space-y-3">
            {logs.map((entry) => {
              const summary = summarizeAssessmentChanges(entry, skillNameById, employeeNameById);
              return (
                <div
                  key={entry.id}
                  data-testid={`group-history-item-${entry.id}`}
                  className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-2xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${getActionBadgeClass(
                        entry.action,
                      )}`}
                    >
                      {entry.action === 'CREATE' ? 'ADD ASSESSMENT' : 'EDIT ASSESSMENT'}
                    </span>
                    <span className="text-[11px] text-gray-400">
                      {formatAuditTimestamp(entry.changedAt)}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-gray-900">{summary.headline}</p>

                  <ul className="space-y-1 text-xs text-gray-700">
                    {summary.details.map((line, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {line}
                      </li>
                    ))}
                  </ul>

                  <div className="text-[11px] text-gray-400 pt-1 border-t border-gray-100">
                    Changed by: <span className="font-medium text-gray-600">{entry.changedBy}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </SideDrawer>
  );
}
