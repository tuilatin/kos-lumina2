import { useState, useEffect, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../lib/api';
import type {
  CapabilityGroupSummary,
  Skill,
  SkillDashboardResponse,
  SkillDetailResponse,
  SkillQuarter,
} from '../types/skillDashboard';
import { getDefaultQuarter, getDefaultYear } from './SkillDashboard';
import CapabilityGroupDetailSection from '../components/skill-dashboard/CapabilityGroupDetailSection';
import AssessmentFormModal, { type AssessmentEmployee } from '../components/skill-dashboard/AssessmentFormModal';

const VALID_QUARTERS: SkillQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

interface GroupDetailLocationState {
  selectedGroup?: CapabilityGroupSummary | null;
  isPeriodLocked?: boolean;
}

export default function CapabilityGroupDetailPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as GroupDetailLocationState | null) ?? null;

  const yearParam = Number(searchParams.get('year'));
  const quarterParam = searchParams.get('quarter') as SkillQuarter | null;

  const year = Number.isInteger(yearParam) && yearParam >= 1 && yearParam <= 9999
    ? yearParam
    : getDefaultYear();
  const quarter: SkillQuarter = quarterParam && VALID_QUARTERS.includes(quarterParam)
    ? quarterParam
    : getDefaultQuarter();

  const [isPeriodLocked, setIsPeriodLocked] = useState<boolean>(
    Boolean(locationState?.isPeriodLocked),
  );
  const [groups, setGroups] = useState<CapabilityGroupSummary[]>(
    locationState?.selectedGroup ? [locationState.selectedGroup] : [],
  );
  const [isAssessmentModalOpen, setIsAssessmentModalOpen] = useState<boolean>(false);
  const [assessmentModalMode, setAssessmentModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [viewingAssessment, setViewingAssessment] = useState<
    SkillDetailResponse['assessments'][number] | null
  >(null);
  const [assessmentLaunch, setAssessmentLaunch] = useState<{ groupId: string; skillId: string }>({
    groupId: groupId ?? '',
    skillId: '',
  });
  const [assessmentSkills, setAssessmentSkills] = useState<Skill[]>([]);
  const [assessmentEmployees, setAssessmentEmployees] = useState<AssessmentEmployee[]>([]);
  const [refreshKey, setRefreshKey] = useState<number>(0);

  useEffect(() => {
    let isActive = true;
    const syncPeriodState = async () => {
      try {
        const res = await api.get<SkillDashboardResponse>('/api/skill-dashboard', {
          params: { year, quarter },
        });
        if (!isActive) return;
        setIsPeriodLocked(Boolean(res.data.periodLock?.isLocked));
        if (Array.isArray(res.data.groups)) {
          setGroups(res.data.groups);
        }
      } catch {
        // Keep existing state if overview lookup fails
      }
    };
    void syncPeriodState();
    return () => {
      isActive = false;
    };
  }, [year, quarter]);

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
        // Keep existing lookup state if API is unavailable
      }
    };

    void loadAssessmentLookups();
    return () => {
      isActive = false;
    };
  }, [isAssessmentModalOpen]);

  const handleBack = useCallback(() => {
    navigate(`/skill-dashboard?year=${year}&quarter=${quarter}`);
  }, [navigate, year, quarter]);

  const openAssessmentForm = useCallback((targetGroupId = '', skillId = '') => {
    setAssessmentModalMode('create');
    setViewingAssessment(null);
    setAssessmentLaunch({ groupId: targetGroupId, skillId });
    setIsAssessmentModalOpen(true);
  }, []);

  const openAssessmentDetail = useCallback(
    (targetGroupId: string, assessment: SkillDetailResponse['assessments'][number]) => {
      setAssessmentModalMode('view');
      setViewingAssessment(assessment);
      setAssessmentLaunch({ groupId: targetGroupId, skillId: assessment.skillId });
      setIsAssessmentModalOpen(true);
    },
    [],
  );

  if (!groupId) {
    return null;
  }

  const selectedGroup =
    groups.find((g) => g.id === groupId) ?? locationState?.selectedGroup ?? null;

  return (
    <div data-testid="capability-group-detail-page" className="space-y-4 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <button
          type="button"
          data-testid="back-to-skill-dashboard-button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-indigo-600 transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Skill Dashboard</span>
        </button>
      </div>

      <CapabilityGroupDetailSection
        key={`${groupId}-${year}-${quarter}-${refreshKey}`}
        groupId={groupId}
        selectedGroup={selectedGroup}
        year={year}
        quarter={quarter}
        onClose={handleBack}
        isPeriodLocked={isPeriodLocked}
        onEditGroup={(target) => {
          const returnTo = `/skill-dashboard/groups/${groupId}?year=${year}&quarter=${quarter}`;
          navigate(
            `/skill-dashboard/framework?editGroupId=${target.id}&year=${year}&quarter=${quarter}&returnTo=${encodeURIComponent(returnTo)}`,
          );
        }}
        onAssessMember={(id) => openAssessmentForm(id)}
        onAddAssessmentForSkill={(id, skillId) => openAssessmentForm(id, skillId)}
        onViewAssessment={openAssessmentDetail}
      />

      <AssessmentFormModal
        isOpen={isAssessmentModalOpen}
        onClose={() => {
          setIsAssessmentModalOpen(false);
          setViewingAssessment(null);
        }}
        onSuccess={() => {
          setIsAssessmentModalOpen(false);
          setViewingAssessment(null);
          setRefreshKey((prev) => prev + 1);
        }}
        mode={assessmentModalMode}
        assessment={viewingAssessment}
        groups={groups}
        skills={assessmentSkills}
        employees={assessmentEmployees}
        isLocked={isPeriodLocked}
        initialYear={year}
        initialQuarter={quarter}
        initialGroupId={assessmentLaunch.groupId}
        initialSkillId={assessmentLaunch.skillId}
        restrictEmployeesToInitialGroup={true}
      />
    </div>
  );
}
