import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const session = vi.hoisted(() => ({ user: { id: 'A1', role: 'Admin' } }));
const messages = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock('../lib/api', () => ({ default: client }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => session }));
vi.mock('react-hot-toast', () => ({ toast: messages }));
import Budgets from './Budgets';

const rows = [
  { id: 'B1', status: 'SUBMITTED', project: { id: 'P1', name: 'First project' } },
  { id: 'B2', status: 'APPROVED', project: { id: 'P2', name: 'Other project' } },
];
function Location() { const location = useLocation(); return <output>{location.search}</output>; }
function view(url = '/budgets') { return render(<MemoryRouter initialEntries={[url]}><Budgets /><Location /></MemoryRouter>); }
beforeEach(() => {
  vi.clearAllMocks(); session.user = { id: 'A1', role: 'Admin' };
  client.get.mockResolvedValue({ data: rows }); client.post.mockResolvedValue({ data: {} });
});
it('opens the budget ID from a notification and can clear focus without losing other query parameters', async () => {
  view('/budgets?budgetId=B1&from=inbox');
  expect(await screen.findByText('First project')).toBeInTheDocument();
  expect(screen.queryByText('Other project')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Show all budgets/i }));
  expect(await screen.findByText('Other project')).toBeInTheDocument();
  expect(screen.getByText('?from=inbox')).toBeInTheDocument();
});
it('shows unavailable for an ID absent from the scoped response', async () => {
  view('/budgets?budgetId=PRIVATE');
  expect(await screen.findByText(/Budget unavailable or no longer accessible/i)).toBeInTheDocument();
  expect(screen.queryByText('Other project')).not.toBeInTheDocument();
});
it('distinguishes a fetch error from an unavailable budget and supports retry', async () => {
  client.get.mockRejectedValueOnce(new Error('Offline')); view('/budgets?budgetId=B1');
  expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load budgets/i);
  expect(screen.queryByText(/Budget unavailable/i)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Retry/i }));
  expect(await screen.findByText('First project')).toBeInTheDocument();
});
it.each(['Project Manager', 'Employee'])('hides decision buttons for %s', async role => {
  session.user.role = role; view();
  await screen.findByText('First project');
  expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
});
it('lets PMO review legacy Pending budgets', async () => {
  session.user.role = 'PMO'; client.get.mockResolvedValue({ data: [{ ...rows[0], status: 'Pending' }] }); view();
  expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument();
});
it('refreshes a concurrent decision after structured 409 and closes stale actions', async () => {
  client.post.mockRejectedValue({ response: { status: 409, data: { error: { message: 'Budget already reviewed' } } } });
  view(); await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
  client.get.mockResolvedValue({ data: [{ ...rows[0], status: 'REJECTED' }] });
  await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(messages.error).toHaveBeenCalledWith('Budget already reviewed'));
  await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
  expect(await screen.findByText('REJECTED')).toBeInTheDocument();
});
