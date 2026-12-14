import { render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import MyAllocations from './MyAllocations';

const get = vi.fn();
const user = { id: 'emp-1', fullName: 'Release Tester', role: 'Member' };

vi.mock('../lib/api', () => ({
  default: { get: (...args: unknown[]) => get(...args) },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user }),
}));

describe('MyAllocations data isolation', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it.each([['LUMINA', '0.5%'], ['SHEETS', '50%']])('renders %s claim percentages without changing legacy allocation formatting', async (source, expected) => {
    get.mockResolvedValue({ data: { employee: { id: 'emp-1' }, activeAllocations: [], pastAllocations: [],
      claims: [{ id: 'C1', employeeId: 'emp-1', projectId: 'P1', projectName: 'Claim Project', source, status: 'Pending', claimWorkload: '0.5' }] } });
    render(<MyAllocations />);
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it('loads only the scoped endpoint and renders its allocation', async () => {
    get.mockResolvedValue({
      data: {
        employee: { id: 'emp-1', fullName: 'Release Tester', level: 'L3' },
        summary: { activeCount: 1, pastCount: 0, pendingCount: 0, rejectedCount: 0, totalPlanMd: 20, totalSpentMd: 5, totalRemainMd: 15 },
        activeAllocations: [{ id: 'a-1', projectId: 'p-1', role: 'Developer', workload: 100, planMd: 20, spentMd: 5, remainMd: 15, endDate: '2099-01-01', project: { id: 'p-1', name: 'Release Project', status: 'ACTIVE' }, claim: null }],
        pastAllocations: [],
        pendingRequests: [],
        claims: [],
      },
    });

    render(<MyAllocations />);

    await screen.findByText('Release Project');
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/api/my-allocations');
    expect(get).not.toHaveBeenCalledWith('/api/allocations');
    expect(get).not.toHaveBeenCalledWith('/api/allocations/claims');
    await waitFor(() => expect(screen.queryByText(/loading your allocations/i)).not.toBeInTheDocument());
  });
});
