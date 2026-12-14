/**
 * Shared API response types for the Lumina frontend.
 * These mirror the Prisma schema in kos-lumina/api/prisma/schema.prisma.
 *
 * Keep in sync with the API — when the backend schema changes, update these too.
 */

// ─── Shared ──────────────────────────────────────────────────────────────────

export interface SquadRef { id: string; name: string; }
export interface ProjectRef { id: string; name: string; }
export interface EmployeeRef { id: string; fullName: string; }

// ─── Employee ────────────────────────────────────────────────────────────────

export interface Employee {
  id: string;
  fullName: string;
  email: string;
  department?: string | null;
  role?: string | null;
  jobTitle?: string | null;
  typeName?: string | null;
  level?: string | null;
  seniority?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  squad?: SquadRef | null;
  chapter?: { id: string; name: string } | null;
}

// ─── Project ─────────────────────────────────────────────────────────────────

export interface Project {
  id: string;
  name: string;
  status?: string | null;
  type?: string | null;
  subType?: string | null;
  reportType?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  clientId?: string | null;
  squadId?: string | null;
  pmId?: string | null;
  amId?: string | null;
  dmId?: string | null;
  pm?: EmployeeRef | null;
  am?: EmployeeRef | null;
  dm?: EmployeeRef | null;
  client?: { id: string; name: string } | null;
  squad?: SquadRef | null;
  saleMd?: string | number | null;
  allocMd?: string | number | null;
  totalCostMd?: string | number | null;
  expenseMd?: string | number | null;
}

export type ProjectAlloc = Allocation & {
  employee?: (EmployeeRef & { jobTitle?: string | null; level?: string | null }) | null;
};

export interface ProjectDetailData extends Project {
  description?: string | null;
  raidItems?: RaidItem[];
  actionItems?: Action[];
  pnlReports?: PnlReport[];
  weeklyReports?: WeeklyReport[];
  allocations?: ProjectAlloc[];
  milestones?: Milestone[];
  budgets?: Budget[];
  contracts?: Contract[];
  payments?: Payment[];
  pnlDataQuality?: { hasMissingFormulaData?: boolean } | null;
}

// ─── Allocation ───────────────────────────────────────────────────────────────

export interface Allocation {
  id: string;
  projectId: string;
  employeeId: string;
  startDate?: string | null;
  endDate?: string | null;
  workloadPct?: number | null;
  workload?: string | number | null;
  seniority?: string | number | null;
  planMd?: string | number | null;
  spentMd?: string | number | null;
  remainMd?: string | number | null;
  planSrMd?: string | number | null;
  bookingStatus?: string | null;
  isLocked?: boolean;
  note?: string | null;
  role?: string | null;
  project?: (ProjectRef & { status?: string | null }) | null;
  employee?: EmployeeRef | null;
}

export interface AllocClaim {
  id: string;
  source?: 'LUMINA' | 'SHEETS';
  requestedById?: string | null;
  assignedReviewerId?: string | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  projectId?: string | null;
  projectName?: string;
  employeeId: string;
  status: string;
  requestMd?: number | null;
  role?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  note?: string | null;
  approvalNote?: string | null;
  createdAt?: string | null;
  planStart?: string | null;
  planEnd?: string | null;
  claimStart?: string | null;
  claimEnd?: string | null;
  planWorkload?: string | number | null;
  claimWorkload?: string | number | null;
  employee?: (EmployeeRef & { squad?: SquadRef | null }) | null;
}

// ─── RAID ─────────────────────────────────────────────────────────────────────

export type RaidType = 'Risk' | 'Assumption' | 'Issue' | 'Dependency';
export type RaidImpact = 'Low' | 'Medium' | 'High' | 'Critical';
export type RaidStatus = 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'MITIGATED' | 'ACCEPTED';

export interface RaidItem {
  id: string;
  projectId: string;
  raidType: RaidType;
  description: string;
  impact?: RaidImpact | null;
  status?: RaidStatus | string | null;
  ownerId?: string | null;
  mitigation?: string | null;
  category?: string | null;
  likelihood?: string | null;
  targetEndDate?: string | null;
  createdAt?: string | null;
  lastUpdate?: string | null;
  project?: ProjectRef | null;
  squad?: SquadRef | null;
  owner?: EmployeeRef | null;
}

// ─── Action ──────────────────────────────────────────────────────────────────

export interface Action {
  id: string;
  projectId?: string | null;
  title: string;
  description?: string | null;
  status?: string | null;
  priority?: string | null;
  actionType?: string | null;
  picId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  project?: ProjectRef | null;
  pic?: EmployeeRef | null;
}

// ─── Milestone ────────────────────────────────────────────────────────────────

