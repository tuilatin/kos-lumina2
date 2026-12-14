import { useState, useEffect, useCallback, useMemo } from 'react';
import { History, Plus, X, AlertCircle, Pencil, Users, Zap, Check, CheckCircle2 } from 'lucide-react';
import api from '../../lib/api';
import type {
  CapabilityGroupSummary,
  CapabilityGroupDetailResponse,
  SkillDetailResponse,
  SkillQuarter,
} from '../../types/skillDashboard';
import { formatSkillLevel, formatSkillGap } from '../../utils/skillDashboardFormat';
import { SKILL_LEVELS } from '../../utils/skillLevels';
import EmployeeSkillMatrix, { getQuickAssessCellKey } from './EmployeeSkillMatrix';
import SkillDetailDrawer from './SkillDetailDrawer';
import GroupChangeHistoryDrawer from './GroupChangeHistoryDrawer';
import ManageGroupMembersModal from './ManageGroupMembersModal';

export interface CapabilityGroupDetailSectionProps {
  groupId: string;
  selectedGroup?: CapabilityGroupSummary | null;
  year: number;
  quarter: SkillQuarter;
  onClose: () => void;
  selectedSkillId?: string | null;
  onSelectSkill?: (skillId: string) => void;
  isPeriodLocked?: boolean;
  onEditGroup?: (group: CapabilityGroupSummary) => void;
  onAssessMember?: (groupId: string) => void;
  onAddAssessmentForSkill?: (groupId: string, skillId: string) => void;
  onViewAssessment?: (
    groupId: string,
    assessment: SkillDetailResponse['assessments'][number],
  ) => void;
  children?: React.ReactNode;
}

