import { useEffect, useMemo, useState } from 'react';
import api from '../../lib/api';
import SideDrawer from '../common/SideDrawer';
import Modal from '../common/Modal';
import type {
  CapabilityGroup,
  CreateSkillAssessmentRequest,
  EmployeeGroupMembership,
  EmployeeRef,
  Skill,
  SkillAssessment,
  SkillQuarter,
} from '../../types/skillDashboard';
import { SKILL_LEVELS } from '../../utils/skillLevels';

export interface AssessmentFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (assessment: SkillAssessment | undefined) => void;
  onSave?: (values: AssessmentFormValues, mode: 'create' | 'edit') => Promise<void>;
  mode: 'create' | 'edit' | 'view';
  assessment?: (SkillAssessment & { employee?: EmployeeRef }) | null;
  groups: CapabilityGroup[];
  skills: Skill[];
  employees: AssessmentEmployee[];
  isLocked: boolean;
  initialYear?: number;
  initialQuarter?: SkillQuarter;
  initialGroupId?: string;
  initialSkillId?: string;
  restrictEmployeesToInitialGroup?: boolean;
  yearOptions?: number[];
}

export interface AssessmentEmployee extends EmployeeRef {
  endDate?: string | null;
}

export interface AssessmentFormValues {
  year: number;
  quarter: SkillQuarter;
  groupId: string;
  skillId: string;
  employeeId: string;
  level: number;
  note: string;
}

interface AssessmentFormState {
  year: string;
  quarter: SkillQuarter | '';
  groupId: string;
  skillId: string;
  employeeId: string;
  level: number | null;
  note: string;
}

const QUARTERS: SkillQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

function isEmployeeActive(employee: AssessmentEmployee): boolean {
  return !employee.endDate || new Date(employee.endDate) > new Date();
}

function getErrorMessage(error: unknown): string {
  const requestError = error as {
    response?: { data?: { error?: { message?: string } } };
    message?: string;
  };
  return requestError.response?.data?.error?.message || requestError.message || 'Unable to save the assessment.';
}