export interface Milestone {
  id: string;
  projectId?: string | null;
  deliverableName: string;
  startDate?: string | null;
  endDate?: string | null;
  deliveryStatus?: string | null;
  acceptanceCriteria?: string | null;
  invoiceDate?: string | null;
  paymentStatus?: string | null;
  paymentMilestone?: string | null;
  project?: ProjectRef | null;
}

// ─── Finance ──────────────────────────────────────────────────────────────────

export interface Budget {
  id: string;
  projectId: string;
  status: string;
  allocMd?: number | null;
  note?: string | null;
  requestById?: string | null;
  requestToId?: string | null;
  approvedById?: string | null;
  requestDate?: string | null;
  approvedDate?: string | null;
  createdDate?: string | null;
  isActive?: boolean | null;
  project?: ProjectRef | null;
  requestBy?: EmployeeRef | null;
  approvedBy?: EmployeeRef | null;
}

export interface Contract {
  id: string;
  projectId?: string | null;
  clientId?: string | null;
  contractValue?: number | null;
  signDate?: string | null;
  status?: string | null;
  salesMd?: string | null;
  project?: (ProjectRef & { status?: string | null }) | null;
  client?: { id: string; name: string } | null;
  payments?: Payment[];
}

export interface Payment {
  id: number | string;
  projectId?: string | null;
  contractId?: string | null;
  milestoneCode?: string | null;
  clientName?: string | null;
  paymentName?: string | null;
  paymentType?: string | null;
  paymentStatus?: string | null;
  invoiceDate?: string | null;
  paymentDate?: string | null;
  receivedDate?: string | null;
  salesMd?: string | null;
  amount?: number | null;
  status?: string | null;
  project?: ProjectRef | null;
  contract?: { id: string } | null;
}

export interface Expense {
  id: string;
  projectId?: string | null;
  squadId?: string | null;
  expenseName?: string | null;
  expenseType?: string | null;
  contractCode?: string | null;
  description?: string | null;
  paymentDate?: string | null;
  paymentStatus?: string | null;
  amountVnd?: string | null;
  amountUsd?: string | null;
  usdRate?: string | null;
  convertedSrMd?: string | null;
  amount?: number | null;
  category?: string | null;
  project?: ProjectRef | null;
  squad?: SquadRef | null;
}

export interface PnlReport {
  id: string;
  projectId?: string | null;
  squadId?: string | null;
  weekReport?: string | null;
  submitDate?: string | null;
  totalRevenueMd?: string | null;
  totalBudgetMd?: string | null;
  totalPlanCostMd?: string | null;
  spentCostMd?: string | null;
  remainingPlanCostMd?: string | null;
  grossProfitMd?: string | null;
  profitMarginPct?: string | null;
  pctCompleted?: string | null;
  project?: (ProjectRef & { status?: string | null }) | null;
  squad?: SquadRef | null;
  pnlDataQuality?: { hasMissingFormulaData?: boolean } | null;
}

// ─── Logwork ─────────────────────────────────────────────────────────────────

export interface Logwork {
  id: string;
  employeeId: string;
  projectId?: string | null;
  date?: string | null;
  effort?: string | number | null;
  seniority?: string | number | null;
  srMd?: string | number | null;
  note?: string | null;
  employee?: EmployeeRef | null;
  project?: ProjectRef | null;
}

// ─── CRM ──────────────────────────────────────────────────────────────────────

export interface CrmOpportunity {
  id: string;
  crmId?: string | null;
  name?: string | null;
  stage?: string | null;
  probability?: number | null;
  value?: string | number | null;
  estimatedCost?: string | number | null;
  ownerName?: string | null;
}

// ─── RBAC ─────────────────────────────────────────────────────────────────────

export interface RbacEmployee {
  id: string;
  fullName: string;
  email?: string | null;
  jobTitle?: string | null;
  role?: string | null;
  squad?: { id: string; name: string } | null;
}

export interface RbacPermission {
  role: string;
  resource: string;
  action: string;
}

// ─── Weekly Report ────────────────────────────────────────────────────────────

export interface WeeklyReport {
  id: string;
  projectId?: string | null;
  pmId?: string | null;
  weekReport?: string | null;
  pnlStatus?: string | null;
  raidStatus?: string | null;
  allocationStatus?: string | null;
  milestoneStatus?: string | null;
  sentStatus?: string | null;
  sentTime?: string | null;
  status?: string | null;
  summary?: string | null;
  remarks?: string | null;
  project?: ProjectRef | null;
  pm?: EmployeeRef | null;
}

// ─── Project Health ───────────────────────────────────────────────────────────

export interface ProjectHealthReport {
  id: string;
  projectId: string;
  project?: (ProjectRef & { status?: string | null }) | null;
  pm?: EmployeeRef | null;
  weekReport?: string | null;
  pnlStatus?: string | null;
  raidStatus?: string | null;
  allocationStatus?: string | null;
  milestoneStatus?: string | null;
  remarks?: string | null;
}
