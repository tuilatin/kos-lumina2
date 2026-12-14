import prisma from '../db';
import { config } from '../config';
import { assertLocalEnvironment } from './policy';
import { buildDemoData } from './demoData';
import { DEFAULT_PERMISSIONS } from '../services/defaultPermissions';

async function seed() {
  // Validate the exact database before any write, especially before reset.
  assertLocalEnvironment({ ...process.env, DATABASE_URL: config.database.url });
  const data = buildDemoData(new Date());
  await prisma.$transaction(async tx => {
    if (process.argv.includes('--reset')) {
      // Identifiers come only from PostgreSQL's catalog, quoted by format().
      // This dedicated database is disposable; migrations are preserved.
      await tx.$executeRawUnsafe(`DO $$ DECLARE t record; BEGIN FOR t IN SELECT schemaname, tablename FROM pg_tables WHERE schemaname IN ('lumina', 'analytics') AND tablename <> '_prisma_migrations' LOOP EXECUTE format('TRUNCATE TABLE %I.%I RESTART IDENTITY CASCADE', t.schemaname, t.tablename); END LOOP; END $$;`);
    }
    await tx.squad.createMany({ data: data.squads, skipDuplicates: true });
    await tx.chapter.createMany({ data: data.chapters, skipDuplicates: true });
    await tx.employee.createMany({ data: data.employees, skipDuplicates: true });
    // Repair earlier fixtures without resetting edits or changing an explicit employee type.
    await tx.employee.updateMany({
      where: { id: { in: data.employees.map(employee => employee.id) }, OR: [{ typeName: null }, { typeName: '' }] },
      data: { typeName: 'Full-time' },
    });
    await tx.client.createMany({ data: data.clients, skipDuplicates: true });
    await tx.project.createMany({ data: data.projects, skipDuplicates: true });
    await tx.contract.createMany({ data: data.contracts, skipDuplicates: true });
    await tx.payment.createMany({ data: data.payments, skipDuplicates: true });
    await tx.budget.createMany({ data: data.budgets, skipDuplicates: true });
    await tx.allocation.createMany({ data: data.allocations, skipDuplicates: true });
    await tx.allocClaim.createMany({ data: data.claims, skipDuplicates: true });
    await tx.milestone.createMany({ data: data.milestones, skipDuplicates: true });
    await tx.raidItem.createMany({ data: data.raidItems, skipDuplicates: true });
    await tx.actionItem.createMany({ data: data.actions, skipDuplicates: true });
    await tx.logwork.createMany({ data: data.logwork, skipDuplicates: true });
    await tx.expense.createMany({ data: data.expenses, skipDuplicates: true });
    await tx.pnlReport.createMany({ data: data.pnlReports, skipDuplicates: true });
    await tx.weeklyReport.createMany({ data: data.weeklyReports, skipDuplicates: true });
    // Repair only the old placeholder labels; preserve real reports and user edits.
    await tx.weeklyReport.updateMany({ where: { id: 'DEMO-WEEKLY', weekReport: 'DEMO-WEEK' }, data: { weekReport: data.weeklyReports[0]!.weekReport } });
    await tx.pnlReport.updateMany({ where: { id: 'DEMO-PNL', weekReport: 'DEMO-WEEK' }, data: { weekReport: data.pnlReports[0]!.weekReport } });
    await tx.dimOpportunity.createMany({ data: data.opportunities, skipDuplicates: true });
    await tx.factCashFlow.createMany({ data: data.cashFlow, skipDuplicates: true });
    await tx.capabilityFramework.createMany({ data: data.capabilityFrameworks, skipDuplicates: true });
    await tx.capabilityGroup.createMany({ data: data.capabilityGroups, skipDuplicates: true });
    await tx.employeeCapabilityGroup.createMany({ data: data.employeeCapabilityGroups, skipDuplicates: true });
    await tx.skill.createMany({ data: data.skills, skipDuplicates: true });
    await tx.skillAssessment.createMany({ data: data.skillAssessments, skipDuplicates: true });
    await tx.skillPeriodLock.createMany({ data: data.skillPeriodLocks, skipDuplicates: true });
    await tx.skillAuditLog.createMany({ data: data.skillAuditLogs, skipDuplicates: true });
    const marker = await tx.config.findUnique({ where: { key: 'rbac_defaults_initialized' } });
    if (!marker && await tx.webPermission.count() === 0) await tx.webPermission.createMany({ data: DEFAULT_PERMISSIONS });
    await tx.config.upsert({ where: { key: 'rbac_defaults_initialized' }, create: { key: 'rbac_defaults_initialized', value: true }, update: {} });
    await tx.config.upsert({ where: { key: 'PROJECT_WRITEBACK_MODE' }, create: { key: 'PROJECT_WRITEBACK_MODE', value: 'db_only' }, update: { value: 'db_only' } });
  }, { timeout: 30000 });
  console.log('Synthetic local data ready. Demo roles: admin, pmo, pm, employee.');
}
seed().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