export default function AssessmentFormModal({
  isOpen,
  onClose,
  onSuccess,
  onSave,
  mode,
  assessment = null,
  groups,
  skills,
  employees,
  isLocked,
  initialYear,
  initialQuarter,
  initialGroupId,
  initialSkillId,
  restrictEmployeesToInitialGroup = false,
  yearOptions = [new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1],
}: AssessmentFormModalProps) {
  const [form, setForm] = useState<AssessmentFormState>({
    year: '',
    quarter: '',
    groupId: '',
    skillId: '',
    employeeId: '',
    level: null,
    note: '',
  });
  const [activeMode, setActiveMode] = useState<'create' | 'edit' | 'view'>(mode);
  const [editConfirmOpen, setEditConfirmOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [groupMemberships, setGroupMemberships] = useState<EmployeeGroupMembership[] | null>(null);
  const [groupMembershipLoading, setGroupMembershipLoading] = useState(false);
  const [groupMembershipError, setGroupMembershipError] = useState<string | null>(null);
  const [assessedSkillIds, setAssessedSkillIds] = useState<Set<string>>(() => new Set());
  const [assessmentsLoading, setAssessmentsLoading] = useState(false);
  const [assessmentsError, setAssessmentsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveMode(mode);
    setEditConfirmOpen(false);
    const assessmentSkill = assessment ? skills.find((skill) => skill.id === assessment.skillId) : undefined;
    const initialSkill = skills.find((skill) => skill.id === initialSkillId);
    const selectedGroupId = assessmentSkill?.groupId
      ?? initialSkill?.groupId
      ?? (groups.some((group) => group.id === initialGroupId) ? initialGroupId : undefined)
      ?? '';
    setForm({
      year: assessment ? String(assessment.year) : initialYear ? String(initialYear) : '',
      quarter: assessment?.quarter ?? initialQuarter ?? '',
      groupId: selectedGroupId,
      skillId: assessment?.skillId ?? (initialSkill?.groupId === selectedGroupId ? initialSkillId ?? '' : ''),
      employeeId: assessment?.employeeId ?? '',
      level: assessment?.level ?? null,
      note: assessment?.note ?? '',
    });
    setValidationError(null);
    setSubmitError(null);
    setConfirmationOpen(false);
    setSaving(false);
    setSaved(false);
  }, [isOpen, mode, assessment, groups, skills, initialYear, initialQuarter, initialGroupId, initialSkillId]);

  useEffect(() => {
    if (!isOpen || activeMode !== 'create') {
      setGroupMemberships(null);
      setGroupMembershipError(null);
      setGroupMembershipLoading(false);
      return;
    }

    let isActive = true;
    setGroupMembershipLoading(true);
    setGroupMembershipError(null);
    void api.get<EmployeeGroupMembership[]>('/api/skill-dashboard/employees/group-memberships')
      .then((response) => {
        if (!Array.isArray(response.data)) {
          throw new Error('Invalid employee group memberships response.');
        }
        if (isActive) setGroupMemberships(response.data);
      })
      .catch((error: unknown) => {
        if (isActive) setGroupMembershipError(getErrorMessage(error));
      })
      .finally(() => {
        if (isActive) setGroupMembershipLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [isOpen, activeMode]);

  useEffect(() => {
    if (
      !isOpen
      || activeMode !== 'create'
      || !form.employeeId
      || !form.year
      || !form.quarter
    ) {
      setAssessedSkillIds(new Set());
      setAssessmentsError(null);
      setAssessmentsLoading(false);
      return;
    }

    let isActive = true;
    setAssessedSkillIds(new Set());
    setAssessmentsError(null);
    setAssessmentsLoading(true);
    void api.get<SkillAssessment[]>('/api/skill-dashboard/assessments', {
      params: {
        year: Number(form.year),
        quarter: form.quarter,
        employeeId: form.employeeId,
      },
    })
      .then((response) => {
        if (!Array.isArray(response.data)) {
          throw new Error('Invalid assessment list response.');
        }
        if (isActive) setAssessedSkillIds(new Set(response.data.map((item) => item.skillId)));
      })
      .catch((error: unknown) => {
        if (isActive) setAssessmentsError(getErrorMessage(error));
      })
      .finally(() => {
        if (isActive) setAssessmentsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [isOpen, activeMode, form.employeeId, form.year, form.quarter]);

  const activeGroups = useMemo(() => groups.filter((group) => group.status === 'ACTIVE'), [groups]);
  const employeeGroupIds = useMemo(
    () => groupMemberships?.find(
      (membership) => membership.employeeId === form.employeeId,
    )?.groupIds ?? [],
    [groupMemberships, form.employeeId],
  );
  const employeeGroups = useMemo(
    () => activeGroups.filter((group) => employeeGroupIds.includes(group.id)),
    [activeGroups, employeeGroupIds],
  );
  const activeSkills = useMemo(
    () => skills.filter((skill) => (
      skill.status === 'ACTIVE'
      && skill.groupId === form.groupId
      && (activeMode !== 'create' || !assessedSkillIds.has(skill.id))
    )),
    [skills, form.groupId, activeMode, assessedSkillIds],
  );
  useEffect(() => {
    if (activeMode !== 'create' || !form.skillId || !assessedSkillIds.has(form.skillId)) return;
    setForm((current) => (
      current.skillId === form.skillId ? { ...current, skillId: '' } : current
    ));
    setValidationError(null);
  }, [activeMode, form.skillId, assessedSkillIds]);
  const activeEmployees = useMemo(() => employees.filter(isEmployeeActive), [employees]);
  const isViewMode = activeMode === 'view';
  const isEditOrView = activeMode === 'edit' || activeMode === 'view';
  const periodReady = Boolean(form.year && form.quarter && !isLocked);
  const formFieldsDisabled = isViewMode || !periodReady || saving;
  const createLookupsReady = !groupMembershipLoading
    && !groupMembershipError
    && !assessmentsLoading
    && !assessmentsError;

  const setField = <K extends keyof AssessmentFormState>(key: K, value: AssessmentFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setValidationError(null);
    setSubmitError(null);
    setSaved(false);
  };

  const validate = (): string | null => {
    if (!form.year || !form.quarter) return 'Assessment year and quarter are required.';
    if (isLocked) return `This assessment period (${form.quarter} ${form.year}) is locked.`;
    if (!form.employeeId) return 'Employee is required.';
    if (groupMembershipLoading || groupMembershipError) {
      return groupMembershipError || 'Wait for employee capability groups to load.';
    }
    if (assessmentsLoading || assessmentsError) {
      return assessmentsError || 'Wait for existing assessments to load.';
    }
    if (!form.groupId) return 'Capability group is required.';
    if (!form.skillId || !activeSkills.some((skill) => skill.id === form.skillId)) {
      return 'An active skill in the selected capability group is required.';
    }
    if (form.level === null || !Number.isInteger(form.level) || form.level < 0 || form.level > 5) {
      return 'Proficiency level must be an integer from 0 to 5.';
    }
    if (form.note.length > 2000) return 'Assessment note must not exceed 2000 characters.';
    return null;
  };

  const requestSave = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const issue = validate();
    if (issue) {
      setValidationError(issue);
      setConfirmationOpen(false);
      return;
    }
    setValidationError(null);
    setSubmitError(null);
    setConfirmationOpen(true);
  };

  const saveAssessment = async () => {
    if (saving) return;
    setSaving(true);
    setSubmitError(null);
    try {
      let savedAssessment: SkillAssessment | undefined;
      if (onSave) {
        await onSave({
          year: Number(form.year),
          quarter: form.quarter as SkillQuarter,
          groupId: form.groupId,
          skillId: form.skillId,
          employeeId: form.employeeId,
          level: form.level as number,
          note: form.note,
        }, activeMode === 'create' ? 'create' : 'edit');
      } else if (activeMode === 'create') {
        const payload: CreateSkillAssessmentRequest = {
          employeeId: form.employeeId,
          groupId: form.groupId,
          skillId: form.skillId,
          year: Number(form.year),
          quarter: form.quarter as SkillQuarter,
          level: form.level as number,
          note: form.note || null,
        };
        const response = await api.post<SkillAssessment>(
          '/api/skill-dashboard/assessments',
          payload,
          { skipErrorToast: true },
        );
        savedAssessment = response.data;
      } else {
        if (!assessment) throw new Error('Assessment details are unavailable.');
        const response = await api.patch<SkillAssessment>(
          `/api/skill-dashboard/assessments/${assessment.id}`,
          { level: form.level, note: form.note || null },
          { skipErrorToast: true },
        );
        savedAssessment = response.data;
      }
      setSaved(true);
      setConfirmationOpen(false);
      onSuccess?.(savedAssessment);
    } catch (error: unknown) {
      setSubmitError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const resolvedEmployeeName =
    assessment?.employee?.fullName ||
    employees.find((employee) => employee.id === form.employeeId)?.fullName ||
    'Employee';
  const resolvedGroupName =
    groups.find((group) => group.id === form.groupId)?.name || 'Capability Group';
  const selectedSkill = skills.find((skill) => skill.id === form.skillId);
  const title =
    activeMode === 'view'
      ? `Skill Assessment: ${resolvedEmployeeName}`
      : activeMode === 'create'
        ? 'Add Skill Assessment'
        : 'Edit Skill Assessment';
  const lockedPeriod = isLocked && form.year && form.quarter;

  const scopedGroupId =
    restrictEmployeesToInitialGroup && activeMode === 'create' && initialGroupId
      ? initialGroupId
      : null;

  const employeeOptions = useMemo(() => {
    if (scopedGroupId) {
      if (!groupMemberships) return [];
      const allowedIds = new Set(
        groupMemberships
          .filter((membership) => membership.groupIds.includes(scopedGroupId))
          .map((membership) => membership.employeeId),
      );
      return activeEmployees.filter((emp) => allowedIds.has(emp.id));
    }
    if (!assessment?.employee) return activeEmployees;
    if (activeEmployees.some((emp) => emp.id === assessment.employee?.id)) return activeEmployees;
    return [assessment.employee, ...activeEmployees];
  }, [activeEmployees, assessment, groupMemberships, scopedGroupId]);

  const groupOptions = useMemo(() => {
    if (activeMode === 'create') return form.employeeId ? employeeGroups : activeGroups;
    if (!form.groupId || activeGroups.some((g) => g.id === form.groupId)) return activeGroups;
    const found = groups.find((g) => g.id === form.groupId);
    return found ? [found, ...activeGroups] : activeGroups;
  }, [activeMode, activeGroups, employeeGroups, groups, form.employeeId, form.groupId]);

  const skillOptions = useMemo(() => {
    if (!form.skillId || activeSkills.some((s) => s.id === form.skillId)) return activeSkills;
    const found = skills.find((s) => s.id === form.skillId);
    return found ? [found, ...activeSkills] : activeSkills;
  }, [activeSkills, skills, form.skillId]);

  return (
    <>
      <SideDrawer isOpen={isOpen} onClose={onClose} title={title} width="w-full sm:w-[600px]">
      <form onSubmit={requestSave} className="space-y-5">
        {saved && (
          <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            Assessment saved successfully
          </p>
        )}
        {submitError && !confirmationOpen && (
          <p data-testid="assessment-submit-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {submitError}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="assessment-year" className="mb-1 block text-sm font-medium text-gray-700">
              Assessment Year *
            </label>
            <select
              id="assessment-year"
              value={form.year}
              disabled={isEditOrView || saving}
              onChange={(event) => setField('year', event.target.value)}
              className={`w-full rounded-md border border-gray-300 bg-white p-2 text-sm disabled:bg-gray-100 ${
                form.year ? 'text-gray-900' : 'text-gray-400'
              }`}
            >
              <option value="" className="text-gray-400">Select year...</option>
              {yearOptions.map((year) => <option key={year} value={year} className="text-gray-900">{year}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="assessment-quarter" className="mb-1 block text-sm font-medium text-gray-700">
              Assessment Quarter *
            </label>
            <select
              id="assessment-quarter"
              value={form.quarter}
              disabled={isEditOrView || saving}
              onChange={(event) => setField('quarter', event.target.value as SkillQuarter | '')}
              className={`w-full rounded-md border border-gray-300 bg-white p-2 text-sm disabled:bg-gray-100 ${
                form.quarter ? 'text-gray-900' : 'text-gray-400'
              }`}
            >
              <option value="" className="text-gray-400">Select quarter...</option>
              {QUARTERS.map((quarter) => <option key={quarter} value={quarter} className="text-gray-900">{quarter}</option>)}
            </select>
          </div>
        </div>

        {lockedPeriod ? (
          <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            This assessment period ({form.quarter} {form.year}) is locked. Creating or editing assessments is disabled.
          </p>
        ) : !form.year || !form.quarter ? (
          <p className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
            Select an assessment year and quarter before choosing an employee, capability group, or skill.
          </p>
        ) : null}

        <fieldset disabled={formFieldsDisabled} className="space-y-4 disabled:opacity-60">
          <div>
            <label htmlFor="assessment-employee" className="mb-1 block text-sm font-medium text-gray-700">
              Employee *
            </label>
            <select
              id="assessment-employee"
              value={form.employeeId}
              onChange={(event) => {
                const employeeId = event.target.value;
                const employeeGroupIds = groupMemberships?.find(
                  (membership) => membership.employeeId === employeeId,
                )?.groupIds ?? [];
                const keepGroup = employeeGroupIds.includes(form.groupId);
                setForm((current) => ({
                  ...current,
                  employeeId,
                  groupId: keepGroup ? current.groupId : '',
                  skillId: keepGroup ? current.skillId : '',
                }));
                setValidationError(null);
                setSubmitError(null);
                setSaved(false);
              }}
              disabled={
                isEditOrView
                || formFieldsDisabled
                || groupMembershipLoading
                || Boolean(groupMembershipError)
              }
              className={`w-full rounded-md border border-gray-300 bg-white p-2 text-sm disabled:bg-gray-100 ${
                form.employeeId ? 'text-gray-900' : 'text-gray-400'
              }`}
            >
              <option value="" className="text-gray-400">
                {scopedGroupId ? 'Select a member in this group...' : 'Select an active employee...'}
              </option>
              {employeeOptions.map((employee) => <option key={employee.id} value={employee.id} className="text-gray-900">{employee.fullName}</option>)}
            </select>
            {scopedGroupId && !groupMembershipLoading && !groupMembershipError && employeeOptions.length === 0 && (
              <p role="status" className="mt-1 text-sm text-amber-800">
                No active employees are assigned to this capability group.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="assessment-group" className="mb-1 block text-sm font-medium text-gray-700">
              Capability Group *
            </label>
            <select
              id="assessment-group"
              value={form.groupId}
              onChange={(event) => {
                setForm((current) => ({ ...current, groupId: event.target.value, skillId: '' }));
                setValidationError(null);
                setSubmitError(null);
                setSaved(false);
              }}
              disabled={
                isEditOrView
                || formFieldsDisabled
                || !form.employeeId
                || groupMembershipLoading
                || Boolean(groupMembershipError)
              }
              className={`w-full rounded-md border border-gray-300 bg-white p-2 text-sm disabled:bg-gray-100 ${
                form.groupId ? 'text-gray-900' : 'text-gray-400'
              }`}
            >
              <option value="" className="text-gray-400">
                {form.employeeId ? 'Select an assigned capability group...' : 'Select an employee first...'}
              </option>
              {groupOptions.map((group) => <option key={group.id} value={group.id} className="text-gray-900">{group.name}</option>)}
            </select>
            {groupMembershipError && (
              <p role="alert" className="mt-1 text-sm text-red-700">
                Unable to load employee capability groups: {groupMembershipError}
              </p>
            )}
            {form.employeeId && !groupMembershipLoading && !groupMembershipError && employeeGroups.length === 0 && (
              <p role="status" className="mt-1 text-sm text-amber-800">
                This employee is not assigned to an active capability group.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="assessment-skill" className="mb-1 block text-sm font-medium text-gray-700">
              Skill in Group *
            </label>
            <select
              id="assessment-skill"
              value={form.skillId}
              onChange={(event) => setField('skillId', event.target.value)}
              disabled={
                isEditOrView
                || formFieldsDisabled
                || !form.groupId
                || assessmentsLoading
                || Boolean(assessmentsError)
              }
              className={`w-full rounded-md border border-gray-300 bg-white p-2 text-sm disabled:bg-gray-100 ${
                form.skillId ? 'text-gray-900' : 'text-gray-400'
              }`}
            >
              <option value="" className="text-gray-400">
                {assessmentsLoading
                  ? 'Loading existing assessments...'
                  : form.groupId ? 'Select an unassessed skill...' : 'Select a capability group first...'}
              </option>
              {skillOptions.map((skill) => <option key={skill.id} value={skill.id} className="text-gray-900">{skill.name}</option>)}
            </select>
            {assessmentsError && (
              <p role="alert" className="mt-1 text-sm text-red-700">
                Unable to check existing assessments: {assessmentsError}
              </p>
            )}
            {form.groupId && !assessmentsLoading && !assessmentsError && activeSkills.length === 0 && (
              <p role="status" className="mt-1 text-sm text-amber-800">
                No unassessed active skills are available in this group for this period.
              </p>
            )}
          </div>

          {isEditOrView && (
            <p className="text-sm text-gray-600">
              {resolvedEmployeeName} · {resolvedGroupName} · {selectedSkill?.name || 'Skill'}
            </p>
          )}

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-gray-700">Proficiency Level (0–5) *</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SKILL_LEVELS.map(({ value, label, textClass }) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`${value} - ${label}`}
                  aria-pressed={form.level === value}
                  disabled={formFieldsDisabled}
                  onClick={() => setField('level', value)}
                  className={`rounded-md border px-2 py-2 text-sm font-bold disabled:cursor-not-allowed ${
                    form.level === value
                      ? `border-indigo-500 bg-gray-50/80 ${textClass} ring-1 ring-indigo-500`
                      : `border-gray-200 bg-gray-50/80 ${textClass} hover:bg-gray-100/80`
                  }`}
                >
                  <span className="block font-bold">{value}</span>
                  <span className="block truncate text-[10px] font-bold">{label}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="assessment-note" className="mb-1 block text-sm font-medium text-gray-700">
              Assessment Note
            </label>
            <textarea
              id="assessment-note"
              value={form.note}
              onChange={(event) => setField('note', event.target.value)}
              disabled={formFieldsDisabled}
              rows={4}
              className="w-full rounded-md border border-gray-300 p-2 text-sm disabled:bg-gray-100"
            />
            <p className={`mt-1 text-right text-xs ${form.note.length > 2000 ? 'text-red-700' : 'text-gray-500'}`}>
              {form.note.length} / 2000
            </p>
          </div>
        </fieldset>

        {validationError && (
          <p data-testid="assessment-validation-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {validationError}
          </p>
        )}

        {isViewMode ? (
          editConfirmOpen ? (
            null
          ) : (
            <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                data-testid="switch-to-edit-assessment-button"
                disabled={isLocked}
                title={isLocked ? `This assessment period (${form.quarter} ${form.year}) is locked.` : undefined}
                onClick={() => setEditConfirmOpen(true)}
                className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                Edit Assessment
              </button>
            </div>
          )
        ) : (
          <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                saving
                || !periodReady
                || (activeMode === 'create' && !createLookupsReady)
              }
              className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Saving...' : activeMode === 'create' ? 'Save Assessment' : 'Update Assessment'}
            </button>
          </div>
        )}
      </form>
      </SideDrawer>
      <Modal
        isOpen={confirmationOpen || editConfirmOpen}
        onClose={() => {
          if (saving) return;
          setConfirmationOpen(false);
          setEditConfirmOpen(false);
        }}
        title={confirmationOpen ? 'Confirm Skill Assessment' : 'Confirm Edit'}
        maxWidth="max-w-md"
        footer={confirmationOpen ? (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmationOpen(false)}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveAssessment()}
              className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Confirm Save'}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setEditConfirmOpen(false)}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-edit-assessment-button"
              onClick={() => {
                setEditConfirmOpen(false);
                setActiveMode('edit');
              }}
              className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Confirm Edit
            </button>
          </>
        )}
      >
        {confirmationOpen ? (
          <div className="space-y-3" data-testid="assessment-save-confirmation">
            <p className="text-sm text-gray-700">
              Confirm saving this assessment for {selectedSkill?.name || 'the selected skill'}?
            </p>
            {submitError && (
              <p data-testid="assessment-submit-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {submitError}
              </p>
            )}
          </div>
        ) : (
          <p data-testid="assessment-edit-confirmation" className="text-sm text-gray-700">
            Are you sure you want to edit this skill assessment for {resolvedEmployeeName}?
          </p>
        )}
      </Modal>
    </>
  );
}
