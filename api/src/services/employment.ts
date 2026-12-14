/** Match the inactive-recipient policy used by notification delivery. */
export function isEmploymentEnded(employee: { endDate?: Date | null }, now = new Date()): boolean {
  return employee.endDate != null && employee.endDate <= now;
}
