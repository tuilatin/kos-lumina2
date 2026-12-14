import { bootstrapDatabase } from '../src/services/bootstrapDatabase';

// In-memory DB boundary: run the real bootstrap twice to prove it preserves
// customized permissions and existing employee identities.
function database() {
  const employees: any[] = [];
  const permissions: any[] = [];
  const settings = new Map<string, unknown>();
  const tx = {
    employee: {
      findFirst: jest.fn(async () => employees.find(e => e.role === 'Admin') ?? null),
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const existing = employees.find(e => e.email === where.email);
        if (existing) { Object.assign(existing, update); return existing; }
        employees.push({ ...create });
        return employees[employees.length - 1];
      }),
    },
    webPermission: {
      findMany: jest.fn(async () => permissions.map(p => ({ ...p }))),
      createMany: jest.fn(async ({ data }: any) => { permissions.push(...data); return { count: data.length }; }),
    },
    config: {
      findUnique: jest.fn(async ({ where }: any) => settings.has(where.key) ? { key: where.key, value: settings.get(where.key) } : null),
      upsert: jest.fn(async ({ where, create, update }: any) => {
        settings.set(where.key, settings.has(where.key) ? update.value : create.value);
      }),
    },
  };
  const db = { $transaction: async (run: any) => run(tx) };
  return { db, tx, employees, permissions };
}

it('bootstraps a fresh DB with an Admin and usable permissions, then remains idempotent', async () => {
  const { db, employees, permissions } = database();
  await bootstrapDatabase(db as any, 'admin@example.test', 'example.test');
  expect(employees).toHaveLength(1);
  expect(employees[0]).toMatchObject({ email: 'admin@example.test', role: 'Admin' });
  expect(employees[0].id.length).toBeLessThanOrEqual(20);
  expect(permissions).toContainEqual(expect.objectContaining({ role: 'Admin', resource: '*', action: 'write' }));
  expect(permissions).toContainEqual(expect.objectContaining({ role: 'Project Manager', resource: 'projects', scope: 'own' }));
  expect(permissions).toContainEqual(expect.objectContaining({ role: 'Project Manager', resource: 'projects', action: 'write', scope: 'own' }));
  expect(permissions).toContainEqual(expect.objectContaining({ role: 'Employee', resource: 'my-allocations' }));
  const count = permissions.length;
  await bootstrapDatabase(db as any, 'admin@example.test', 'example.test');
  expect(employees).toHaveLength(1);
  expect(permissions).toHaveLength(count);
});

it('preserves custom role permissions, including legacy role names', async () => {
  const { db, employees, permissions } = database();
  employees.push({ id: 'ADMIN', email: 'owner@example.test', role: 'Admin' });
  const custom = { role: 'PM', resource: 'projects', action: 'read', scope: 'own' };
  permissions.push(custom);
  await bootstrapDatabase(db as any, '', 'example.test');
  expect(permissions.filter(p => ['PM', 'Project Manager'].includes(p.role))).toEqual([custom]);
  expect(permissions).toEqual([custom]);
  expect(employees).toHaveLength(1);
});

it('promotes the configured first Admin without changing an existing employee ID', async () => {
  const { db, employees } = database();
  employees.push({ id: 'SHEET-001', email: 'admin@example.test', fullName: 'Existing', role: 'Member' });
  await bootstrapDatabase(db as any, 'admin@example.test', 'example.test');
  expect(employees[0]).toMatchObject({ id: 'SHEET-001', fullName: 'Existing', role: 'Admin' });
});

it.each(['', 'admin@gmail.com', 'invalid@example.test@evil.test'])('rejects invalid first Admin email %j before any writes', async email => {
  const { db, tx } = database();
  await expect(bootstrapDatabase(db as any, email, 'example.test')).rejects.toThrow(/BOOTSTRAP_ADMIN_EMAIL/);
  expect(tx.employee.upsert).not.toHaveBeenCalled();
  expect(tx.webPermission.createMany).not.toHaveBeenCalled();
});

it('does not promote a second configured address when an Admin already exists', async () => {
  const { db, employees } = database();
  employees.push({ id: 'ADMIN', email: 'owner@example.test', role: 'Admin' });
  await bootstrapDatabase(db as any, 'second@example.test', 'example.test');
  expect(employees).toHaveLength(1);
});

it('does not recreate a completely revoked role or matrix on a subsequent deploy', async () => {
  const { db, permissions } = database();
  await bootstrapDatabase(db as any, 'admin@example.test', 'example.test');
  permissions.splice(0, permissions.length);
  await bootstrapDatabase(db as any, '', 'example.test');
  expect(permissions).toEqual([]);
});
