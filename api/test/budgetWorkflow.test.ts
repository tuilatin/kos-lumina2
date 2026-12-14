jest.mock('../src/db', () => ({ __esModule: true, default: {} }));
jest.mock('../src/config', () => ({ config: { appUrl: 'https://lumina.test', push: { enabled: false } } }));
import { createBudgetWorkflow } from '../src/services/budgetWorkflow';

const pm = { sub: 'PM1', role: 'Project Manager' };
const admin = { sub: 'A1', role: 'Admin' };
const approver = { id: 'A1', role: 'PMO', email: 'admin@example.test', endDate: null };
const tx = {
  project: { findUnique: jest.fn() }, employee: { findUnique: jest.fn() },
  budget: { findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn(), findUniqueOrThrow: jest.fn() },
  allocation: { findMany: jest.fn() }, notification: { upsert: jest.fn() }, pushSubscription: { findMany: jest.fn() },
};
const transaction = jest.fn(async (fn: any) => fn(tx));
const workflow = createBudgetWorkflow({ $transaction: transaction } as any);
let budget: any;
beforeEach(() => {
  jest.clearAllMocks();
  budget = { id: 'B1', projectId: 'P1', requestToId: 'A1', requestById: 'PM1', status: 'SUBMITTED', note: 'Original',
    project: { id: 'P1', name: 'Project', pmId: 'PM1' }, requestBy: { id: 'PM1', role: 'PM', email: 'pm@example.test' } };
  tx.project.findUnique.mockResolvedValue(budget.project);
  tx.employee.findUnique.mockImplementation(async ({ where }: any) => where.id === 'A1' ? approver : budget.requestBy);
  tx.budget.create.mockImplementation(async ({ data }: any) => ({ ...budget, ...data }));
  tx.budget.findUnique.mockImplementation(async () => budget);
  tx.budget.findUniqueOrThrow.mockImplementation(async () => budget);
  tx.budget.updateMany.mockImplementation(async ({ data }: any) => { Object.assign(budget, data); return { count: 1 }; });
  tx.allocation.findMany.mockResolvedValue([]); tx.notification.upsert.mockResolvedValue({ id: 'N1' });
});
it('creates the budget and inbox/email inside the same transaction with the session identity', async () => {
  await workflow.submitBudget(pm, { projectId: 'P1', requestToId: 'A1', allocMd: 0 });
  expect(transaction).toHaveBeenCalledTimes(1);
  expect(tx.budget.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ requestById: 'PM1', status: 'SUBMITTED', allocMd: 0 }) }));
  expect(tx.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ recipientId: 'A1' }) }));
});
it('propagates enqueue failure to the business transaction', async () => {
  tx.notification.upsert.mockRejectedValueOnce(new Error('queue write failed'));
  await expect(workflow.submitBudget(pm, { projectId: 'P1', requestToId: 'A1' })).rejects.toThrow('queue write failed');
});
it('rejects a PM submission to another project before creating any data', async () => {
  budget.project.pmId = 'OTHER';
  await expect(workflow.submitBudget(pm, { projectId: 'P1', requestToId: 'A1' })).rejects.toMatchObject({ statusCode: 403 });
  expect(tx.budget.create).not.toHaveBeenCalled(); expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it.each([null, { ...approver, role: 'Employee' }, { ...approver, endDate: new Date('2020-01-01') }])('rejects an unavailable approver before creating a budget: %p', async employee => {
  tx.employee.findUnique.mockResolvedValue(employee);
  await expect(workflow.submitBudget(pm, { projectId: 'P1', requestToId: 'A1' })).rejects.toMatchObject({ statusCode: employee ? 400 : 404 });
  expect(tx.budget.create).not.toHaveBeenCalled();
});
it.each(['PM', 'Project Manager', 'Employee'])('denies decisions by %s even when the service is called directly', async role => {
  await expect(workflow.decideBudget({ sub: 'PM1', role }, { budgetId: 'B1', decision: 'approved' })).rejects.toMatchObject({ statusCode: 403 });
  expect(tx.budget.updateMany).not.toHaveBeenCalled();
});
it.each(['SUBMITTED', 'PENDING', ' Pending '])('conditionally decides a %s budget and queues the result', async status => {
  budget.status = status;
  await workflow.decideBudget(admin, { budgetId: 'B1', decision: 'approved', note: 'Reviewed' });
  expect(tx.budget.updateMany).toHaveBeenCalledWith({ where: { id: 'B1', status }, data: expect.objectContaining({ status: 'APPROVED', approvedById: 'A1', note: 'Reviewed' }) });
  expect(tx.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ recipientId: 'PM1', type: 'BUDGET_APPROVED' }) }));
});
it.each(['approved', 'rejected'] as const)('replays %s without changing the decision or sending again', async decision => {
  budget.status = decision.toUpperCase(); budget.approvedById = 'ORIGINAL';
  const result = await workflow.decideBudget(admin, { budgetId: 'B1', decision, note: 'Replace note' });
  expect(result).toMatchObject({ approvedById: 'ORIGINAL', note: 'Original' });
  expect(tx.budget.updateMany).not.toHaveBeenCalled(); expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it.each(['REJECTED', 'DRAFT', null])('rejects invalid transitions from %s', async status => {
  budget.status = status;
  await expect(workflow.decideBudget(admin, { budgetId: 'B1', decision: 'approved' })).rejects.toMatchObject({ statusCode: 409 });
  expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it('replays a matching concurrent winner without creating another event', async () => {
  tx.budget.updateMany.mockImplementationOnce(async () => { budget.status = 'APPROVED'; return { count: 0 }; });
  await expect(workflow.decideBudget(admin, { budgetId: 'B1', decision: 'approved' })).resolves.toMatchObject({ status: 'APPROVED' });
  expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it('returns conflict for an opposite concurrent winner', async () => {
  tx.budget.updateMany.mockImplementationOnce(async () => { budget.status = 'REJECTED'; return { count: 0 }; });
  await expect(workflow.decideBudget(admin, { budgetId: 'B1', decision: 'approved' })).rejects.toMatchObject({ statusCode: 409 });
});
it('lets a decision succeed for legacy budgets without a reachable requester', async () => {
  budget.requestById = null; budget.requestBy = null;
  await expect(workflow.decideBudget(admin, { budgetId: 'B1', decision: 'rejected' })).resolves.toMatchObject({ status: 'REJECTED' });
  expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it('rejects missing budgets', async () => {
  tx.budget.findUnique.mockResolvedValueOnce(null);
  await expect(workflow.decideBudget(admin, { budgetId: 'MISSING', decision: 'approved' })).rejects.toMatchObject({ statusCode: 404 });
});
