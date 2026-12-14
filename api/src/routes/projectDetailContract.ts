type AnyRecord = Record<string, any>;
const PNL_FORMULA_KEYS = ['totalRevenueMd', 'totalPlanCostMd', 'spentCostMd', 'grossProfitMd', 'profitMarginPct', 'pctCompleted'] as const;

export function mapWeeklyAllocationStatus(report: AnyRecord): string | null {
  return report?.allocationStatus ?? report?.allocStatus ?? null;
}

export function mapPnlCompletionPct(report: AnyRecord): number | null {
  const value = report?.pctCompleted ?? report?.completionPct;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function pickProjectDescription(description?: AnyRecord | null): string | null {
  if (!description) return null;
  const parts = [description.objective, description.solution, description.opportunity]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  if (!parts.length) return null;
  return parts.join('\n\n');
}

export function normalizeProjectDetailForUi(project: AnyRecord): AnyRecord {
  const weeklyReports = (project.weeklyReports || []).map((r: AnyRecord) => {
    const allocationStatus = mapWeeklyAllocationStatus(r);
    return {
      ...r,
      allocationStatus,
      allocStatus: allocationStatus,
    };
  });

  const pnlReports = (project.pnlReports || []).map((p: AnyRecord) => {
    const pctCompleted = mapPnlCompletionPct(p);
    const missingFormulaFields = PNL_FORMULA_KEYS.filter((key) => p?.[key] == null);
    return {
      ...p,
      pctCompleted,
      completionPct: pctCompleted,
      pnlDataQuality: {
        missingFormulaFields,
        hasMissingFormulaData: missingFormulaFields.length > 0,
      },
    };
  });

  return {
    ...project,
    contracts: project.contracts || [],
    weeklyReports,
    pnlReports,
    descriptionText: pickProjectDescription(project.description),
  };
}
