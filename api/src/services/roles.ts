// API guards use the historical short names. DB/UI names are accepted at every
// session boundary so existing Sheets imports and permission matrices still work.
export function normalizeRole(role: string | null | undefined): string {
  if (role === 'Project Manager') return 'PM';
  if (!role || role === 'Employee') return 'Member';
  return role;
}

export function roleAliases(role: string | null | undefined): string[] {
  const normalized = normalizeRole(role);
  if (normalized === 'PM') return ['PM', 'Project Manager'];
  if (normalized === 'Member') return ['Member', 'Employee'];
  return [normalized];
}

export function displayRole(role: string | null | undefined): string {
  const normalized = normalizeRole(role);
  if (normalized === 'PM') return 'Project Manager';
  if (normalized === 'Member') return 'Employee';
  return normalized;
}

export const MANAGED_ROLES = ['Admin', 'PMO', 'Project Manager', 'Account Manager', 'Squad Lead', 'Chapter Lead', 'Employee'];