export default function CapabilityGroupDetailSection({
  groupId,
  selectedGroup,
  year,
  quarter,
  onClose,
  selectedSkillId: externalSelectedSkillId,
  onSelectSkill: externalOnSelectSkill,
  isPeriodLocked = false,
  onEditGroup,
  onAssessMember,
  onAddAssessmentForSkill,
  onViewAssessment,
  children,
}: CapabilityGroupDetailSectionProps) {
  const [detailData, setDetailData] = useState<CapabilityGroupDetailResponse | null>(null);
  const [internalSelectedSkillId, setInternalSelectedSkillId] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [isManageMembersOpen, setIsManageMembersOpen] = useState<boolean>(false);
  const [isQuickAssessMode, setIsQuickAssessMode] = useState<boolean>(false);
  const [draftLevels, setDraftLevels] = useState<Record<string, number>>({});
  const [savingQuickAssess, setSavingQuickAssess] = useState<boolean>(false);
  const [quickAssessFeedback, setQuickAssessFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const selectedSkillId =
    externalSelectedSkillId !== undefined ? externalSelectedSkillId : internalSelectedSkillId;

  const handleSelectSkill = useCallback(
    (skillId: string) => {
      const normalized = skillId || null;
      setInternalSelectedSkillId(normalized);
      if (normalized) {
        externalOnSelectSkill?.(normalized);
      }
    },
    [externalOnSelectSkill]
  );

  const fetchDetail = useCallback(
    async (id: string, yr: number, qtr: SkillQuarter, isMounted: () => boolean) => {
      setLoading(true);
      setError(null);

      try {
        const res = await api.get<CapabilityGroupDetailResponse>(
          `/api/skill-dashboard/groups/${id}`,
          {
            params: { year: yr, quarter: qtr },
          }
        );
        if (isMounted()) {
          setDetailData(res.data);
        }
      } catch (err: unknown) {
        if (isMounted()) {
          const apiError = err as {
            response?: { status?: number; data?: { error?: { message?: string } } };
            message?: string;
          };
          const errMsg = apiError?.response?.data?.error?.message || apiError?.message || '';
          setError(errMsg || 'Unable to load capability group details');
        }
      } finally {
        if (isMounted()) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    let isMounted = true;
    setIsQuickAssessMode(false);
    setDraftLevels({});
    setQuickAssessFeedback(null);
    void fetchDetail(groupId, year, quarter, () => isMounted);

    return () => {
      isMounted = false;
    };
  }, [groupId, year, quarter, fetchDetail]);

  const refreshDetail = useCallback(() => {
    void fetchDetail(groupId, year, quarter, () => true);
  }, [fetchDetail, groupId, year, quarter]);

  // Build map of original cell values + assessmentIds for quick assess diffing
  const originalCellsMap = useMemo(() => {
    const map = new Map<string, { level: number | null; assessmentId: string | null }>();
    for (const row of detailData?.employees ?? []) {
      for (const cell of row.skills ?? []) {
        map.set(getQuickAssessCellKey(row.employee.id, cell.skillId), {
          level: cell.level !== null && cell.level !== undefined ? cell.level : null,
          assessmentId: cell.assessmentId ?? null,
        });
      }
    }
    return map;
  }, [detailData?.employees]);

  const pendingQuickChanges = useMemo(() => {
    const changes: Array<{
      key: string;
      employeeId: string;
      skillId: string;
      level: number;
      assessmentId: string | null;
    }> = [];
    for (const [key, nextLevel] of Object.entries(draftLevels)) {
      const original = originalCellsMap.get(key);
      const originalLevel = original?.level ?? null;
      if (nextLevel !== originalLevel) {
        const [employeeId, skillId] = key.split('::');
        if (employeeId && skillId) {
          changes.push({
            key,
            employeeId,
            skillId,
            level: nextLevel,
            assessmentId: original?.assessmentId ?? null,
          });
        }
      }
    }
    return changes;
  }, [draftLevels, originalCellsMap]);

  const handleChangeDraftLevel = useCallback((employeeId: string, skillId: string, level: number) => {
    const key = getQuickAssessCellKey(employeeId, skillId);
    setDraftLevels((prev) => ({ ...prev, [key]: level }));
    setQuickAssessFeedback(null);
  }, []);

  const handleCancelQuickAssess = useCallback(() => {
    setIsQuickAssessMode(false);
    setDraftLevels({});
    setQuickAssessFeedback(null);
  }, []);

  const handleSaveQuickAssess = useCallback(async () => {
    if (pendingQuickChanges.length === 0 || savingQuickAssess) return;
    setSavingQuickAssess(true);
    setQuickAssessFeedback(null);

    const results = await Promise.allSettled(
      pendingQuickChanges.map((change) => {
        if (change.assessmentId) {
          return api.patch(`/api/skill-dashboard/assessments/${change.assessmentId}`, {
            level: change.level,
          });
        }
        return api.post('/api/skill-dashboard/assessments', {
          employeeId: change.employeeId,
          groupId,
          skillId: change.skillId,
          year,
          quarter,
          level: change.level,
          note: null,
        });
      }),
    );

    let succeeded = 0;
    let failed = 0;
    let firstErrorMsg = '';
    const remainingDrafts: Record<string, number> = {};

    results.forEach((result, idx) => {
      const change = pendingQuickChanges[idx];
      if (result.status === 'fulfilled') {
        succeeded += 1;
      } else {
        failed += 1;
        if (change) {
          remainingDrafts[change.key] = change.level;
        }
        if (!firstErrorMsg) {
          const err = result.reason as {
            response?: { data?: { error?: { message?: string } } };
            message?: string;
          };
          firstErrorMsg =
            err?.response?.data?.error?.message || err?.message || 'Unable to save assessment';
        }
      }
    });

    setSavingQuickAssess(false);

    if (succeeded > 0) {
      refreshDetail();
    }

    if (failed === 0) {
      setDraftLevels({});
      setIsQuickAssessMode(false);
      setQuickAssessFeedback({
        type: 'success',
        message: `Saved ${succeeded} quick assessment ${succeeded === 1 ? 'change' : 'changes'}.`,
      });
    } else {
      setDraftLevels(remainingDrafts);
      setQuickAssessFeedback({
        type: 'error',
        message:
          succeeded > 0
            ? `Saved ${succeeded} change(s), but ${failed} failed: ${firstErrorMsg}`
            : `Failed to save ${failed} change(s): ${firstErrorMsg}`,
      });
    }
  }, [pendingQuickChanges, savingQuickAssess, groupId, year, quarter, refreshDetail]);

  // Combine detail response with selectedGroup fallback
  const group = detailData?.group ?? selectedGroup ?? null;

  const activeSkillCount = useMemo(() => {
    if (detailData?.group?.activeSkillCount !== undefined) {
      return detailData.group.activeSkillCount;
    }
    if (detailData?.skills) {
      return detailData.skills.length;
    }
    return 4;
  }, [detailData]);

  // Compute or read Level Distribution (0 to 5) and unassessed count
  const { distributionMap, totalAssessments, notAssessedCount } = useMemo(() => {
    const map: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    if (detailData?.levelDistribution && detailData.levelDistribution.length > 0) {
      detailData.levelDistribution.forEach((item) => {
        if (item.level >= 0 && item.level <= 5) {
          map[item.level] = item.count;
        }
      });
    } else if (detailData?.employees) {
      detailData.employees.forEach((emp) => {
        emp.skills?.forEach((s) => {
          if (s.level !== null && s.level >= 0 && s.level <= 5) {
            map[s.level] = (map[s.level] || 0) + 1;
          }
        });
      });
    }

    const total = Object.values(map).reduce((sum, count) => sum + count, 0);
    let unassessed = 0;
    if (detailData?.employees && detailData.employees.length > 0) {
      for (const emp of detailData.employees) {
        for (const s of emp.skills ?? []) {
          if (s.level === null || s.level === undefined) {
            unassessed += 1;
          }
        }
      }
    } else {
      const expectedCells = (group?.employeeCount ?? 0) * (activeSkillCount || 0);
      unassessed = expectedCells > total ? expectedCells - total : 0;
    }

    return { distributionMap: map, totalAssessments: total, notAssessedCount: unassessed };
  }, [detailData, group?.employeeCount, activeSkillCount]);

  const isNegativeGap = group?.gap !== null && group?.gap !== undefined && group.gap < 0;
  const isPositiveGap = group?.gap !== null && group?.gap !== undefined && group.gap > 0;

  // Short code for header badge avatar (e.g. GRP-AI -> AI)
  const shortCode = useMemo(() => {
    if (!group) return 'CG';
    if (group.code) {
      return group.code.replace(/^GRP-/, '').slice(0, 4).toUpperCase();
    }
    return group.name.slice(0, 2).toUpperCase();
  }, [group]);

  // Format date for LAST UPDATED
  const formattedLastUpdated = useMemo(() => {
    const rawDate = detailData?.group?.lastUpdatedAt ?? group?.lastAssessmentAt ?? group?.updatedAt;
    if (rawDate) {
      const d = new Date(rawDate);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('en-US', {
          month: '2-digit',
          day: '2-digit',
          year: 'numeric',
        });
      }
    }
    return '-';
  }, [detailData?.group?.lastUpdatedAt, group?.lastAssessmentAt, group?.updatedAt]);

  const inactiveSkillCount = detailData?.group?.inactiveSkillCount ?? 0;
  const lastUpdatedByLabel = useMemo(() => {
    const actorName = detailData?.group?.lastUpdatedBy;
    const actorRole = detailData?.group?.lastUpdatedByRole;
    if (!actorName) return 'No recent updates';
    return actorRole ? `by ${actorName} (${actorRole})` : `by ${actorName}`;
  }, [detailData?.group?.lastUpdatedBy, detailData?.group?.lastUpdatedByRole]);

  return (
    <>
      <div
        data-testid="capability-group-detail-section"
        className="bg-white rounded-xl border border-gray-200 p-6 shadow-xs space-y-6"
      >
        {/* Group Header matching template design */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-gray-100">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 font-bold text-sm flex items-center justify-center shrink-0 border border-indigo-200 shadow-2xs mt-0.5">
              {shortCode}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="capability-group-detail-title"
                  data-testid="group-detail-name"
                  className="text-lg font-bold text-gray-900"
                >
                  Capability Group Details: {group?.name || 'Capability Group Detail'}
                </h2>

                <span
                  data-testid="group-detail-period-badge"
                  className="px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100"
                >
                  Period: {year} - {quarter}
                </span>

                <button
                  type="button"
                  data-testid="edit-group-button"
                  onClick={() => {
                    if (group && onEditGroup) {
                      onEditGroup(group);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold text-indigo-600 bg-white border border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer shadow-2xs"
                >
                  <Pencil size={12} />
                  <span>Edit</span>
                </button>
              </div>
              {group?.description && (
                <p data-testid="group-detail-description" className="text-xs text-gray-500 leading-relaxed max-w-3xl">
                  {group.description}
                </p>
              )}
            </div>
          </div>

          {/* Right Actions matching template */}
          <div className="flex items-center gap-2 self-start lg:self-center shrink-0">
            <button
              type="button"
              data-testid="group-history-button"
              onClick={() => setIsHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors shadow-2xs cursor-pointer"
            >
              <History size={14} className="text-amber-600" />
              <span>Group Change History</span>
            </button>
            <button
              type="button"
              data-testid="assess-member-button"
              disabled={isPeriodLocked}
              title={isPeriodLocked ? `${quarter} ${year} is locked.` : undefined}
              onClick={() => onAssessMember?.(groupId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors shadow-2xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={14} />
              <span>Assess Member in Group</span>
            </button>
            <button
              type="button"
              data-testid="close-group-detail-button"
              onClick={onClose}
              title="Close Detail"
              className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer shadow-2xs"
            >
              <X size={15} />
              <span className="sr-only">Close Detail</span>
            </button>
          </div>
        </div>

        {/* Error Notice if API failed */}
        {error && (
          <div
            data-testid="group-detail-error"
            className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700"
          >
            <AlertCircle size={16} className="text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 6 Metric KPI Cards matching the template row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {/* Card 1: TARGET LEVEL */}
          <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              TARGET LEVEL
            </span>
            <div data-testid="kpi-target-level" className="text-2xl font-bold text-indigo-600 mt-1">
              {formatSkillLevel(group?.targetLevel)}
            </div>
            <p className="text-[11px] text-gray-500 mt-1">Directly configured</p>
          </div>

          {/* Card 2: ACTUAL LEVEL */}
          <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              ACTUAL LEVEL
            </span>
            <div data-testid="kpi-actual-level" className="text-2xl font-bold text-gray-900 mt-1">
              {formatSkillLevel(group?.actualLevel)}
            </div>
            <p className="text-[11px] text-gray-500 mt-1">Avg of {activeSkillCount} active skills</p>
          </div>

          {/* Card 3: GAP (ACTUAL - TARGET) */}
          <div
            className={`rounded-xl border p-3.5 shadow-2xs flex flex-col justify-between ${isNegativeGap
              ? 'bg-red-50/70 border-red-200'
              : isPositiveGap
                ? 'bg-emerald-50/40 border-emerald-200/90'
                : 'bg-white border-gray-200'
              }`}
          >
            <span
              className={`text-[10px] font-bold uppercase tracking-wider ${isNegativeGap ? 'text-red-500' : isPositiveGap ? 'text-emerald-700' : 'text-gray-500'
                }`}
            >
              GAP (ACTUAL - TARGET)
            </span>
            <div
              data-testid="kpi-skill-gap"
              className={`text-2xl font-bold mt-1 ${isNegativeGap ? 'text-red-600' : isPositiveGap ? 'text-emerald-700' : 'text-gray-900'
                }`}
            >
              {formatSkillGap(group?.gap)}
            </div>
            <p
              className={`text-[11px] mt-1 font-medium ${isNegativeGap ? 'text-red-500' : isPositiveGap ? 'text-emerald-700' : 'text-gray-500'
                }`}
            >
              {isNegativeGap
                ? 'Training priority'
                : isPositiveGap
                  ? 'Meets / Exceeds target'
                  : 'On target'}
            </p>
          </div>

          {/* Card 4: ASSESSED MEMBERS */}
          <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              ASSESSED MEMBERS
            </span>
            <div data-testid="kpi-assessed-employees" className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-gray-900">{group?.employeeCount ?? 0}</span>{' '}
              <span className="text-xs font-normal text-gray-500">members</span>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              {totalAssessments > 0
                ? `${totalAssessments} assessment records`
                : `${(group?.employeeCount ?? 0) * (activeSkillCount || 1)} assessment records`}
            </p>
          </div>

          {/* Card 5: ACTIVE SKILLS */}
          <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              ACTIVE SKILLS
            </span>
            <div data-testid="kpi-active-skills" className="mt-1 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-gray-900">{activeSkillCount}</span>{' '}
              <span className="text-xs font-normal text-gray-500">skills</span>
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              {inactiveSkillCount > 0
                ? `+${inactiveSkillCount} inactive ${inactiveSkillCount === 1 ? 'skill' : 'skills'}`
                : 'All skills active'}
            </p>
          </div>

          {/* Card 6: LAST UPDATED */}
          <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              LAST UPDATED
            </span>
            <div className="text-base font-bold text-gray-900 mt-1.5">
              {formattedLastUpdated}
            </div>
            <p data-testid="kpi-last-updated-by" className="text-[11px] text-gray-500 mt-1">
              {lastUpdatedByLabel}
            </p>
          </div>
        </div>

        {/* Level Distribution & Standard Reference Scale (0 – 5) matching Figma template */}
        <div
          data-testid="level-distribution-section"
          className="bg-gray-50/80 rounded-xl border border-gray-200 px-3.5 py-2.5 flex items-center justify-between gap-2 overflow-x-auto"
        >
          <div className="shrink-0">
            <h3 className="text-xs font-bold text-gray-800 whitespace-nowrap">
              Level Distribution &amp; Standard Reference Scale (0 – 5)
            </h3>
          </div>

          {loading && !detailData ? (
            <div className="flex items-center gap-1 flex-nowrap animate-pulse shrink-0">
              {[0, 1, 2, 3, 4, 5, 6].map((lvl) => (
                <div key={lvl} className="h-6 w-20 bg-gray-200 rounded-md shrink-0"></div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1 flex-nowrap shrink-0">
              {SKILL_LEVELS.map((meta) => {
                const count = distributionMap[meta.value] || 0;
                return (
                  <span
                    key={meta.value}
                    data-testid={`level-distribution-count-${meta.value}`}
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border whitespace-nowrap ${meta.pillClass}`}
                  >
                    <span>{meta.value}</span>
                    <span
                      aria-hidden="true"
                      className="inline-block w-1.5 h-1.5 rounded-full bg-current mx-1 shrink-0"
                    />
                    <span>
                      {meta.label} ({count})
                    </span>
                  </span>
                );
              })}
              <span
                data-testid="level-distribution-not-assessed"
                className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap bg-gray-50/80 text-gray-400 border-gray-200"
              >
                <span>-</span>
                <span
                  aria-hidden="true"
                  className="inline-block w-1.5 h-1.5 rounded-full bg-current mx-1 shrink-0"
                />
                <span>Not Assessed ({notAssessedCount})</span>
              </span>
            </div>
          )}
        </div>

        {/* Employee - Skill Matrix Slot (SD-25 + Week 6 Manage Members & Quick Assess) */}
        <div data-testid="group-skill-matrix-slot" className="space-y-3">
          {!children && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div>
                <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                  Employee Skill Matrix ({detailData?.employees?.length ?? 0} members)
                </h3>
                {isQuickAssessMode && (
                  <p className="text-[11px] text-indigo-600 mt-0.5">
                    Select proficiency levels (0–5) directly in cells and click Save Changes.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="manage-members-button"
                  disabled={savingQuickAssess}
                  onClick={() => setIsManageMembersOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  <Users size={14} className="text-indigo-600" />
                  <span>Manage Members</span>
                </button>

                {!isQuickAssessMode ? (
                  <button
                    type="button"
                    data-testid="quick-assess-button"
                    disabled={
                      isPeriodLocked ||
                      (detailData?.skills?.length ?? 0) === 0 ||
                      (detailData?.employees?.length ?? 0) === 0
                    }
                    title={
                      isPeriodLocked
                        ? `${quarter} ${year} is locked.`
                        : (detailData?.employees?.length ?? 0) === 0
                          ? 'Add members to this group first.'
                          : 'Enter proficiency scores directly in the matrix'
                    }
                    onClick={() => {
                      setDraftLevels({});
                      setQuickAssessFeedback(null);
                      setIsQuickAssessMode(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors shadow-2xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Zap size={14} />
                    <span>Quick Assess</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      data-testid="quick-assess-cancel-button"
                      disabled={savingQuickAssess}
                      onClick={handleCancelQuickAssess}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <span>Cancel</span>
                    </button>
                    <button
                      type="button"
                      data-testid="quick-assess-save-button"
                      disabled={pendingQuickChanges.length === 0 || savingQuickAssess}
                      onClick={() => void handleSaveQuickAssess()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors shadow-2xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Check size={14} />
                      <span>
                        {savingQuickAssess
                          ? 'Saving...'
                          : `Save Changes (${pendingQuickChanges.length})`}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {quickAssessFeedback && (
            <div
              data-testid="quick-assess-feedback"
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${quickAssessFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
                }`}
            >
              <div className="flex items-center gap-2">
                {quickAssessFeedback.type === 'success' ? (
                  <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle size={14} className="text-red-600 shrink-0" />
                )}
                <span>{quickAssessFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setQuickAssessFeedback(null)}
                aria-label="Dismiss notification"
                className="text-current opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {children ? (
            children
          ) : (
            <EmployeeSkillMatrix
              skills={detailData?.skills ?? []}
              employees={detailData?.employees ?? []}
              selectedSkillId={selectedSkillId}
              onSelectSkill={handleSelectSkill}
              isQuickAssessMode={isQuickAssessMode}
              draftLevels={draftLevels}
              onChangeDraftLevel={handleChangeDraftLevel}
            />
          )}
        </div>
      </div>

      {/* Manage Group Members Modal (Tier 1 — Mục 2.2) */}
      <ManageGroupMembersModal
        isOpen={isManageMembersOpen}
        groupId={groupId}
        groupName={group?.name || 'Capability Group'}
        onClose={() => setIsManageMembersOpen(false)}
        onSaved={refreshDetail}
      />

      {/* Right-Edge Skill Detail Drawer (SD-26) */}
      <SkillDetailDrawer
        isOpen={Boolean(selectedSkillId)}
        skillId={selectedSkillId}
        year={year}
        quarter={quarter}
        totalGroupEmployees={group?.employeeCount ?? 4}
        onClose={() => handleSelectSkill('')}
        isPeriodLocked={isPeriodLocked}
        onAddAssessment={(skillId) => onAddAssessmentForSkill?.(groupId, skillId)}
        onViewAssessment={(assessment) => onViewAssessment?.(groupId, assessment)}
      />

      {/* Right-Edge Group Change History Drawer (filtered to assessments in this capability group) */}
      <GroupChangeHistoryDrawer
        isOpen={isHistoryOpen}
        groupId={groupId}
        groupName={group?.name || 'Capability Group'}
        skills={detailData?.skills ?? []}
        employees={(detailData?.employees ?? []).map((row) => row.employee)}
        onClose={() => setIsHistoryOpen(false)}
      />
    </>
  );
}
