/**
 * Regression test for a FK-constraint-violation bug in
 * GoogleSheetsSync.reconcileEmployeeId (api/src/services/GoogleSheetsSync.ts).
 *
 * Real schema (prisma/migrations/20260629071925_init/migration.sql): every FK
 * referencing Employee(id) — Allocation.employeeId, AllocClaim.employeeId,
 * Logwork.employeeId, RaidItem.ownerId, ActionItem.picId, Budget.requestById/
 * approvedById, Project.pmId/amId/dmId, WeeklyReport.pmId — is declared
 * `ON UPDATE CASCADE`, not DEFERRABLE. Postgres checks non-deferrable
 * constraints immediately, per statement.
 *
 * reconcileEmployeeId issues 11 manual `UPDATE <child> SET fk = newId`
 * statements BEFORE renaming Employee.id from oldId to newId. At the moment
 * the first of those runs, no Employee row has id = newId yet, so Postgres
 * would reject it with a foreign key violation and the whole reconcile
 * transaction rolls back — the employee stays on oldId forever and the TOCTOU
 * race this method exists to close is never actually fixed.
 *
 * This fakes just enough of Postgres' FK semantics (immediate check,
 * ON UPDATE CASCADE side effect on rename) to reproduce that failure without
 * a live database.
 */
import { syncService } from '../src/services/GoogleSheetsSync';

function createFkAwareTx(existingEmployeeIds: string[]) {
  const employeeIds = new Set(existingEmployeeIds);
  return {
    $executeRawUnsafe: jest.fn(async (sql: string, newVal: string, oldVal: string) => {
      const isEmployeeRename = /UPDATE lumina\."Employee" SET "id"/.test(sql);
      if (isEmployeeRename) {
        if (!employeeIds.has(oldVal)) return 0;
        employeeIds.delete(oldVal);
        employeeIds.add(newVal);
        return 1;
      }
      // Any other statement sets a column that references Employee(id) —
      // Postgres requires that value to already exist (immediate FK check).
      if (!employeeIds.has(newVal)) {
        throw new Error(
          `insert or update on table violates foreign key constraint - Key (employeeId)=(${newVal}) is not present in table "Employee"`,
        );
      }
      return 0;
    }),
  };
}

describe('GoogleSheetsSync.reconcileEmployeeId — FK ordering against real schema constraints', () => {
  it('migrates an employee onto an id that does not exist yet without violating the Employee FK', async () => {
    // Mirrors both real call sites: oldId is the row's current id, newId (the
    // sheet's canonical EMPLOYEE ID) has no Employee row yet.
    const tx = createFkAwareTx(['OLD1']);

    await (syncService as any).reconcileEmployeeId(tx, 'OLD1', 'NEW1');

    expect(tx.$executeRawUnsafe).toHaveBeenCalled();
  });

  it('is a no-op when oldId === newId', async () => {
    const tx = createFkAwareTx(['SAME1']);

    await (syncService as any).reconcileEmployeeId(tx, 'SAME1', 'SAME1');

    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });
});
