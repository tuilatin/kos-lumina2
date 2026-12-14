import { useState, useEffect, useCallback, useMemo } from 'react';
import { useInRouterContext, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, RotateCcw, Inbox, Settings2, LockKeyhole, Plus } from 'lucide-react';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { CapabilityGroupSummary, Skill, SkillQuarter, SkillDashboardResponse } from '../types/skillDashboard';
import Modal from '../components/common/Modal';
import CapabilitySummaryTable from '../components/skill-dashboard/CapabilitySummaryTable';
import SkillRadarChart from '../components/skill-dashboard/SkillRadarChart';
import CapabilityGroupDetailSection from '../components/skill-dashboard/CapabilityGroupDetailSection';
import AssessmentFormModal, { type AssessmentEmployee } from '../components/skill-dashboard/AssessmentFormModal';
import PeriodCompareRadarModal, { type PeriodCompareChartRow } from '../components/skill-dashboard/PeriodCompareRadarModal';

const VALID_QUARTERS: SkillQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

function useSkillDashboardAccess(): { canWrite: boolean; isAdmin: boolean } {
  try {
    const auth = useAuth();
    return {
      canWrite: typeof auth?.can === 'function' ? auth.can('skill-dashboard', 'write') : true,
      isAdmin: auth?.isAdmin ?? true,
    };
  } catch {
    return { canWrite: true, isAdmin: true };
  }
}

export function getDefaultQuarter(date: Date = new Date()): SkillQuarter {
  const month = date.getMonth(); // 0-11
  if (month < 3) return 'Q1';
  if (month < 6) return 'Q2';
  if (month < 9) return 'Q3';
  return 'Q4';
}

export function getDefaultYear(date: Date = new Date()): number {
  return date.getFullYear();
}

interface SkillDashboardInnerProps {
  initialYear?: number;
  initialQuarter?: SkillQuarter;
  onNavigateToGroup?: (
    groupId: string,
    year: number,
    quarter: SkillQuarter,
    selectedGroup: CapabilityGroupSummary | null,
    isPeriodLocked: boolean,
  ) => void;
  onNavigateToFramework?: (year: number, quarter: SkillQuarter) => void;
}

