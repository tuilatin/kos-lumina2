import cron from 'node-cron';
import prisma from '../db';
import { sendEmail } from '../services/emailService';
import { config } from '../config';
import { logger } from '../logger';

export function initCronJobs() {
  if (!config.cronEnabled) {
    logger.info('[Cron] Scheduled email jobs disabled on this instance.');
    return;
  }
  // Weekly Digest: Every Monday at 08:00 AM
  cron.schedule('0 8 * * 1', async () => {
    logger.info('[Cron] Running Weekly PMO Digest...');
    try {
      const now = new Date();
      const [pendingClaims, overDueMilestones, openHighRaids, pendingBudgets] = await Promise.all([
        prisma.allocClaim.count({ where: { status: 'Pending' } }),
        prisma.milestone.count({
          where: { endDate: { lt: now }, deliveryStatus: { notIn: ['Completed', 'Delivered'] } }
        }),
        prisma.raidItem.count({
          where: { impact: { in: ['High', 'Critical'] }, status: { in: ['OPEN', 'IN_PROGRESS', 'Open'] } }
        }),
        prisma.budget.count({ where: { status: 'Pending' } }),
      ]);

      await sendEmail({
        to: config.pmoEmail,
        subject: '[Lumina] Weekly PMO Digest',
        templateName: 'Template_WeeklySummary',
        templateData: {
          reportDate: now.toLocaleDateString('en-GB'),
          pendingClaims,
          overDueMilestones,
          openHighRaids,
          pendingBudgets,
          dashboardUrl: config.dashboardUrl,
        }
      });
    } catch (error) {
      logger.error({ err: error }, '[Cron] Failed in Weekly Digest');
    }
  }, { timezone: config.cronTimezone });

  // Daily RAID Escalation check at 09:00 AM
  cron.schedule('0 9 * * *', async () => {
    logger.info('[Cron] Running Daily RAID Escalation...');
    try {
      const escalations = await collectRaidEscalations();
      if (escalations.length === 0) {
        logger.info('[Cron] No RAID items require escalation today.');
        return;
      }

      logger.info({ count: escalations.length }, '[Cron] Escalating RAID items');

      await sendEmail({
        to: config.pmoEmail,
        subject: `[Lumina] ${escalations.length} RAID item(s) need attention`,
        templateName: 'Template_RaidEscalation',
        templateData: {
          reportDate: new Date().toLocaleDateString('en-GB'),
          items: escalations,
          dashboardUrl: config.dashboardUrl,
        },
      });
    } catch (e) {
      logger.error({ err: e }, '[Cron] Failed in Daily RAID escalation');
    }
  }, { timezone: config.cronTimezone });

  logger.info('[Cron] Jobs scheduled.');
}

/**
 * Returns RAID items that match the escalation policy:
 * - Critical impact + open > 1 day (or no createdAt)
 * - High impact + open > 3 days
 * - Any impact + past targetEndDate
 * Each item is annotated with `escalationReason` for the email template.
 */
async function collectRaidEscalations() {
  // Include legacy title-case statuses until DB migration normalises them (see scripts/migrate-raid-status.sql)
  const openStatuses = ['OPEN', 'IN_PROGRESS', 'Open', 'In Progress'];
  const items = await prisma.raidItem.findMany({
    where: {
      status: { in: openStatuses },
      OR: [{ impact: 'Critical' }, { impact: 'High' }, { targetEndDate: { lt: new Date() } }],
    },
    include: {
      project: { select: { id: true, name: true } },
      owner: { select: { id: true, fullName: true, email: true } },
    },
  });

  const now = Date.now();
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  return items
    .map((item: typeof items[number]) => {
      const reasons: string[] = [];
      const ageDays = item.createdAt
        ? Math.floor((now - new Date(item.createdAt).getTime()) / ONE_DAY_MS)
        : null;

      if (item.impact === 'Critical' && (ageDays === null || ageDays >= 1)) {
        reasons.push(`Critical open ${ageDays ?? '?'}d`);
      }
      if (item.impact === 'High' && ageDays !== null && ageDays >= 3) {
        reasons.push(`High open ${ageDays}d`);
      }
      if (item.targetEndDate && new Date(item.targetEndDate).getTime() < now) {
        reasons.push('Past targetEndDate');
      }

      return reasons.length === 0
        ? null
        : Object.assign(item, { escalationReason: reasons.join(' / ') });
    })
    .filter((item) => item !== null);
}
