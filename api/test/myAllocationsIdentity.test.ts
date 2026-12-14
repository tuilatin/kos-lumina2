// ERP behavior is exercised with a mock endpoint; never depend on a developer's env.
jest.mock('../src/config', () => {
  const actual = jest.requireActual('../src/config');
  return { config: { ...actual.config, erp: { ...actual.config.erp, url: 'http://erp.example.test' } } };
});

jest.mock('../src/db', () => ({
  __esModule: true,
  default: {
    employee: { findUnique: jest.fn() },
    allocClaim: { count: jest.fn().mockResolvedValue(0) },
    project: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

jest.mock('axios');

import axios from 'axios';
import prisma from '../src/db';
import { myAllocationsHandler } from '../src/routes/allocations';

const employee = {
  id: 'emp-1',
  fullName: 'Release Tester',
  email: 'tester@example.test',
  jobTitle: null,
  department: null,
  level: null,
  squad: null,
  chapter: null,
  allocations: [],
  allocClaims: [],
};

describe('myAllocationsHandler Lumina identity', () => {
  it('returns source for claim formatting without exposing requester metadata to the employee view', async () => {
    const claim = { id: 'C1', source: 'LUMINA', employeeId: 'emp-1', projectId: null, claimWorkload: 0.5, status: 'Pending', requestedById: 'PRIVATE' };
    (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ ...employee, allocClaims: [claim] });
    const res = { json: jest.fn() } as any; const next = jest.fn();
    await myAllocationsHandler({ user: { sub: 'emp-1', role: 'Member' }, validated: { query: {} }, headers: {} } as any, res, next);
    expect(next).not.toHaveBeenCalled();
    const result = res.json.mock.calls[0][0];
    expect(result.claims[0]).toMatchObject({ source: 'LUMINA', claimWorkload: 0.5 });
    expect(result.pendingRequests[0]).toMatchObject({ source: 'LUMINA' });
    expect(result.claims[0]).not.toHaveProperty('requestedById');
  });
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.allocClaim.count as jest.Mock).mockResolvedValue(0);
    (prisma.project.findMany as jest.Mock).mockResolvedValue([]);
  });

  it('uses req.user.sub and does not call ERP', async () => {
    (prisma.employee.findUnique as jest.Mock).mockResolvedValue(employee);
    const req = { user: { sub: 'emp-1', role: 'Member' }, validated: { query: {} }, headers: {} } as any;
    const res = { json: jest.fn() } as any;
    const next = jest.fn();

    await myAllocationsHandler(req, res, next);

    expect(prisma.employee.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'emp-1' } }));
    expect(axios.get).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ employee: expect.objectContaining({ id: 'emp-1' }) }));
  });

  it('falls back to ERP email when no Lumina user is attached', async () => {
    (axios.get as jest.Mock).mockResolvedValue({ status: 200, data: { message: 'tester@example.test' } });
    (prisma.employee.findUnique as jest.Mock).mockResolvedValue(employee);
    const req = { validated: { query: {} }, headers: { cookie: 'sid=portal' } } as any;
    const res = { json: jest.fn() } as any;
    const next = jest.fn();

    await myAllocationsHandler(req, res, next);

    expect(prisma.employee.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { email: 'tester@example.test' } }));
  });

  it('rejects a former employee authenticated through ERP', async () => {
    (axios.get as jest.Mock).mockResolvedValue({ status: 200, data: { message: 'tester@example.test' } });
    (prisma.employee.findUnique as jest.Mock).mockResolvedValue({ ...employee, endDate: new Date('2020-01-01') });
    const res = { json: jest.fn() } as any; const next = jest.fn();
    await myAllocationsHandler({ headers: { cookie: 'sid=portal' } } as any, res, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
    expect(res.json).not.toHaveBeenCalled();
  });
});
