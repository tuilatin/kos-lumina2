export function getWeeklyStatus(report) {
  return report?.allocationStatus || report?.allocStatus || 'N/A';
}

export function getPnlMetric(pnl, metric) {
  if (!pnl) return null;
  const map = {
    revenue: pnl.totalRevenueMd ?? pnl.revenueMd,
    cost: pnl.totalPlanCostMd ?? pnl.costMd,
    profit: pnl.grossProfitMd ?? pnl.profitMd,
    marginPct: pnl.profitMarginPct,
  };
  const num = Number(map[metric]);
  return Number.isFinite(num) ? num : null;
}

export function getPnlProgress(pnl) {
  const value = pnl?.pctCompleted ?? pnl?.completionPct;
  const num = Number(value);
  return Number.isFinite(num) ? Math.min(Math.max(num, 0), 100) : 0;
}

export function isPnlMetricMissing(pnl, metric) {
  return getPnlMetric(pnl, metric) == null;
}

export function getProjectDescriptionText(description) {
  if (!description) return '';
  const parts = [description.objective, description.solution, description.opportunity]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
  return parts.join('\n\n');
}
