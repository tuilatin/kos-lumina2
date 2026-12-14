import { isoWeekLabel } from '../services/weeklyReportKeys';
import { DEMO_IDENTITIES } from './identities';
import { buildSkillDashboardDemoData } from './skillDashboardDemoData';
export function buildDemoData(now: Date) {
  const date = (offset: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
  const skillDashboard = buildSkillDashboardDemoData(now);
  return {
    squads: [{ id: 'DEMO-SQUAD-A', name: 'Demo Aurora' }, { id: 'DEMO-SQUAD-B', name: 'Demo Orbit' }],
    chapters: [{ id: 'DEMO-CHAPTER', name: 'Demo Engineering' }],
    employees: [
      ...Object.values(DEMO_IDENTITIES).map(employee => ({ ...employee, squadId: 'DEMO-SQUAD-A', chapterId: 'DEMO-CHAPTER', jobTitle: employee.role, department: 'Demo Delivery', typeName: 'Full-time', startDate: date(-90), endDate: null, seniority: 1 })),
      ...skillDashboard.extraEmployees,
    ],
    clients: [{ id: 'DEMO-CLIENT-A', name: 'Fictional Acme', country: 'Demo' }, { id: 'DEMO-CLIENT-B', name: 'Fictional Northstar', country: 'Demo' }],
    projects: [
      { id: 'DEMO-PROJECT-A', name: 'Demo Customer Portal', clientId: 'DEMO-CLIENT-A', squadId: 'DEMO-SQUAD-A', pmId: 'DEMO-PM', createdById: 'DEMO-ADMIN', startDate: date(-30), endDate: date(60), status: 'DELIVERING', type: 'Fixed Price', reportType: 'Weekly', saleMd: 120, allocMd: 80, totalCostMd: 65 },
      { id: 'DEMO-PROJECT-B', name: 'Demo Inventory App', clientId: 'DEMO-CLIENT-B', squadId: 'DEMO-SQUAD-B', pmId: 'DEMO-PM', createdById: 'DEMO-ADMIN', startDate: date(-14), endDate: date(90), status: 'DELIVERING', type: 'T&M', reportType: 'Weekly', saleMd: 100, allocMd: 60, totalCostMd: 50 },
    ],
    contracts: [{ id: 'DEMO-CONTRACT', clientId: 'DEMO-CLIENT-A', projectId: 'DEMO-PROJECT-A', salesMd: 120 }],
    payments: [{ id: 900001, contractId: 'DEMO-CONTRACT', projectId: 'DEMO-PROJECT-A', clientName: 'Fictional Acme', paymentName: 'Demo kickoff', paymentStatus: 'Paid', salesMd: 30, invoiceDate: date(-15), paymentDate: date(-7) }],
    budgets: [{ id: 'DEMO-BUDGET', projectId: 'DEMO-PROJECT-A', requestById: 'DEMO-PM', requestToId: 'DEMO-PMO', approvedById: 'DEMO-PMO', createdDate: date(-20), requestDate: date(-20), approvedDate: date(-19), status: 'Approved', allocMd: 80, isActive: true, note: 'Synthetic local budget' }],
    allocations: [
      { id: 'DEMO-ALLOC-A', projectId: 'DEMO-PROJECT-A', employeeId: 'DEMO-EMPLOYEE', role: 'Developer', startDate: date(-7), endDate: date(30), workload: 75, seniority: 1, planMd: 20, spentMd: 5, remainMd: 15, bookingStatus: 'Confirmed', budgetRequestId: 'DEMO-BUDGET' },
      { id: 'DEMO-ALLOC-B', projectId: 'DEMO-PROJECT-B', employeeId: 'DEMO-PM', role: 'Project Manager', startDate: date(-7), endDate: date(30), workload: 25, seniority: 1, planMd: 10, spentMd: 2, remainMd: 8, bookingStatus: 'Confirmed' },
    ],
    claims: [{ id: 'DEMO-CLAIM', projectId: 'DEMO-PROJECT-A', employeeId: 'DEMO-EMPLOYEE', requestedById: 'DEMO-PM', assignedReviewerId: 'DEMO-PMO', source: 'LUMINA' as const, planStart: date(-7), planEnd: date(30), planWorkload: 75, claimStart: date(1), claimEnd: date(30), claimWorkload: 100, status: 'Pending', role: 'Developer', note: 'Synthetic workload request' }],
    milestones: [
      { id: 'DEMO-MILESTONE-A', projectId: 'DEMO-PROJECT-A', deliverableName: 'Demo portal prototype', startDate: date(-7), endDate: date(7), deliveryStatus: 'In Progress', acceptanceCriteria: 'Demo users can view their project.', paymentStatus: 'Pending' },
      { id: 'DEMO-MILESTONE-B', projectId: 'DEMO-PROJECT-B', deliverableName: 'Demo inventory review', startDate: date(-14), endDate: date(-1), deliveryStatus: 'Pending', acceptanceCriteria: 'Review demo stock filters.', paymentStatus: 'Pending' },
    ],
    raidItems: [{ id: 'DEMO-RAID', projectId: 'DEMO-PROJECT-A', squadId: 'DEMO-SQUAD-A', ownerId: 'DEMO-PM', raidType: 'Risk', category: 'Delivery', description: 'Synthetic dependency may delay the prototype.', impact: 'High', likelihood: 'Medium', mitigation: 'Review with the demo team.', status: 'OPEN', createdAt: date(-3), targetEndDate: date(5) }],
    actions: [{ id: 'DEMO-ACTION', projectId: 'DEMO-PROJECT-A', picId: 'DEMO-EMPLOYEE', title: 'Review demo acceptance criteria', status: 'Open', priority: 'Medium', createdAt: date(-1) }],
    logwork: [{ id: 'DEMO-LOGWORK', projectId: 'DEMO-PROJECT-A', employeeId: 'DEMO-EMPLOYEE', date: date(-1), effort: 1, seniority: 1, srMd: 1, note: 'Synthetic demo implementation' }],
    expenses: [{ id: 'DEMO-EXPENSE', projectId: 'DEMO-PROJECT-A', squadId: 'DEMO-SQUAD-A', expenseType: 'Software', expenseName: 'Fictional tooling', paymentStatus: 'Paid', amountVnd: 1000000, convertedSrMd: 1, description: 'Invented amount for local' }],
    pnlReports: [{ id: 'DEMO-PNL', projectId: 'DEMO-PROJECT-A', squadId: 'DEMO-SQUAD-A', weekReport: isoWeekLabel(now), submitDate: date(0), totalRevenueMd: 120, totalBudgetMd: 80, totalPlanCostMd: 65, spentCostMd: 20, grossProfitMd: 55, profitMarginPct: 45.83, pctCompleted: 25 }],
    weeklyReports: [{ id: 'DEMO-WEEKLY', projectId: 'DEMO-PROJECT-A', pmId: 'DEMO-PM', weekReport: isoWeekLabel(now), pnlStatus: 'Done', raidStatus: 'Done', allocationStatus: 'Done', milestoneStatus: 'Pending', sentStatus: 'Pending' }],
    opportunities: [{ id: 'DEMO-OPPORTUNITY', crmId: 'DEMO-CRM', name: 'Fictional Mobile App', stage: 'Qualified', value: 10000000, estimatedCost: 7000000, probability: 60, ownerName: 'Demo PMO' }],
    cashFlow: [{ id: 'DEMO-CASHFLOW', erpId: 'DEMO-ERP', type: 'Income', projectCode: 'DEMO-PROJECT-A', amount: 3000000, currency: 'VND', transactionDate: date(-7), description: 'Synthetic payment' }],
    capabilityFrameworks: skillDashboard.frameworks,
    capabilityGroups: skillDashboard.capabilityGroups,
    employeeCapabilityGroups: skillDashboard.employeeCapabilityGroups,
    skills: skillDashboard.skills,
    skillAssessments: skillDashboard.skillAssessments,
    skillPeriodLocks: skillDashboard.skillPeriodLocks,
    skillAuditLogs: skillDashboard.skillAuditLogs,
  };
}
