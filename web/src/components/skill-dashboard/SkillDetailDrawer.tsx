import { useState, useEffect, useCallback, useMemo } from 'react';
import { X, ArrowUp, Plus, Lock, AlertTriangle, AlertCircle, Eye } from 'lucide-react';
import api from '../../lib/api';
import type {
  SkillDetailResponse,
  SkillQuarter,
  SkillQuarterlyHistoryItem,
} from '../../types/skillDashboard';
import {
  formatSkillLevel,
  formatSkillGap,
  getGapBadgeClass,
} from '../../utils/skillDashboardFormat';
import { getSkillLevelBadgeClass } from './EmployeeSkillMatrix';
import SkillTrendLineChart from './SkillTrendLineChart';

export interface SkillDetailDrawerProps {
  isOpen: boolean;
  skillId: string | null;
  year: number;
  quarter: SkillQuarter;
  totalGroupEmployees?: number;
  initialDetail?: SkillDetailResponse | null;
  onClose: () => void;
  onAddAssessment?: (skillId: string) => void;
  onViewAssessment?: (assessment: SkillDetailResponse['assessments'][number]) => void;
  isPeriodLocked?: boolean;
}

const LEVEL_PILL_STYLES: Record<number, string> = {
  0: 'bg-gray-50/80 text-gray-700 border-gray-200',
  1: 'bg-gray-50/80 text-orange-700 border-gray-200',
  2: 'bg-gray-50/80 text-amber-800 border-gray-200',
  3: 'bg-gray-50/80 text-blue-700 border-gray-200',
  4: 'bg-gray-50/80 text-emerald-700 border-gray-200',
  5: 'bg-gray-50/80 text-indigo-700 border-gray-200',
};

