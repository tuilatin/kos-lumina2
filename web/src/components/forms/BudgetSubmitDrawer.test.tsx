import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const messages = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('../../lib/api', () => ({ default: client }));
vi.mock('react-hot-toast', () => ({ toast: messages }));
import BudgetSubmitDrawer from './BudgetSubmitDrawer';

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  client.get.mockImplementation(async (url: string) => ({ data: url === '/api/projects' ? [{ id: 'P1', name: 'Project' }] : [
    { id: 'A1', fullName: 'Active Admin', role: 'Admin' },
    { id: 'PMO1', fullName: 'Active PMO', role: 'PMO', endDate: '2099-01-01' },
    { id: 'OLD', fullName: 'Former Admin', role: 'Admin', endDate: '2020-01-01' },
    { id: 'PM1', fullName: 'Project Manager', role: 'Project Manager' },
    { id: 'E1', fullName: 'Employee', role: 'Employee' },
  ] }));
  client.post.mockResolvedValue({ data: {} });
});
it('offers only active Admin/PMO approvers', async () => {
  render(<BudgetSubmitDrawer isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
  await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));
  await userEvent.click(screen.getByPlaceholderText('Search employees...'));
  expect(await screen.findByText('Active Admin')).toBeInTheDocument();
  expect(screen.getByText('Active PMO')).toBeInTheDocument();
  expect(screen.queryByText('Former Admin')).not.toBeInTheDocument();
  expect(screen.queryByText('Project Manager')).not.toBeInTheDocument();
  expect(screen.queryByText('Employee')).not.toBeInTheDocument();
});
it('submits one request while busy and reports queued delivery', async () => {
  let complete!: (result: { data: object }) => void;
  client.post.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
  render(<BudgetSubmitDrawer isOpen onClose={vi.fn()} onSuccess={vi.fn()} />);
  await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));
  await userEvent.click(screen.getByPlaceholderText('Search projects...'));
  await userEvent.click(await screen.findByText('Project', { exact: true }));
  await userEvent.click(screen.getByPlaceholderText('Search employees...'));
  await userEvent.click(await screen.findByText('Active Admin'));
  await userEvent.dblClick(screen.getByRole('button', { name: 'Submit Request' }));
  expect(client.post).toHaveBeenCalledTimes(1);
  expect(client.post).toHaveBeenCalledWith('/api/budgets/submit', { projectId: 'P1', requestToId: 'A1', allocMd: null, note: null });
  complete({ data: {} });
  await waitFor(() => expect(messages.success).toHaveBeenCalledWith('Budget request submitted. Notifications have been queued.'));
});
