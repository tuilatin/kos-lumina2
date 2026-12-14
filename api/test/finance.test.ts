/**
 * Finance route schema unit tests.
 * Validates Zod schemas for budget submission and approval/rejection.
 *
 * Full CRUD + DB integration tests tracked as follow-up (see CLAUDE.md).
 */

describe('submitBudgetSchema', () => {
  let submitBudgetSchema: (typeof import('../src/schemas/finance'))['submitBudgetSchema'];

  beforeAll(async () => {
    ({ submitBudgetSchema } = await import('../src/schemas/finance'));
  });

  it('accepts valid minimal input', () => {
    const result = submitBudgetSchema.safeParse({ projectId: 'PRJ-001', requestToId: 'EMP-001' });
    expect(result.success).toBe(true);
  });

  it('accepts full input with allocMd and note', () => {
    const result = submitBudgetSchema.safeParse({
      projectId: 'PRJ-001',
      requestToId: 'EMP-002',
      allocMd: 12.5,
      note: 'Budget for Q3 resource allocation',
    });
    expect(result.success).toBe(true);
  });

  it('accepts allocMd as string-encoded number (legacy frontend)', () => {
    const result = submitBudgetSchema.safeParse({
      projectId: 'PRJ-001',
      requestToId: 'EMP-002',
      allocMd: '12.5',
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing projectId', () => {
    const result = submitBudgetSchema.safeParse({ requestToId: 'EMP-001' });
    expect(result.success).toBe(false);
  });

  it('rejects missing requestToId', () => {
    const result = submitBudgetSchema.safeParse({ projectId: 'PRJ-001' });
    expect(result.success).toBe(false);
  });

  it('rejects projectId longer than 20 chars', () => {
    const result = submitBudgetSchema.safeParse({ projectId: 'X'.repeat(21), requestToId: 'EMP-001' });
    expect(result.success).toBe(false);
  });

  it('rejects note longer than 500 chars', () => {
    const result = submitBudgetSchema.safeParse({
      projectId: 'PRJ-001',
      requestToId: 'EMP-001',
      note: 'A'.repeat(501),
    });
    expect(result.success).toBe(false);
  });
});

describe('approveOrRejectBudgetSchema', () => {
  let approveOrRejectBudgetSchema: (typeof import('../src/schemas/finance'))['approveOrRejectBudgetSchema'];

  beforeAll(async () => {
    ({ approveOrRejectBudgetSchema } = await import('../src/schemas/finance'));
  });

  it('accepts empty body (note is optional)', () => {
    const result = approveOrRejectBudgetSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('accepts body with note', () => {
    const result = approveOrRejectBudgetSchema.safeParse({ note: 'Approved for Q3' });
    expect(result.success).toBe(true);
  });

  it('rejects note longer than 500 chars', () => {
    const result = approveOrRejectBudgetSchema.safeParse({ note: 'B'.repeat(501) });
    expect(result.success).toBe(false);
  });
});

describe('paginationQuerySchema — finance query validation', () => {
  let paginationQuerySchema: (typeof import('../src/schemas/pagination'))['paginationQuerySchema'];

  beforeAll(async () => {
    ({ paginationQuerySchema } = await import('../src/schemas/pagination'));
  });

  it('accepts empty query (no pagination → return full list)', () => {
    const result = paginationQuerySchema.safeParse({});
    expect(result.success).toBe(true);
    expect(result.data).toEqual({});
  });

  it('coerces string page/pageSize to numbers', () => {
    const result = paginationQuerySchema.safeParse({ page: '2', pageSize: '25' });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ page: 2, pageSize: 25 });
  });

  it('rejects page < 1', () => {
    const result = paginationQuerySchema.safeParse({ page: '0' });
    expect(result.success).toBe(false);
  });

  it('rejects pageSize > 500', () => {
    const result = paginationQuerySchema.safeParse({ pageSize: '501' });
    expect(result.success).toBe(false);
  });

  it('rejects non-integer page', () => {
    const result = paginationQuerySchema.safeParse({ page: 'abc' });
    expect(result.success).toBe(false);
  });
});