export default function SkillDetailDrawer({
  isOpen,
  skillId,
  year,
  quarter,
  totalGroupEmployees = 4,
  initialDetail = null,
  onClose,
  onAddAssessment,
  onViewAssessment,
  isPeriodLocked = false,
}: SkillDetailDrawerProps) {
  const [detail, setDetail] = useState<SkillDetailResponse | null>(initialDetail);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSkillDetail = useCallback(
    async (id: string, yr: number, qtr: SkillQuarter, isMounted: () => boolean) => {
      setLoading(true);
      setError(null);

      try {
        const res = await api.get<SkillDetailResponse>(`/api/skill-dashboard/skills/${id}`, {
          params: { year: yr, quarter: qtr },
        });
        if (isMounted()) {
          setDetail(res.data);
        }
      } catch (err: unknown) {
        if (!isMounted()) return;
        const apiError = err as {
          response?: { status?: number; data?: { error?: { message?: string } } };
          message?: string;
        };
        const errMsg = apiError?.response?.data?.error?.message || apiError?.message || '';
        setError(errMsg || 'Unable to load skill details');
      } finally {
        if (isMounted()) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (initialDetail) {
      setDetail(initialDetail);
      setLoading(false);
      setError(null);
      return;
    }
    if (!isOpen || !skillId) return;

    let isMounted = true;
    void fetchSkillDetail(skillId, year, quarter, () => isMounted);
    return () => {
      isMounted = false;
    };
  }, [isOpen, skillId, year, quarter, initialDetail, fetchSkillDetail]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const distributionList = useMemo(() => {
    const counts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (detail?.levelDistribution && detail.levelDistribution.length > 0) {
      detail.levelDistribution.forEach((d) => {
        if (d.level >= 0 && d.level <= 5) {
          counts[d.level] = d.count;
        }
      });
    } else if (detail?.assessments) {
      detail.assessments.forEach((a) => {
        if (a.level >= 0 && a.level <= 5) {
          counts[a.level] = (counts[a.level] || 0) + 1;
        }
      });
    }
    const total = Object.values(counts).reduce((sum, c) => sum + c, 0);
    return [0, 1, 2, 3, 4, 5].map((lvl) => ({
      level: lvl,
      count: counts[lvl] ?? 0,
      percentage: total > 0 ? Math.round(((counts[lvl] ?? 0) / total) * 100) : 0,
    }));
  }, [detail]);

  const quarterlyHistory: SkillQuarterlyHistoryItem[] = useMemo(() => {
    if (detail?.quarterlyHistory && detail.quarterlyHistory.length > 0) {
      return detail.quarterlyHistory;
    }
    if (!detail) return [];
    return [
      {
        period: detail.period,
        targetLevel: detail.metrics.targetLevel,
        actualLevel: detail.metrics.actualLevel,
        gap: detail.metrics.gap,
        employeeCount: detail.metrics.employeeCount,
        isLocked: false,
      },
    ];
  }, [detail]);

  if (!isOpen) return null;

  const skill = detail?.skill;
  const metrics = detail?.metrics;
  const isInactive = skill?.status === 'INACTIVE';
  const headcountDenominator =
    metrics?.totalGroupEmployees ?? Math.max(totalGroupEmployees, metrics?.employeeCount ?? 0);

  return (
    <div
      data-testid="skill-detail-drawer"
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-detail-drawer-title"
    >
      {/* Backdrop */}
      <div
        data-testid="skill-detail-drawer-backdrop"
        className="fixed inset-0 bg-black/40 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Right-edge Slide-over Panel */}
      <div className="relative z-10 flex flex-col bg-white h-full w-full max-w-[560px] shadow-2xl border-l border-gray-200 animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="skill-detail-drawer-title"
                data-testid="skill-detail-title"
                className="text-lg font-bold text-gray-900"
              >
                {skill?.name || 'Loading...'}
              </h2>

              {skill?.status && (
                <span
                  data-testid="skill-detail-status"
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${isInactive
                    ? 'bg-gray-100 text-gray-600 border-gray-300'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                >
                  {skill.status}
                </span>
              )}
            </div>

            {skill?.description && (
              <p data-testid="skill-detail-description" className="text-xs text-gray-500 pt-0.5">
                {skill.description}
              </p>
            )}
          </div>

          <button
            type="button"
            data-testid="close-skill-drawer-button"
            onClick={onClose}
            aria-label="Close skill details"
            className="text-gray-400 hover:text-gray-600 rounded-lg p-1.5 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Inactive Skill Notice Banner */}
          {isInactive && (
            <div
              data-testid="skill-inactive-banner"
              className="flex items-center gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium"
            >
              <AlertTriangle size={15} className="text-amber-600 shrink-0" />
              <span>Inactive skill — historical assessments remain viewable</span>
            </div>
          )}

          {/* Error Notice */}
          {error && (
            <div
              data-testid="skill-detail-error"
              className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
            >
              <AlertCircle size={15} className="text-red-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !detail ? (
            <div data-testid="skill-detail-loading" className="space-y-4 animate-pulse">
              <div className="grid grid-cols-3 gap-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 bg-gray-100 rounded-xl" />
                ))}
              </div>
              <div className="h-12 bg-gray-100 rounded-xl" />
              <div className="h-44 bg-gray-100 rounded-xl" />
            </div>
          ) : (
            <>
              {/* Section 1: 3 KPI Cards (TARGET LEVEL, ACTUAL, ASSESSED) matching template */}
              <div className="grid grid-cols-3 gap-3.5">
                {/* Card 1: TARGET LEVEL */}
                <div className="bg-gray-50/70 rounded-xl border border-gray-200 p-4">
                  <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                    TARGET LEVEL
                  </span>
                  <div
                    data-testid="skill-kpi-target"
                    className="text-2xl font-bold text-indigo-600 mt-1.5"
                  >
                    {formatSkillLevel(metrics?.targetLevel)}
                  </div>
                </div>

                {/* Card 2: ACTUAL (Q/YY) + GAP */}
                <div className="bg-gray-50/70 rounded-xl border border-gray-200 p-4">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                      ACTUAL
                    </span>
                    <span
                      data-testid="skill-kpi-gap"
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border ${getGapBadgeClass(
                        metrics?.gap
                      )}`}
                    >
                      {formatSkillGap(metrics?.gap)}
                    </span>
                  </div>
                  <div
                    data-testid="skill-kpi-actual"
                    className="text-2xl font-bold text-gray-900 mt-1.5"
                  >
                    {formatSkillLevel(metrics?.actualLevel)}
                  </div>
                </div>

                {/* Card 3: ASSESSED */}
                <div className="bg-gray-50/70 rounded-xl border border-gray-200 p-4">
                  <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                    ASSESSED
                  </span>
                  <div
                    data-testid="skill-kpi-assessed"
                    className="mt-1.5 flex items-baseline gap-1"
                  >
                    <span className="text-2xl font-bold text-gray-900">
                      {metrics?.employeeCount ?? 0} / {headcountDenominator}
                    </span>{' '}
                    <span className="text-xs font-semibold text-gray-500">members</span>
                  </div>
                </div>
              </div>

              {/* Section 2: Member Distribution by Level (0 - 5) */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-gray-900">
                  Member Distribution by Level
                </h3>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {distributionList.map((item) => (
                    <div
                      key={item.level}
                      data-testid={`skill-level-dist-${item.level}`}
                      className={`py-2 px-2.5 rounded-lg border text-center text-xs font-bold ${LEVEL_PILL_STYLES[item.level] || 'bg-gray-100 text-gray-700 border-gray-300'
                        }`}
                    >
                      L{item.level}: {item.count}
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 3: Assessed Members & Evaluation Notes */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-gray-900">
                  Assessed Members &amp; Evaluation Notes
                </h3>
                <div className="rounded-xl border border-gray-200 overflow-hidden bg-white">
                  <table
                    data-testid="skill-assessments-table"
                    className="min-w-full divide-y divide-gray-200 text-left text-xs"
                  >
                    <thead className="bg-gray-50/90">
                      <tr>
                        <th
                          scope="col"
                          className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-36"
                        >
                          EMPLOYEE
                        </th>
                        <th
                          scope="col"
                          className="py-2.5 px-3 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center w-16"
                        >
                          LEVEL
                        </th>
                        <th
                          scope="col"
                          className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                        >
                          EVALUATION NOTES
                        </th>
                        <th
                          scope="col"
                          className="py-2.5 px-3 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right w-20"
                        >
                          ACTION
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {!detail?.assessments || detail.assessments.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-xs text-gray-500">
                            No member assessments recorded for this period.
                          </td>
                        </tr>
                      ) : (
                        detail.assessments.map((item) => (
                          <tr
                            key={item.id}
                            data-testid={`skill-assessment-row-${item.employeeId}`}
                          >
                            <td className="py-3 px-4 align-top">
                              <div className="font-bold text-gray-900 leading-snug">
                                {item.employee.fullName}
                              </div>
                              <div className="text-[11px] text-gray-400 mt-0.5">
                                {item.employee.jobTitle || '-'}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center align-middle">
                              <span
                                data-testid={`skill-assessment-level-${item.employeeId}`}
                                className={`w-7 h-6 rounded-md border text-xs font-bold font-mono inline-flex items-center justify-center ${getSkillLevelBadgeClass(
                                  item.level
                                )}`}
                              >
                                {item.level}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-gray-600 leading-relaxed align-top">
                              <p data-testid={`skill-assessment-note-${item.employeeId}`}>
                                {item.note || 'No notes'}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-right align-middle">
                              <button
                                type="button"
                                data-testid={`skill-assessment-view-${item.employeeId}`}
                                onClick={() => onViewAssessment?.(item)}
                                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                              >
                                <Eye size={12} />
                                <span>View</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 4: 4-Quarter Target vs Actual Trend Line Chart (Week 6 Mục 3) */}
              <SkillTrendLineChart
                year={year}
                quarterlyHistory={quarterlyHistory}
                fallbackTargetLevel={metrics?.targetLevel ?? skill?.targetLevel ?? null}
              />

              {/* Section 5: Quarterly Assessment History (Historical Snapshots) */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-gray-900">
                  Quarterly Assessment History
                </h3>
                <div className="rounded-xl border border-gray-200 overflow-hidden bg-white">
                  <table
                    data-testid="skill-quarterly-history-table"
                    className="min-w-full divide-y divide-gray-200 text-left text-xs"
                  >
                    <thead className="bg-gray-50/90">
                      <tr>
                        <th
                          scope="col"
                          className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider"
                        >
                          PERIOD
                        </th>
                        <th
                          scope="col"
                          className="py-2.5 px-3 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right"
                        >
                          TARGET
                        </th>
                        <th
                          scope="col"
                          className="py-2.5 px-3 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right"
                        >
                          ACTUAL
                        </th>
                        <th
                          scope="col"
                          className="py-2.5 px-3 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-center"
                        >
                          GAP
                        </th>
                        <th
                          scope="col"
                          className="py-2.5 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right"
                        >
                          HEADCOUNT
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {quarterlyHistory.map((item) => {
                        const isCurrentPeriod =
                          item.period.year === year && item.period.quarter === quarter;
                        const periodKey = `${item.period.year}-${item.period.quarter}`;

                        return (
                          <tr
                            key={periodKey}
                            data-testid={`skill-history-row-${periodKey}`}
                            className={isCurrentPeriod ? 'bg-indigo-50/50 font-semibold' : ''}
                          >
                            <td className="py-3 px-4 text-gray-900 flex items-center gap-1.5">
                              <span>
                                {item.period.year} - {item.period.quarter}
                                {isCurrentPeriod ? ' (Current)' : ''}
                              </span>
                              {item.isLocked && (
                                <Lock
                                  size={12}
                                  className="text-amber-600 inline-block"
                                  aria-label="Locked period"
                                />
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-gray-700">
                              {formatSkillLevel(item.targetLevel)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-gray-900">
                              {formatSkillLevel(item.actualLevel)}
                            </td>
                            <td className="py-3 px-3 text-center font-mono">
                              <span
                                className={`inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded text-[11px] font-bold border ${getGapBadgeClass(
                                  item.gap
                                )}`}
                              >
                                {formatSkillGap(item.gap)}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-gray-700">
                              {item.employeeCount}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions matching template */}
        <div className="px-6 py-4 border-t border-gray-200 bg-white flex items-center justify-end gap-3">
          <button
            type="button"
            data-testid="back-to-matrix-button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer shadow-2xs"
          >
            <ArrowUp size={14} />
            <span>Back to Matrix</span>
          </button>
          <button
            type="button"
            data-testid="add-skill-assessment-button"
            disabled={isInactive || isPeriodLocked}
            title={isPeriodLocked ? `${quarter} ${year} is locked.` : undefined}
            onClick={() => skill?.id && onAddAssessment?.(skill.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors shadow-2xs ${isInactive || isPeriodLocked
              ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
              : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
              }`}
          >
            <Plus size={14} />
            <span>Add Assessment for Skill</span>
          </button>
        </div>
      </div>
    </div>
  );
}