function SkillDashboardInner({
  initialYear,
  initialQuarter,
  onNavigateToGroup,
  onNavigateToFramework,
}: SkillDashboardInnerProps) {
  const currentYear = getDefaultYear();
  const currentQuarter = getDefaultQuarter();

  const [selectedYear, setSelectedYear] = useState<number>(initialYear ?? currentYear);
  const [selectedQuarter, setSelectedQuarter] = useState<SkillQuarter>(initialQuarter ?? currentQuarter);
  const [isCompareMode, setIsCompareMode] = useState(false);
  const [compareQuarters, setCompareQuarters] = useState<SkillQuarter[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareChartData, setCompareChartData] = useState<PeriodCompareChartRow[]>([]);
  const [dashboardData, setDashboardData] = useState<SkillDashboardResponse | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isDetailVisible, setIsDetailVisible] = useState<boolean>(false);
  const [isAssessmentModalOpen, setIsAssessmentModalOpen] = useState<boolean>(false);
  const [assessmentLaunch, setAssessmentLaunch] = useState<{ groupId: string; skillId: string }>({
    groupId: '',
    skillId: '',
  });
  const [periodLockAction, setPeriodLockAction] = useState<'lock' | 'unlock' | null>(null);
  const [periodLockSubmitting, setPeriodLockSubmitting] = useState<boolean>(false);
  const [periodLockError, setPeriodLockError] = useState<string | null>(null);
  const [unlockRequestSent, setUnlockRequestSent] = useState<boolean>(false);
  const [isQuarterLocked, setIsQuarterLocked] = useState<boolean>(false);
  const [assessmentSkills, setAssessmentSkills] = useState<Skill[]>([]);
  const [assessmentEmployees, setAssessmentEmployees] = useState<AssessmentEmployee[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const { canWrite: canWriteSkillDashboard, isAdmin } = useSkillDashboardAccess();

  const handleYearChange = (year: number) => {
    setSelectedYear(year);
    setCompareQuarters([]);
  };

  const handleCompare = async () => {
    const orderedQuarters = VALID_QUARTERS.filter((quarter) => compareQuarters.includes(quarter));
    if (orderedQuarters.length < 2) return;
    setCompareModalOpen(true);
    setCompareLoading(true);
    setCompareError(null);
    setCompareChartData([]);
    try {
      const responses = await Promise.all(orderedQuarters.map((quarter) =>
        api.get<SkillDashboardResponse>('/api/skill-dashboard', { params: { year: selectedYear, quarter } }),
      ));
      const rows = new Map<string, PeriodCompareChartRow>();
      responses.forEach((response, responseIndex) => {
        const quarter = orderedQuarters[responseIndex];
        response.data.radar.forEach((point) => {
          const row = rows.get(point.groupId) ?? { groupId: point.groupId, groupName: point.groupName };
          row[quarter] = point.actualLevel ?? 0;
          row[`${quarter}Raw`] = point.actualLevel;
          rows.set(point.groupId, row);
        });
      });
      setCompareChartData(Array.from(rows.values()));
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { error?: { message?: string } } }; message?: string };
      setCompareError(apiError.response?.data?.error?.message || apiError.message || 'Unable to load comparison data');
    } finally {
      setCompareLoading(false);
    }
  };

  const handleSelectGroup = useCallback(
    (groupId: string) => {
      const targetGroup = dashboardData?.groups?.find((g) => g.id === groupId) ?? null;
      if (onNavigateToGroup) {
        onNavigateToGroup(groupId, selectedYear, selectedQuarter, targetGroup, isQuarterLocked);
        return;
      }
      setSelectedGroupId(groupId);
      setIsDetailVisible(true);
    },
    [dashboardData?.groups, onNavigateToGroup, selectedYear, selectedQuarter, isQuarterLocked],
  );

  const openAssessmentForm = useCallback((groupId = '', skillId = '') => {
    setAssessmentLaunch({ groupId, skillId });
    setIsAssessmentModalOpen(true);
  }, []);

  const fetchDashboard = useCallback(async (year: number, quarter: SkillQuarter, activeCheck?: () => boolean) => {
    setLoading(true);
    setError(null);
    setDashboardData(null);

    try {
      const res = await api.get<SkillDashboardResponse>('/api/skill-dashboard', {
        params: { year, quarter },
      });

      if (activeCheck && !activeCheck()) return;

      setDashboardData(res.data);
      setIsQuarterLocked(Boolean(res.data.periodLock?.isLocked));

      setSelectedGroupId((prevGroupId) => {
        if (!prevGroupId) return res.data.groups?.[0]?.id ?? null;
        const exists = res.data.groups?.some((g) => g.id === prevGroupId);
        return exists ? prevGroupId : (res.data.groups?.[0]?.id ?? null);
      });
    } catch (err: unknown) {
      if (activeCheck && !activeCheck()) return;
      const apiError = err as {
        response?: { status?: number; data?: { error?: { message?: string } } };
        message?: string;
      };
      const errMsg = apiError?.response?.data?.error?.message || apiError?.message || '';
      setError(errMsg || 'Unable to load Skill Dashboard data');
    } finally {
      if (!activeCheck || activeCheck()) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const prevHtmlOverflow = document.documentElement.style.overflowY;
    const prevBodyOverflow = document.body.style.overflowY;
    document.documentElement.style.overflowY = 'hidden';
    document.body.style.overflowY = 'hidden';
    return () => {
      document.documentElement.style.overflowY = prevHtmlOverflow;
      document.body.style.overflowY = prevBodyOverflow;
    };
  }, []);

  useEffect(() => {
    let isActive = true;
    void fetchDashboard(selectedYear, selectedQuarter, () => isActive);
    return () => {
      isActive = false;
    };
  }, [selectedYear, selectedQuarter, fetchDashboard]);

  const yearOptions = [-2, -1, 0, 1, 2].map((offset) => currentYear + offset);

  // Derive hasData from groups according to API contract (docs/skill-dashboard-api-contract.md)
  const hasData = Boolean(dashboardData?.groups && dashboardData.groups.length > 0);

  const activeGroupId = selectedGroupId ?? dashboardData?.groups?.[0]?.id ?? null;

  const selectedGroup = useMemo(() => {
    if (!dashboardData?.groups || !activeGroupId) return null;
    return dashboardData.groups.find((g) => g.id === activeGroupId) ?? dashboardData.groups[0] ?? null;
  }, [dashboardData?.groups, activeGroupId]);

  useEffect(() => {
    if (!isAssessmentModalOpen) return;

    let isActive = true;
    const loadAssessmentLookups = async () => {
      try {
        const [employeesRes, groupsRes] = await Promise.all([
          api.get<AssessmentEmployee[]>('/api/employees'),
          api.get<Array<{ id: string; skills?: Skill[] }>>('/api/skill-dashboard/groups'),
        ]);
        if (!isActive) return;
        setAssessmentEmployees(Array.isArray(employeesRes.data) ? employeesRes.data : []);
        const groupList = Array.isArray(groupsRes.data) ? groupsRes.data : [];
        const allSkills = groupList.flatMap((g) => (Array.isArray(g.skills) ? g.skills : []));
        setAssessmentSkills(allSkills);
      } catch {
        // Keep existing lookup state if API is unavailable; modal handles empty lists cleanly
      }
    };

    void loadAssessmentLookups();
    return () => {
      isActive = false;
    };
  }, [isAssessmentModalOpen]);

  const handleConfirmPeriodLock = async () => {
    if (!periodLockAction) return;
    setPeriodLockSubmitting(true);
    setPeriodLockError(null);
    try {
      if (periodLockAction === 'unlock' && !isAdmin) {
        await api.post(`/api/skill-dashboard/periods/${selectedYear}/${selectedQuarter}/unlock-request`);
        setUnlockRequestSent(true);
        return;
      }
      await api.post(`/api/skill-dashboard/periods/${selectedYear}/${selectedQuarter}/${periodLockAction}`);
      setIsQuarterLocked(periodLockAction === 'lock');
      setPeriodLockAction(null);
      setUnlockRequestSent(false);
      void fetchDashboard(selectedYear, selectedQuarter);
    } catch (err: unknown) {
      const apiError = err as {
        response?: { data?: { error?: { message?: string } } };
        message?: string;
      };
      setPeriodLockError(
        apiError?.response?.data?.error?.message ||
          apiError?.message ||
          `Failed to ${periodLockAction} ${selectedQuarter} ${selectedYear}`,
      );
    } finally {
      setPeriodLockSubmitting(false);
    }
  };

  return (
    <div className="space-y-3 max-w-[1400px]">
      {/* Header */}
      <div className="bg-white rounded-xl border border-gray-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Skill Dashboard</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Competency overview and quarterly skill assessments
          </p>
        </div>

        {canWriteSkillDashboard && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="manage-framework-button"
              onClick={() => onNavigateToFramework?.(selectedYear, selectedQuarter)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors cursor-pointer shadow-2xs"
            >
              <Settings2 size={14} className="text-indigo-600" />
              <span>Manage Framework</span>
            </button>
            <button
              type="button"
              data-testid="add-assessment-button"
              onClick={() => openAssessmentForm()}
              disabled={isQuarterLocked}
              title={isQuarterLocked ? `${selectedQuarter} ${selectedYear} is locked.` : undefined}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer shadow-2xs disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={14} />
              <span>Add Assessment</span>
            </button>
          </div>
        )}
      </div>

      {/* Period Filter, Compare Periods & Period Lock Bar */}
      <div
        data-testid="skill-period-controls"
        className="bg-white rounded-xl border border-gray-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs"
      >
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="skill-year-select" className="text-xs font-semibold text-gray-600">
              Year:
            </label>
            <select
              id="skill-year-select"
              data-testid="skill-year-select"
              value={selectedYear}
              onChange={(e) => handleYearChange(Number(e.target.value))}
              className="h-8 py-0 px-2.5 text-xs font-semibold rounded-md border border-gray-300 bg-white text-gray-700 shadow-2xs focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-gray-600">Quarter:</span>
            <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-0.5 gap-1">
              {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  data-testid={`skill-quarter-${q}`}
                  aria-pressed={isCompareMode ? compareQuarters.includes(q) : selectedQuarter === q}
                  onClick={() => isCompareMode
                    ? setCompareQuarters((selected) => selected.includes(q)
                      ? selected.filter((quarter) => quarter !== q)
                      : selected.length < 4 ? [...selected, q] : selected)
                    : setSelectedQuarter(q)}
                  className={`px-3 py-1 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                    (isCompareMode ? compareQuarters.includes(q) : selectedQuarter === q)
                      ? 'bg-white text-indigo-600 shadow-2xs'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/60'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isCompareMode ? (
              <button
                type="button"
                onClick={() => { setIsCompareMode(true); setCompareQuarters([]); }}
                className="px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer shadow-2xs"
              >
                Compare Periods
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={compareQuarters.length < 2}
                  onClick={() => void handleCompare()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
                >
                  Compare ({compareQuarters.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setIsCompareMode(false); setCompareQuarters([]); }}
                  className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer shadow-2xs"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>

        {canWriteSkillDashboard && (
          <button
            type="button"
            data-testid="lock-quarter-button"
            aria-label={isQuarterLocked ? `Unlock ${selectedQuarter}` : `Lock Quarter ${selectedQuarter}`}
            onClick={() => {
              setPeriodLockError(null);
              setUnlockRequestSent(false);
              setPeriodLockAction(isQuarterLocked ? 'unlock' : 'lock');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer shadow-2xs ${
              isQuarterLocked
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            <LockKeyhole size={14} />
            <span>{isQuarterLocked ? `Unlock ${selectedQuarter}` : `Lock ${selectedQuarter}`}</span>
          </button>
        )}
      </div>

      {/* Main Content Area: Loading, Error, Empty, or Data */}
      {loading && (
        <div data-testid="skill-dashboard-loading" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-4 animate-pulse">
              <div className="h-5 bg-gray-200 rounded w-1/3"></div>
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-10 bg-gray-100 rounded"></div>
                ))}
              </div>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-4 animate-pulse flex flex-col items-center justify-center min-h-[300px]">
              <div className="h-5 bg-gray-200 rounded w-1/4 mb-4"></div>
              <div className="w-48 h-48 rounded-full border-4 border-dashed border-gray-200"></div>
            </div>
          </div>
        </div>
      )}

      {!loading && error && (
        <div
          data-testid="skill-dashboard-error"
          className="bg-red-50/25 rounded-xl border border-red-200 p-10 flex flex-col items-center justify-center text-center"
        >
          <span className="px-3 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase bg-red-50 text-red-700 border border-red-200 mb-3">
            API ERROR STATE
          </span>
          <div className="w-12 h-12 rounded-full bg-red-100/80 flex items-center justify-center text-red-600 mb-3">
            <AlertTriangle className="w-6 h-6 text-red-600" />
          </div>
          <h3 className="text-base font-bold text-red-900 mb-1.5">
            Unable to load Skill Dashboard data
          </h3>
          <p className="text-xs text-gray-500 max-w-sm leading-relaxed mb-4">
            An error occurred while connecting to the server.
            <br />
            Please check your connection or retry.
          </p>
          <span className="sr-only">{error}</span>
          <button
            type="button"
            onClick={() => void fetchDashboard(selectedYear, selectedQuarter)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-red-200 text-red-700 text-xs font-bold hover:bg-red-50 transition-colors cursor-pointer shadow-2xs"
          >
            <RotateCcw size={14} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {!loading && !error && (!dashboardData || !hasData) && (
        <div
          data-testid="skill-dashboard-empty"
          className="bg-white rounded-lg border border-gray-200 p-12 flex flex-col items-center justify-center text-center"
        >
          <Inbox className="w-12 h-12 text-gray-300 mb-3" />
          <h3 className="text-base font-semibold text-gray-800 mb-1">No assessment data available</h3>
          <p className="text-sm text-gray-500">
            No competency assessment data found for {selectedQuarter} {selectedYear}.
          </p>
        </div>
      )}

      {!loading && !error && dashboardData && hasData && !isDetailVisible && (
        <div data-testid="skill-overview-grid" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-xs">
            {/* CapabilitySummaryTable slot */}
            <div data-testid="capability-summary-table-slot" data-selected-group-id={activeGroupId ?? ''}>
              <CapabilitySummaryTable
                groups={dashboardData.groups}
                selectedGroupId={activeGroupId}
                onSelectGroup={handleSelectGroup}
                updatedAt={dashboardData.updatedAt}
              />
            </div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-xs">
            {/* RadarChart slot: radar={dashboardData.radar} */}
            <div data-testid="skill-radar-chart-slot">
              <SkillRadarChart
                radar={dashboardData.radar}
                selectedGroupId={activeGroupId}
                onSelectGroup={setSelectedGroupId}
                year={selectedYear}
                quarter={selectedQuarter}
              />
            </div>
          </div>
        </div>
      )}

      {/* Capability Group Detail Section (SD-24) */}
      {!loading && !error && isDetailVisible && activeGroupId !== null && selectedGroup !== null && (
        <CapabilityGroupDetailSection
          groupId={activeGroupId}
          selectedGroup={selectedGroup}
          year={selectedYear}
          quarter={selectedQuarter}
          onClose={() => setIsDetailVisible(false)}
          isPeriodLocked={isQuarterLocked}
          onAssessMember={(groupId) => openAssessmentForm(groupId)}
          onAddAssessmentForSkill={(groupId, skillId) => openAssessmentForm(groupId, skillId)}
        />
      )}

      {/* Assessment Create / Edit Form Modal */}
      <AssessmentFormModal
        isOpen={isAssessmentModalOpen}
        onClose={() => setIsAssessmentModalOpen(false)}
        onSuccess={() => {
          setIsAssessmentModalOpen(false);
          void fetchDashboard(selectedYear, selectedQuarter);
        }}
        mode="create"
        groups={dashboardData?.groups ?? []}
        skills={assessmentSkills}
        employees={assessmentEmployees}
        isLocked={isQuarterLocked}
        initialYear={selectedYear}
        initialQuarter={selectedQuarter}
        initialGroupId={assessmentLaunch.groupId}
        initialSkillId={assessmentLaunch.skillId}
        restrictEmployeesToInitialGroup={Boolean(assessmentLaunch.groupId)}
      />
      <Modal
        isOpen={periodLockAction !== null}
        onClose={() => {
          if (!periodLockSubmitting) {
            setPeriodLockAction(null);
            setPeriodLockError(null);
            setUnlockRequestSent(false);
          }
        }}
        title={periodLockAction === 'unlock' && !isAdmin
          ? `Unlock request required (${selectedYear} - ${selectedQuarter})`
          : periodLockAction === 'unlock'
          ? `Confirm Quarterly Data Unlock (${selectedYear} - ${selectedQuarter})`
          : `Confirm Quarterly Data Lock (${selectedYear} - ${selectedQuarter})`}
        maxWidth="max-w-xl"
        footer={
          <>
            <button
              type="button"
              disabled={periodLockSubmitting}
              onClick={() => {
                setPeriodLockAction(null);
                setPeriodLockError(null);
                setUnlockRequestSent(false);
              }}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid={periodLockAction === 'unlock' && !isAdmin ? 'request-unlock-quarter' : `confirm-${periodLockAction}-quarter`}
              disabled={periodLockSubmitting || unlockRequestSent}
              onClick={() => void handleConfirmPeriodLock()}
              className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
            >
              {periodLockAction === 'unlock' && !isAdmin
                ? unlockRequestSent ? 'Request Sent' : 'Send Unlock Request'
                : `Confirm ${periodLockAction === 'unlock' ? 'Unlock' : 'Lock'} ${selectedQuarter} ${selectedYear}`}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-gray-700">
          {periodLockError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {periodLockError}
            </div>
          )}
          {periodLockAction === 'unlock' && !isAdmin ? (
            <div className="space-y-2">
              <p>You do not have permission to unlock this period. Only an Admin can unlock it.</p>
              {unlockRequestSent && (
                <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  Your request to unlock {selectedQuarter} {selectedYear} was sent to Admin notifications.
                </p>
              )}
            </div>
          ) : periodLockAction === 'unlock' ? (
            <p>
              Are you sure you want to unlock <strong>{selectedYear} - {selectedQuarter}</strong>?
              Assessments in this period will become editable again.
            </p>
          ) : (
            <>
              <p>When locking the <strong>{selectedYear} - {selectedQuarter}</strong> assessment period:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>Creating or editing any assessment records in {selectedQuarter}/{selectedYear} will be blocked.</li>
                <li>Admins and PMOs can still view the Dashboard, Radar charts, and historical records.</li>
                <li>Only Admins can unlock the period later.</li>
              </ul>
            </>
          )}
        </div>
      </Modal>
      <PeriodCompareRadarModal
        isOpen={compareModalOpen}
        year={selectedYear}
        quarters={VALID_QUARTERS.filter((quarter) => compareQuarters.includes(quarter))}
        chartData={compareChartData}
        loading={compareLoading}
        error={compareError}
        onClose={() => setCompareModalOpen(false)}
        onRetry={() => void handleCompare()}
      />
    </div>
  );
}

function SkillDashboardWithRouter() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const yearParam = Number(searchParams.get('year'));
  const quarterParam = searchParams.get('quarter') as SkillQuarter | null;

  const initialYear =
    Number.isInteger(yearParam) && yearParam >= 1 && yearParam <= 9999 ? yearParam : undefined;
  const initialQuarter =
    quarterParam && VALID_QUARTERS.includes(quarterParam) ? quarterParam : undefined;

  const handleNavigateToGroup = useCallback(
    (
      groupId: string,
      year: number,
      quarter: SkillQuarter,
      selectedGroup: CapabilityGroupSummary | null,
      isPeriodLocked: boolean,
    ) => {
      navigate(`/skill-dashboard/groups/${groupId}?year=${year}&quarter=${quarter}`, {
        state: { selectedGroup, isPeriodLocked },
      });
    },
    [navigate],
  );

  const handleNavigateToFramework = useCallback(
    (year: number, quarter: SkillQuarter) => {
      navigate(`/skill-dashboard/framework?year=${year}&quarter=${quarter}`);
    },
    [navigate],
  );

  return (
    <SkillDashboardInner
      initialYear={initialYear}
      initialQuarter={initialQuarter}
      onNavigateToGroup={handleNavigateToGroup}
      onNavigateToFramework={handleNavigateToFramework}
    />
  );
}

export default function SkillDashboard() {
  const inRouter = useInRouterContext();
  return inRouter ? <SkillDashboardWithRouter /> : <SkillDashboardInner />;
}
