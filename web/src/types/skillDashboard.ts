export type SkillDashboardQuarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type SkillQuarter = SkillDashboardQuarter;
export type SkillDashboardStatus = 'ACTIVE' | 'INACTIVE';

export interface SkillDashboardPeriod {
  year: number;
  quarter: SkillDashboardQuarter;
}

export type SkillDashboardQuery = SkillDashboardPeriod;

export interface CapabilityFramework {
  id: string;
  code: string;
  name: string;
  description: string | null;
  version: string | null;
  status: SkillDashboardStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CapabilityGroup {
  id: string;
  frameworkId: string;
  code: string;
  name: string;
  description: string | null;
  targetLevel: number | null;
  status: SkillDashboardStatus;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Skill {
  id: string;
  groupId: string;
  code: string;
  name: string;
  description: string | null;
  targetLevel: number | null;
  status: SkillDashboardStatus;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface SkillAssessment {
  id: string;
  employeeId: string;
  skillId: string;
  year: number;
  quarter: SkillDashboardQuarter;
  level: number;
  note: string | null;
  assessedBy: string;
  assessedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface SkillDashboardMetrics {
  targetLevel: number | null;
  actualLevel: number | null;
  gap: number | null;
  employeeCount: number;
  lastAssessmentAt: string | null;
}

export interface CapabilityGroupSummary extends CapabilityGroup, SkillDashboardMetrics {
  period: SkillDashboardPeriod;
}

export interface SkillDashboardResponse {
  period: SkillDashboardPeriod;
  periodLock?: PeriodLock;
  groups: CapabilityGroupSummary[];
  radar: Array<{
    groupId: string;
    groupName: string;
    targetLevel: number | null;
    actualLevel: number | null;
    gap: number | null;
  }>;
  updatedAt: string | null;
}

export type SkillDashboardOverviewResponse = SkillDashboardResponse;

export interface EmployeeRef {
  id: string;
  fullName: string;
  jobTitle: string | null;
}

export interface SkillMatrixCell {
  skillId: string;
  level: number | null;
  assessmentId?: string | null;
}

export interface EmployeeGroupMembership {
  employeeId: string;
  groupIds: string[];
}

export interface SkillMatrixRow {
  employee: EmployeeRef;
  skills: SkillMatrixCell[];
  averageLevel: number | null;
}

export interface CapabilityGroupDetailResponse {
  period: SkillDashboardPeriod;
  group: CapabilityGroupSummary & {
    activeSkillCount: number;
    inactiveSkillCount?: number;
    lastUpdatedAt?: string | null;
    lastUpdatedBy?: string | null;
    lastUpdatedByRole?: string | null;
  };
  skills: Skill[];
  employees: SkillMatrixRow[];
  levelDistribution?: Array<{
    level: number;
    count: number;
  }>;
}

export interface SkillQuarterlyHistoryItem {
  period: SkillDashboardPeriod;
  targetLevel: number | null;
  actualLevel: number | null;
  gap: number | null;
  employeeCount: number;
  isLocked?: boolean;
}

export interface SkillDetailResponse {
  period: SkillDashboardPeriod;
  skill: Skill;
  group: Pick<CapabilityGroup, 'id' | 'code' | 'name'>;
  metrics: SkillDashboardMetrics & {
    totalGroupEmployees?: number;
  };
  levelDistribution: Array<{
    level: number;
    count: number;
  }>;
  assessments: Array<SkillAssessment & {
    employee: EmployeeRef;
  }>;
  quarterlyHistory?: SkillQuarterlyHistoryItem[];
}

export interface CreateCapabilityFrameworkRequest {
  code: string;
  name: string;
  description?: string | null;
  version?: string | null;
  status?: SkillDashboardStatus;
}

export type UpdateCapabilityFrameworkRequest = Partial<CreateCapabilityFrameworkRequest>;

export interface CreateCapabilityGroupRequest {
  frameworkId: string;
  code: string;
  name: string;
  description?: string | null;
  targetLevel?: number | null;
  status?: SkillDashboardStatus;
  displayOrder?: number;
}

export type UpdateCapabilityGroupRequest = Partial<Omit<CreateCapabilityGroupRequest, 'frameworkId'>>;

export interface CreateSkillRequest {
  groupId: string;
  code: string;
  name: string;
  description?: string | null;
  targetLevel?: number | null;
  status?: SkillDashboardStatus;
  displayOrder?: number;
}

export type UpdateSkillRequest = Partial<Omit<CreateSkillRequest, 'groupId'>>;

export interface CreateSkillAssessmentRequest {
  employeeId: string;
  groupId: string;
  skillId: string;
  year: number;
  quarter: SkillDashboardQuarter;
  level: number;
  note?: string | null;
}

export interface UpdateSkillAssessmentRequest {
  level?: number;
  note?: string | null;
}

export interface PeriodLock {
  year: number;
  quarter: SkillDashboardQuarter;
  isLocked: boolean;
  lockedAt: string | null;
  lockedBy: string | null;
}

export interface ApiValidationIssue {
  path: string;
  message: string;
  code: string;
}

export type SkillAuditEntityType =
  | 'FRAMEWORK'
  | 'GROUP'
  | 'SKILL'
  | 'ASSESSMENT'
  | 'PERIOD_LOCK';

export type SkillAuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'ACTIVATE'
  | 'DEACTIVATE'
  | 'LOCK'
  | 'UNLOCK'
  | string;

export interface SkillAuditLogEntry {
  id: string;
  entityType: SkillAuditEntityType;
  entityId: string;
  action: SkillAuditAction;
  year: number | null;
  quarter: SkillDashboardQuarter | null;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  changedBy: string;
  changedAt: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: ApiValidationIssue[] | Record<string, unknown> | string;
  };
}
