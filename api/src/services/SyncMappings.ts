export const SHEET_MAPPINGS = [
  {
    sheet: 'Imp_Opportunity',
    model: 'dimOpportunity',
    idCol: 'Act',
    spreadsheetIdEnv: 'CRM_SHEET_ID', // Tells the sync engine to fetch this specific sheet from CRM_SHEET_ID
    mapping: {
      'Act': 'id',
      '_crmId': 'crmId', // Special case to copy `id` to `crmId` via `syncGeneric` modification
      'Deal Name (CLIENT NAME - PROJECT NAME)': 'name',
      'Status': 'stage',
      '$ (USD)': 'value',
      '% Win': 'probability'
    }
  },
  {
    sheet: 'Project Descriptions',
    model: 'projectDescription',
    idCol: null, // Full replace
    mapping: {
      'Project Id': 'projectId',
      'Opportunity': 'opportunity',
      'Solution': 'solution',
      'Objective': 'objective'
    }
  },
  {
    sheet: 'Contracts',
    model: 'contract',
    idCol: 'Contract ID',
    mapping: {
      'Contract ID': 'id',
      'Client': 'clientId',
      'Project ID': 'projectId',
      'Sales (md)': 'salesMd'
    }
  },
  {
    sheet: 'Payments',
    model: 'payment',
    idCol: null, // Full replace
    mapping: {
      'Contract No': 'contractId',
      'Project ID': 'projectId',
      'Milestone Code': 'milestoneCode',
      'Client': 'clientName',
      'Payment Name': 'paymentName',
      'Payment Type': 'paymentType',
      'Payment Status': 'paymentStatus',
      'Invoice Date': 'invoiceDate',
      'Payment Date': 'paymentDate',
      'Sales (md)': 'salesMd'
    }
  },
  {
    sheet: 'Allocations',
    model: 'allocation',
    idCol: 'Alloc ID',
    mapping: {
      'Alloc ID': 'id',
      'Project ID': 'projectId',
      'Employee ID': 'employeeId',
      'Role': 'role',
      'Start Date': 'startDate',
      'End Date': 'endDate',
      'Workload': 'workload',
      'Seniority': 'seniority',
      'Plan MD': 'planMd',
      'Spent MD': 'spentMd',
      'Remain MD': 'remainMd',
      'Plan Sr MD': 'planSrMd',
      'Booking Status': 'bookingStatus',
      'Is Locked': 'isLocked',
      'Budget Request ID': 'budgetRequestId',
      'Note/Approval Log': 'note' // Maps to note
    }
  },
  {
    sheet: 'Allocations_Claimed',
    model: 'allocClaim',
    idCol: 'Claim ID',
    mapping: {
      'Claim ID': 'id',
      'Project ID': 'projectId',
      'Employee ID': 'employeeId',
      'Plan Start Date': 'planStart',
      'Plan End Date': 'planEnd',
      'Plan Workload': 'planWorkload',
      'Claim Start Date': 'claimStart',
      'Claim End Date': 'claimEnd',
      'Claim Workload': 'claimWorkload',
      'Status': 'status',
      'Role': 'role',
      'Note': 'note',
      'Approve / Reject Note': 'approvalNote',
      'Created At': 'createdAt'
    }
  },
  {
    sheet: 'Milestone Tracker',
    model: 'milestone',
    idCol: 'ID',
    mapping: {
      'ID': 'id',
      'Project ID': 'projectId',
      'Deliverable Name': 'deliverableName',
      'Start Date': 'startDate',
      'End Date': 'endDate',
      'Delivery Status': 'deliveryStatus',
      'Client Acceptance Criteria': 'acceptanceCriteria',
      'Invoice Date': 'invoiceDate',
      'Payment Status': 'paymentStatus',
      'Payment Milestone': 'paymentMilestone'
    }
  },
  {
    sheet: 'RAID Tracker',
    model: 'raidItem',
    idCol: 'ID',
    mapping: {
      'ID': 'id',
      'Squad': 'squadId',
      'Project ID': 'projectId',
      'Phase': 'phase',
      'RAID Type': 'raidType',
      'RAID Category': 'category',
      'RAID Item - Description': 'description',
      'Impact': 'impact',
      'Likelihood': 'likelihood',
      'Next action for Mitigation': 'mitigation',
      'PIC / Owner': 'ownerId',
      'Status': 'status',
      'Create Date': 'createdAt',
      'Start Date': 'startDate',
      'Target End Date': 'targetEndDate',
      'Evidence Link': 'evidenceLink',
      'Last Update': 'lastUpdate'
    }
  },
  {
    sheet: 'PnL Tracker',
    model: 'pnlReport',
    idCol: 'ID',
    mapping: {
      'ID': 'id',
      'Project ID': 'projectId',
      'Squad ID': 'squadId',
      'Week Report': 'weekReport',
      'Submit Date': 'submitDate',
      'Total Revenue (Man-days)': 'totalRevenueMd',
      'Total Budget (Man-days)': 'totalBudgetMd',
      'Total Plan Cost (Man-days)': 'totalPlanCostMd',
      'KD Plan Cost (Man-days)': 'kdPlanCostMd',
      'Non-KD Plan Cost (Man-days)': 'nonKdPlanCostMd',
      'Spent Cost (Man-days)': 'spentCostMd',
      'Remaining Plan Cost (Man-days)': 'remainingPlanCostMd',
      'Gross Profit (Man-days)': 'grossProfitMd',
      'Profit Margin (%)': 'profitMarginPct',
      '% Completed': 'pctCompleted'
    }
  },
  {
    sheet: 'Report Tracker',
    model: 'weeklyReport',
    idCol: 'ID',
    mapping: {
      'ID': 'id',
      'Project ID': 'projectId',
      'Project Manager': 'pmId',
      'Week Report': 'weekReport',
      'PnL Status': 'pnlStatus',
      'RAID Status': 'raidStatus',
      'Allocation Status': 'allocationStatus',
      'Milestone Status': 'milestoneStatus',
      'Sent Status': 'sentStatus',
      'Sent Time': 'sentTime'
    }
  },
  {
    sheet: 'Action Center',
    model: 'actionItem',
    idCol: 'ID',
    mapping: {
      'ID': 'id',
      'Title': 'title',
      'Description': 'description',
      'PIC': 'picId',
      'Target Table': 'targetTable',
      'Target ID': 'targetId',
      'Project ID': 'projectId',
      'Action Type': 'actionType',
      'Priority': 'priority',
      'Status': 'status',
      'Created Date': 'createdAt',
      'Updated Date': 'updatedAt',
      'Note': 'note'
    }
  },
  {
    sheet: 'Project Budgets',
    model: 'budget',
    idCol: 'ID',
    mapping: {
      'ID': 'id',
      'Project ID': 'projectId',
      'Request By': 'requestById',
      'Request To': 'requestToId',
      'Approved By': 'approvedById',
      'Created Date': 'createdDate',
      'Request Date': 'requestDate',
      'Approved Date': 'approvedDate',
      'Status': 'status',
      'Allocation (Md)': 'allocMd',
      'Note': 'note',
      'Is Active': 'isActive'
    }
  },
  {
    sheet: 'BudgetSnapshots',
    model: 'budgetSnapshot',
    idCol: 'Snapshot ID',
    mapping: {
      'Snapshot ID': 'id',
      'Budget Request ID': 'budgetId',
      'Version': 'version',
      'Data': 'data', // Requires JSON parse
      'Created At': 'createdAt',
      'Created By': 'createdById'
    }
  },
  // {
  //   sheet: 'Expense',
  //   model: 'expense',
  //   idCol: 'ID',
  //   mapping: {
  //     'ID': 'id',
  //     'Project ID': 'projectId',
  //     'Squad ID': 'squadId',
  //     'Expense Type': 'expenseType',
  //     'Expense Name': 'expenseName',
  //     'Contract code': 'contractCode',
  //     'Description': 'description',
  //     'Payment Date': 'paymentDate',
  //     'Payment Status': 'paymentStatus',
  //     'Amount (VND)': 'amountVnd',
  //     'Amount (USD)': 'amountUsd',
  //     'USD Rate': 'usdRate',
  //     'Converted SR Md': 'convertedSrMd'
  //   }
  // },
  {
    sheet: 'Logwork',
    model: 'logwork',
    idCol: 'ID',
    mapping: {
      'ID': 'id',
      'Employee': 'employeeId',
      'Project': 'projectId',
      'Date': 'date',
      'Effort': 'effort',
      'Note': 'note',
      'Seniority': 'seniority',
      'Sr MD': 'srMd',
      'Timestamp': 'createdAt'
    }
  }
];

