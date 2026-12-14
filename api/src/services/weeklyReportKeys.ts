import { createHash } from 'crypto';

export const weeklyReportId = (project: string, week: string): string =>
  createHash('sha256').update(JSON.stringify([project, week])).digest('hex').slice(0, 20);

export function isoWeekLabel(date: Date): string {
  const thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const year = thursday.getUTCFullYear();
  const firstDay = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil(((thursday.getTime() - firstDay.getTime()) / 86400000 + 1) / 7);
  return `${year}W${String(week).padStart(2, '0')}`;
}
