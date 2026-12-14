import { useState, useEffect, useMemo } from 'react';
import { X, Users, Search, AlertCircle, Check, AlertTriangle } from 'lucide-react';
import api from '../../lib/api';
import type { EmployeeGroupMembership } from '../../types/skillDashboard';

interface EmployeeListItem {
  id: string;
  fullName: string;
  jobTitle?: string | null;
  email?: string | null;
  endDate?: string | null;
}

export interface ManageGroupMembersModalProps {
  isOpen: boolean;
  groupId: string;
  groupName: string;
  onClose: () => void;
  onSaved: () => void;
}

export default function ManageGroupMembersModal({
  isOpen,
  groupId,
  groupName,
  onClose,
  onSaved,
}: ManageGroupMembersModalProps) {
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [initialMemberIds, setInitialMemberIds] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let isActive = true;
    const loadData = async () => {
      setLoading(true);
      setError(null);
      setSearchQuery('');
      setIsConfirmOpen(false);
      try {
        const [empRes, membershipRes] = await Promise.all([
          api.get<EmployeeListItem[]>('/api/employees'),
          api.get<EmployeeGroupMembership[]>('/api/skill-dashboard/employees/group-memberships'),
        ]);
        if (!isActive) return;

        const now = Date.now();
        const activeEmps = (Array.isArray(empRes.data) ? empRes.data : [])
          .filter((emp) => !emp.endDate || new Date(emp.endDate).getTime() > now)
          .sort((a, b) => a.fullName.localeCompare(b.fullName));

        const memberSet = new Set<string>();
        const memberships = Array.isArray(membershipRes.data) ? membershipRes.data : [];
        for (const item of memberships) {
          if (item.groupIds.includes(groupId)) {
            memberSet.add(item.employeeId);
          }
        }

        setEmployees(activeEmps);
        setInitialMemberIds(new Set(memberSet));
        setSelectedIds(new Set(memberSet));
      } catch (err: unknown) {
        if (!isActive) return;
        const apiError = err as {
          response?: { data?: { error?: { message?: string } } };
          message?: string;
        };
        setError(apiError?.response?.data?.error?.message || apiError?.message || 'Unable to load employees');
      } finally {
        if (isActive) setLoading(false);
      }
    };

    void loadData();
    return () => {
      isActive = false;
    };
  }, [isOpen, groupId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (isConfirmOpen) {
          setIsConfirmOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isConfirmOpen, saving, onClose]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (emp) =>
        emp.fullName.toLowerCase().includes(q) ||
        emp.id.toLowerCase().includes(q) ||
        (emp.jobTitle ?? '').toLowerCase().includes(q),
    );
  }, [employees, searchQuery]);

  const { toAdd, toRemove } = useMemo(() => {
    const add: string[] = [];
    const remove: string[] = [];
    selectedIds.forEach((id) => {
      if (!initialMemberIds.has(id)) add.push(id);
    });
    initialMemberIds.forEach((id) => {
      if (!selectedIds.has(id)) remove.push(id);
    });
    return { toAdd: add, toRemove: remove };
  }, [selectedIds, initialMemberIds]);

  const hasChanges = toAdd.length > 0 || toRemove.length > 0;

  const employeeById = useMemo(() => {
    const map = new Map<string, EmployeeListItem>();
    for (const emp of employees) {
      map.set(emp.id, emp);
    }
    return map;
  }, [employees]);

  const toggleEmployee = (employeeId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(employeeId)) {
        next.delete(employeeId);
      } else {
        next.add(employeeId);
      }
      return next;
    });
  };

  const handleRequestSave = () => {
    if (!hasChanges || saving) return;
    setError(null);
    setIsConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    if (!hasChanges || saving) return;
    setSaving(true);
    setError(null);
    try {
      const tasks: Promise<unknown>[] = [];
      if (toAdd.length > 0) {
        tasks.push(
          api.post(`/api/skill-dashboard/groups/${groupId}/members`, {
            employeeIds: toAdd,
          }),
        );
      }
      for (const empId of toRemove) {
        tasks.push(api.delete(`/api/skill-dashboard/groups/${groupId}/members/${empId}`));
      }
      await Promise.all(tasks);
      setIsConfirmOpen(false);
      onSaved();
      onClose();
    } catch (err: unknown) {
      const apiError = err as {
        response?: { data?: { error?: { message?: string } } };
        message?: string;
      };
      setIsConfirmOpen(false);
      setError(
        apiError?.response?.data?.error?.message ||
          apiError?.message ||
          'Failed to update group members',
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      data-testid="manage-group-members-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-group-members-title"
    >
      <div
        className="fixed inset-0 bg-black/40"
        onClick={() => {
          if (!saving) onClose();
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-xl bg-white shadow-2xl border border-gray-200 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 shrink-0 mt-0.5">
              <Users size={16} />
            </div>
            <div>
              <h2
                id="manage-group-members-title"
                className="text-sm font-bold text-gray-900"
              >
                Manage Group Members
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Assign active employees to <span className="font-semibold text-gray-700">{groupName}</span>.
                Assigned members appear in the skill matrix even before their first assessment.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-manage-members-button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close manage members modal"
            className="text-gray-400 hover:text-gray-600 rounded-lg p-1 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search & Summary Bar */}
        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50/60 space-y-2">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <input
              type="text"
              data-testid="manage-members-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by employee name, ID, or job title..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-gray-500">
            <span>
              <strong className="text-gray-800">{selectedIds.size}</strong> of {employees.length} active employees selected
            </span>
            {hasChanges && (
              <span className="font-semibold text-indigo-600">
                {toAdd.length > 0 ? `+${toAdd.length} to add` : ''}
                {toAdd.length > 0 && toRemove.length > 0 ? ' • ' : ''}
                {toRemove.length > 0 ? `-${toRemove.length} to remove` : ''}
              </span>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div
            data-testid="manage-members-error"
            className="mx-5 mt-3 flex items-center gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
          >
            <AlertCircle size={14} className="shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Employee List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 divide-y divide-gray-100">
          {loading ? (
            <div className="space-y-2 py-4 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-10 rounded-lg bg-gray-100" />
              ))}
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-500">
              No active employees match your search.
            </div>
          ) : (
            filteredEmployees.map((emp) => {
              const isChecked = selectedIds.has(emp.id);
              const wasMember = initialMemberIds.has(emp.id);
              const isNewlyAdded = isChecked && !wasMember;
              const isBeingRemoved = !isChecked && wasMember;

              return (
                <label
                  key={emp.id}
                  data-testid={`manage-member-row-${emp.id}`}
                  className="flex items-center justify-between gap-3 py-2.5 cursor-pointer hover:bg-gray-50/80 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      data-testid={`manage-member-checkbox-${emp.id}`}
                      checked={isChecked}
                      onChange={() => toggleEmployee(emp.id)}
                      className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-gray-900 truncate">
                        {emp.fullName}
                      </div>
                      <div className="text-[11px] text-gray-500 truncate">
                        {emp.jobTitle || 'No job title'} •{' '}
                        <span className="font-mono text-gray-400">{emp.id}</span>
                      </div>
                    </div>
                  </div>

                  {isNewlyAdded && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      Adding
                    </span>
                  )}
                  {isBeingRemoved && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200 shrink-0">
                      Removing
                    </span>
                  )}
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-gray-200 bg-gray-50/50 flex items-center justify-end gap-2 rounded-b-xl">
          <button
            type="button"
            data-testid="cancel-manage-members-button"
            disabled={saving}
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="save-manage-members-button"
            disabled={!hasChanges || saving || loading}
            onClick={handleRequestSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Check size={14} />
            <span>{saving ? 'Saving...' : 'Save Members'}</span>
          </button>
        </div>
      </div>

      {/* Confirmation Dialog for Adding / Removing Members */}
      {isConfirmOpen && (
        <div
          data-testid="manage-members-confirm-dialog"
          className="fixed inset-0 z-60 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="manage-members-confirm-title"
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => {
              if (!saving) setIsConfirmOpen(false);
            }}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-xl bg-white shadow-2xl border border-gray-200 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
                <AlertTriangle size={18} />
              </div>
              <div className="space-y-1">
                <h3
                  id="manage-members-confirm-title"
                  className="text-sm font-bold text-gray-900"
                >
                  Confirm Member Changes
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed">
                  Please review the membership changes for{' '}
                  <span className="font-semibold text-gray-900">{groupName}</span> before saving.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {toAdd.length > 0 && (
                <div
                  data-testid="confirm-members-to-add"
                  className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 space-y-1.5"
                >
                  <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">
                    Adding to group ({toAdd.length})
                  </div>
                  <ul className="space-y-1 text-xs text-emerald-900">
                    {toAdd.map((id) => {
                      const emp = employeeById.get(id);
                      return (
                        <li key={id} className="flex items-center justify-between gap-2">
                          <span className="font-medium truncate">{emp?.fullName ?? id}</span>
                          <span className="text-[11px] font-mono text-emerald-700 shrink-0">{id}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {toRemove.length > 0 && (
                <div
                  data-testid="confirm-members-to-remove"
                  className="rounded-lg border border-red-200 bg-red-50/60 p-3 space-y-1.5"
                >
                  <div className="text-[11px] font-bold text-red-800 uppercase tracking-wide">
                    Removing from group ({toRemove.length})
                  </div>
                  <ul className="space-y-1 text-xs text-red-900">
                    {toRemove.map((id) => {
                      const emp = employeeById.get(id);
                      return (
                        <li key={id} className="flex items-center justify-between gap-2">
                          <span className="font-medium truncate">{emp?.fullName ?? id}</span>
                          <span className="text-[11px] font-mono text-red-700 shrink-0">{id}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="text-[11px] text-red-700 pt-1">
                    Historical skill assessments for removed members are preserved.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                data-testid="cancel-confirm-members-button"
                disabled={saving}
                onClick={() => setIsConfirmOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="button"
                data-testid="confirm-save-members-button"
                disabled={saving}
                onClick={() => void handleConfirmSave()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Check size={14} />
                <span>{saving ? 'Saving...' : 'Confirm & Save'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