export const parseDateGeneric = (dStr: string) => {
  if (!dStr) return null;
  const parts = dStr.split(/[/-]/);
  if (parts.length === 3) {
    const [d, m, y] = parts;
    if (y && y.length === 4) {
       const dObj = new Date(`${y}-${m}-${d}`);
       if (!isNaN(dObj.getTime())) return dObj;
    }
    if (d && d.length === 4) {
       const dObj = new Date(`${d}-${m}-${y}`);
       if (!isNaN(dObj.getTime())) return dObj;
    }
  }
  const d = new Date(dStr);
  return isNaN(d.getTime()) ? null : d;
};

export const parseDecimal = (v: string) => {
  if (!v) return null;
  const num = parseFloat(v.replace(/,/g, '').replace(/[^0-9.-]/g, ''));
  if (isNaN(num)) return null;
  return num;
};

export const parsePercentage = (v: string) => {
  if (!v) return null;
  const num = parseFloat(v.replace(/,/g, '').replace(/[^0-9.-]/g, ''));
  if (isNaN(num)) return null;
  return num;
};

export const parseBoolean = (v: string) => {
  if (!v) return false;
  const lower = v.toLowerCase();
  return lower === 'true' || lower === 'yes' || lower === '1';
};

export const FULL_REPLACE_THRESHOLDS: Record<string, number> = {
  projectDescription: 0.5,
  payment: 0.5,
};

