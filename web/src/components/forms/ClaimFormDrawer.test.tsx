import { beforeEach, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ClaimFormDrawer from './ClaimFormDrawer';
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../../lib/api', () => ({ default: mocks }));
vi.mock('../common/Combobox', () => ({ default: ({ options, onChange, value, placeholder }: { options: Array<{ value: string; label: string }>; onChange: (value: string) => void; value: string; placeholder: string }) =>
  <select aria-label={placeholder} value={value} onChange={e => onChange(e.target.value)}><option value="">Choose</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select> }));
beforeEach(() => {
  vi.clearAllMocks(); mocks.post.mockResolvedValue({});
  mocks.get.mockImplementation(async (url: string) => ({ data: url.includes('projects') ? [{ id: 'P1', name: 'Project' }] : [
    { id: 'E1', fullName: 'Resource', role: 'Employee' }, { id: 'A1', fullName: 'Reviewer', role: 'PMO' },
    { id: 'PM1', fullName: 'PM', role: 'Project Manager' }, { id: 'OLD', fullName: 'Inactive', role: 'Admin', endDate: '2020-01-01' },
  ] }));
});
it('supports a bench claim with exact fractional percentage and an active selected reviewer', async () => {
  const success = vi.fn(); const close = vi.fn();
  const { container } = render(<ClaimFormDrawer isOpen onClose={close} onSuccess={success} />);
  await screen.findByRole('option', { name: 'Resource' });
  const reviewers = screen.getByRole('combobox', { name: /reviewers/i });
  expect(reviewers).not.toHaveTextContent('Inactive'); expect(reviewers).not.toHaveTextContent('Resource');
  fireEvent.change(reviewers, { target: { value: 'A1' } });
  fireEvent.change(screen.getByRole('combobox', { name: /employees/i }), { target: { value: 'E1' } });
  for (const [name, value] of [['claimStart', '2026-10-20'], ['claimEnd', '2026-10-21'], ['claimWorkload', '0.5'], ['note', 'Unchanged note']]) {
    fireEvent.change(container.querySelector(`[name="${name}"]`)!, { target: { value } });
  }
  let resolvePost: (value: unknown) => void = () => {};
  mocks.post.mockImplementationOnce(() => new Promise(resolve => { resolvePost = resolve; }));
  fireEvent.submit(container.querySelector('form')!); fireEvent.submit(container.querySelector('form')!);
  await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
  expect(mocks.post).toHaveBeenCalledWith('/api/allocations/claims', expect.objectContaining({ projectId: null, assignedReviewerId: 'A1', employeeId: 'E1', claimWorkload: 0.5, claimStart: '2026-10-20T00:00:00.000Z', note: 'Unchanged note' }));
  resolvePost({}); await waitFor(() => expect(success).toHaveBeenCalledOnce());
});
