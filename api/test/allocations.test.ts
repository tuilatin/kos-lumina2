/**
 * Allocation + Claim schema unit tests.
 * Spec: lumina-plan.md task #19
 *
 * Full claim workflow (pending → approved → rejected) integration tests need
 * real Prisma; tracked as follow-up.
 */
import {
  createAllocationSchema,
  createClaimSchema,
  reviewClaimSchema,
  updateAllocationSchema,
} from '../src/schemas/allocations';

describe('createAllocationSchema', () => {
  it('accepts minimal valid input', () => {
    const result = createAllocationSchema.safeParse({
      employeeId: 'emp_001',
      projectId: 'PRJ_001',
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing employeeId', () => {
    const result = createAllocationSchema.safeParse({ projectId: 'PRJ_001' });
    expect(result.success).toBe(false);
  });

  it('rejects when planMd is a string instead of number', () => {
    const result = createAllocationSchema.safeParse({
      employeeId: 'emp_001',
      projectId: 'PRJ_001',
      planMd: '10',
    });
    expect(result.success).toBe(false);
  });
});

describe('reviewClaimSchema', () => {
  it('accepts Approved / Rejected decisions', () => {
    for (const status of ['Approved', 'Rejected'] as const) {
      expect(reviewClaimSchema.safeParse({ status }).success).toBe(true);
    }
  });

  it('rejects arbitrary status values', () => {
    expect(reviewClaimSchema.safeParse({ status: 'maybe' }).success).toBe(false);
  });
});

describe('createClaimSchema', () => {
  it('requires employeeId', () => {
    expect(createClaimSchema.safeParse({ projectId: 'PRJ_001' }).success).toBe(false);
  });

  it('projectId is optional (bench claim)', () => {
    expect(createClaimSchema.safeParse({ employeeId: 'emp_001', assignedReviewerId: 'PMO1' }).success).toBe(true);
  });
});

describe('updateAllocationSchema (partial)', () => {
  it('accepts an empty patch', () => {
    expect(updateAllocationSchema.safeParse({}).success).toBe(true);
  });

  it('accepts a single-field patch', () => {
    expect(updateAllocationSchema.safeParse({ spentMd: 5.5 }).success).toBe(true);
  });
});
