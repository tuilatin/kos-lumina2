jest.mock('../src/db', () => ({ __esModule: true, default: {} }));
import { claimEventInput, claimDeliverySkipReason } from '../src/services/claimNotifications';
const db = { allocClaim: { findUnique: jest.fn() }, employee: { findUnique: jest.fn() }, project: { findUnique: jest.fn() } };
let claim: any; let employee: any;
const event = (type = 'submitted', recipientId = 'A1') => ({ type: `CLAIM_${type.toUpperCase()}`, eventKey: `claim:C1:${type}:v1`, recipientId });
beforeEach(() => {
  claim = { id: 'C1', source: 'LUMINA', status: 'Pending', projectId: 'P1', assignedReviewerId: 'A1', requestedById: 'PM1' };
  employee = { id: 'A1', role: 'PMO', endDate: null };
  db.allocClaim.findUnique.mockImplementation(async () => claim); db.employee.findUnique.mockImplementation(async () => employee);
  db.project.findUnique.mockResolvedValue({ pmId: 'PM1' });
});
it('builds a private exact-link event with no personal email', () => {
  expect(claimEventInput('CLM-001', 'REQUESTER', 'approved')).toEqual({ recipientIds: ['REQUESTER'], eventKey: 'claim:CLM-001:approved:v1', type: 'CLAIM_APPROVED', title: 'Claim approved', body: 'Claim CLM-001 was approved.', url: '/claims?claimId=CLM-001' });
});
it('permits the selected active reviewer and skips wrong recipient/role/state/source', async () => {
  expect(await claimDeliverySkipReason(db as any, event())).toBeNull();
  expect(await claimDeliverySkipReason(db as any, event('submitted', 'OTHER'))).toBe('CLAIM_RECIPIENT_UNAVAILABLE');
  employee.role = 'Employee'; expect(await claimDeliverySkipReason(db as any, event())).toBe('CLAIM_RECIPIENT_UNAVAILABLE');
  employee.role = 'PMO'; claim.status = 'Approved'; expect(await claimDeliverySkipReason(db as any, event())).toBe('CLAIM_EVENT_OBSOLETE');
  claim.source = 'SHEETS'; expect(await claimDeliverySkipReason(db as any, event())).toBe('CLAIM_UNAVAILABLE');
});
it('rechecks result requester project ownership and expiry', async () => {
  employee = { id: 'PM1', role: 'PM' }; claim.status = 'Approved';
  expect(await claimDeliverySkipReason(db as any, event('approved', 'PM1'))).toBeNull();
  db.project.findUnique.mockResolvedValue({ pmId: 'OTHER' });
  expect(await claimDeliverySkipReason(db as any, event('approved', 'PM1'))).toBe('CLAIM_RECIPIENT_UNAVAILABLE');
  claim.projectId = null; expect(await claimDeliverySkipReason(db as any, event('approved', 'PM1'))).toBeNull();
  employee.endDate = new Date('2020-01-01'); expect(await claimDeliverySkipReason(db as any, event('approved', 'PM1'))).toBe('CLAIM_RECIPIENT_UNAVAILABLE');
});
it('does not hide database failures as permission skips', async () => {
  db.allocClaim.findUnique.mockRejectedValueOnce(new Error('db outage'));
  await expect(claimDeliverySkipReason(db as any, event())).rejects.toThrow('db outage');
});
it('rejects malformed/type-mismatched event keys', async () => {
  expect(await claimDeliverySkipReason(db as any, { ...event(), type: 'CLAIM_REJECTED' })).toBe('CLAIM_EVENT_INVALID');
  expect(await claimDeliverySkipReason(db as any, { ...event(), eventKey: 'invalid' })).toBe('CLAIM_EVENT_INVALID');
});
