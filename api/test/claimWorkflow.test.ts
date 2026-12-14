jest.mock('../src/db', () => ({ __esModule: true, default: {} }));
jest.mock('../src/config', () => ({ config: { push: { enabled: false } } }));
import { createClaimWorkflow } from '../src/services/claimWorkflow';
const pm = { sub: 'PM1', role: 'Project Manager' }; const admin = { sub: 'A1', role: 'Admin' };
const tx = {
  project: { findUnique: jest.fn() }, employee: { findUnique: jest.fn() },
  allocClaim: { findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn(), findUniqueOrThrow: jest.fn() },
  notification: { upsert: jest.fn() }, pushSubscription: { findMany: jest.fn() },
};
const transaction = jest.fn(async (fn: any) => fn(tx));
const workflow = createClaimWorkflow({ $transaction: transaction } as any);
let claim: any; let employees: Record<string, any>;
beforeEach(() => {
  jest.clearAllMocks();
  employees = { PM1: { id: 'PM1', role: 'PM', endDate: null }, A1: { id: 'A1', role: 'PMO', endDate: null }, E1: { id: 'E1', role: 'Employee' } };
  claim = { id: 'C1', projectId: 'P1', employeeId: 'E1', source: 'LUMINA', requestedById: 'PM1', assignedReviewerId: 'A1', status: 'Pending', approvalNote: 'Original' };
  tx.project.findUnique.mockResolvedValue({ id: 'P1', pmId: 'PM1' });
  tx.employee.findUnique.mockImplementation(async ({ where }: any) => employees[where.id] ?? null);
  tx.allocClaim.create.mockImplementation(async ({ data }: any) => (claim = { ...claim, ...data }));
  tx.allocClaim.findUnique.mockImplementation(async () => claim);
  tx.allocClaim.findUniqueOrThrow.mockImplementation(async () => claim);
  tx.allocClaim.updateMany.mockImplementation(async ({ data }: any) => { Object.assign(claim, data); return { count: 1 }; });
  tx.notification.upsert.mockResolvedValue({ id: 'N1' }); tx.pushSubscription.findMany.mockResolvedValue([]);
});
it('atomically creates with session requester, original note, exact percent and assigned recipient', async () => {
  await workflow.createClaim(pm, { employeeId: 'E1', assignedReviewerId: 'A1', projectId: 'P1', claimWorkload: 0.5, note: 'Keep note' });
  expect(tx.allocClaim.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ source: 'LUMINA', requestedById: 'PM1', assignedReviewerId: 'A1', claimWorkload: 0.5, note: 'Keep note', status: 'Pending' }) }));
  expect(tx.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ recipientId: 'A1', type: 'CLAIM_SUBMITTED' }) }));
  expect(transaction).toHaveBeenCalledTimes(1);
});
it('propagates enqueue failure to the business transaction', async () => {
  tx.notification.upsert.mockRejectedValueOnce(new Error('queue failed'));
  await expect(workflow.createClaim(pm, { employeeId: 'E1', assignedReviewerId: 'A1' })).rejects.toThrow('queue failed');
});
it('denies other project and missing project without writes', async () => {
  tx.project.findUnique.mockResolvedValueOnce({ pmId: 'OTHER' });
  await expect(workflow.createClaim(pm, { employeeId: 'E1', assignedReviewerId: 'A1', projectId: 'P1' })).rejects.toMatchObject({ statusCode: 403 });
  tx.project.findUnique.mockResolvedValueOnce(null);
  await expect(workflow.createClaim(pm, { employeeId: 'E1', assignedReviewerId: 'A1', projectId: 'MISSING' })).rejects.toMatchObject({ statusCode: 404 });
  expect(tx.allocClaim.create).not.toHaveBeenCalled();
});
it.each(['PMO', 'Employee'])('denies create by %s', async role => {
  await expect(workflow.createClaim({ sub: 'PM1', role }, { employeeId: 'E1', assignedReviewerId: 'A1' })).rejects.toMatchObject({ statusCode: 403 });
});
it.each([null, { id: 'A1', role: 'Employee' }, { id: 'A1', role: 'PMO', endDate: new Date('2020-01-01') }])('rejects invalid reviewer %p', async reviewer => {
  employees.A1 = reviewer;
  await expect(workflow.createClaim(pm, { employeeId: 'E1', assignedReviewerId: 'A1' })).rejects.toMatchObject({ statusCode: reviewer ? 400 : 404 });
  expect(tx.allocClaim.create).not.toHaveBeenCalled();
});
it.each(['Pending', 'PENDING', ' pending '])('decides %s using raw status CAS and notifies requester rather than resource', async status => {
  claim.status = status;
  await workflow.reviewClaim(admin, { claimId: 'C1', status: 'Approved', approvalNote: 'Accepted' });
  expect(tx.allocClaim.updateMany).toHaveBeenCalledWith({ where: { id: 'C1', status }, data: expect.objectContaining({ status: 'Approved', reviewedById: 'A1', reviewedAt: expect.any(Date), approvalNote: 'Accepted' }) });
  expect(tx.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ recipientId: 'PM1', type: 'CLAIM_APPROVED' }) }));
});
it.each(['Approved', 'APPROVE'])('replays %s without changing note/reviewer or enqueueing', async status => {
  claim.status = status; claim.reviewedById = 'ORIGINAL';
  expect(await workflow.reviewClaim(admin, { claimId: 'C1', status: 'Approved', approvalNote: 'Replace' })).toMatchObject({ reviewedById: 'ORIGINAL', approvalNote: 'Original' });
  expect(tx.allocClaim.updateMany).not.toHaveBeenCalled(); expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it.each(['Rejected', 'Draft', 'Confirmed', null])('rejects transition from %s', async status => {
  claim.status = status;
  await expect(workflow.reviewClaim(admin, { claimId: 'C1', status: 'Approved' })).rejects.toMatchObject({ statusCode: 409 });
});
it('handles same/opposite CAS winners', async () => {
  tx.allocClaim.updateMany.mockImplementationOnce(async () => { claim.status = 'Approved'; return { count: 0 }; });
  expect(await workflow.reviewClaim(admin, { claimId: 'C1', status: 'Approved' })).toMatchObject({ status: 'Approved' });
  expect(tx.notification.upsert).not.toHaveBeenCalled();
  claim.status = 'Pending';
  tx.allocClaim.updateMany.mockImplementationOnce(async () => { claim.status = 'Rejected'; return { count: 0 }; });
  await expect(workflow.reviewClaim(admin, { claimId: 'C1', status: 'Approved' })).rejects.toMatchObject({ statusCode: 409 });
});
it.each(['SHEETS', 'LUMINA'])('does not invent a recipient for legacy/missing requester %s', async source => {
  claim.source = source; claim.requestedById = null;
  await expect(workflow.reviewClaim(admin, { claimId: 'C1', status: 'Rejected' })).resolves.toMatchObject({ status: 'Rejected', source });
  expect(tx.notification.upsert).not.toHaveBeenCalled();
});
it('denies decision by PM and accepts own bench create', async () => {
  await expect(workflow.reviewClaim(pm, { claimId: 'C1', status: 'Approved' })).rejects.toMatchObject({ statusCode: 403 });
  await workflow.createClaim(pm, { employeeId: 'E1', assignedReviewerId: 'A1' });
  expect(tx.allocClaim.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ projectId: null }) }));
});
