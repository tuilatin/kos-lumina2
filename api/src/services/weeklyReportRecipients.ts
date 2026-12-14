type RecipientRole = 'Project Manager' | 'Delivery Manager' | 'Account Manager';

type RecipientInput = {
  role: RecipientRole;
  email?: string | null;
};

export type WeeklyReportRecipients = {
  cc: string[];
  missingCcRoles: RecipientRole[];
  dedupedCount: number;
};

export function resolveWeeklyReportRecipients(inputs: RecipientInput[]): WeeklyReportRecipients {
  const seen = new Set<string>();
  const cc: string[] = [];
  const missingCcRoles: RecipientRole[] = [];
  let duplicateCount = 0;

  for (const input of inputs) {
    const normalized = String(input.email || '').trim().toLowerCase();
    if (!normalized) {
      missingCcRoles.push(input.role);
      continue;
    }
    if (seen.has(normalized)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(normalized);
    cc.push(normalized);
  }

  return {
    cc,
    missingCcRoles,
    dedupedCount: duplicateCount,
  };
}
