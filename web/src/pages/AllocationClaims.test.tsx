import { beforeEach, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import AllocationClaims from './AllocationClaims';
const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), role: 'PMO', canWrite: true }));
vi.mock('../lib/api', () => ({ default: { get: mocks.get, patch: mocks.patch } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: mocks.role }, can: (_resource: string, action: string) => action === 'read' || mocks.canWrite }) }));
vi.mock('../components/forms/ClaimFormDrawer', () => ({ default: () => null }));
const rows = [
  { id: 'C1', employeeId: 'E1', employee: { fullName: 'Resource One' }, projectName: 'Project One', source: 'LUMINA', status: 'Pending', claimWorkload: '0.5' },
  { id: 'C2', employeeId: 'E2', employee: { fullName: 'Resource Two' }, projectName: 'Project Two', source: 'SHEETS', status: 'PENDING', claimWorkload: '0.5' },
];
beforeEach(() => { vi.clearAllMocks(); mocks.role = 'PMO'; mocks.canWrite = true; mocks.get.mockResolvedValue({ data: rows }); mocks.patch.mockResolvedValue({}); });
function NotificationNavigation() {
  const navigate = useNavigate();
  return <>
    <button onClick={() => navigate('/claims?claimId=C1')}>Open C1 notification</button>
    <button onClick={() => navigate('/claims?claimId=C2')}>Open C2 notification</button>
    <button onClick={() => navigate('/claims?claimId=C3')}>Open C3 notification</button>
  </>;
}
function view(url = '/claims') { return render(<MemoryRouter initialEntries={[url]}><NotificationNavigation /><AllocationClaims /></MemoryRouter>); }
it('focuses the exact claim, preserves app percentage and clears focus', async () => {
  view('/claims?claimId=C1&other=keep');
  expect(await screen.findByText('Resource One')).toBeInTheDocument();
  expect(screen.queryByText('Resource Two')).not.toBeInTheDocument();
  expect(screen.getByText('0.5%')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /show all claims/i }));
  expect(await screen.findByText('Resource Two')).toBeInTheDocument();
  expect(screen.getByText('50%')).toBeInTheDocument();
});
it('shows PM create with read permission and hides review', async () => {
  mocks.role = 'Project Manager'; mocks.canWrite = false; view();
  expect(await screen.findByText('Resource One')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /new claim/i })).toBeInTheDocument();
  expect(screen.queryByTitle('Approve')).not.toBeInTheDocument();
});
it('allows PMO review of mixed-case Pending without create', async () => {
  view('/claims?claimId=C1'); await screen.findByText('Resource One');
  expect(screen.queryByRole('button', { name: /new claim/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByTitle('Approve'));
  mocks.patch.mockRejectedValueOnce({ response: { status: 409 } });
  fireEvent.click(screen.getByRole('button', { name: /confirm approved/i }));
  await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
  expect(mocks.patch).toHaveBeenCalledTimes(1);
});
it('distinguishes API retry from unavailable claim', async () => {
  mocks.get.mockRejectedValueOnce(new Error('offline')); view('/claims?claimId=MISSING');
  const retry = await screen.findByRole('button', { name: /retry/i });
  expect(screen.queryByText(/claim is unavailable/i)).not.toBeInTheDocument();
  fireEvent.click(retry);
  expect(await screen.findByText(/claim is unavailable/i)).toBeInTheDocument();
});

it('reloads a newly created claim when its notification opens on the mounted claims page', async () => {
  view(); await screen.findByText('Resource One');
  mocks.get.mockResolvedValue({ data: [...rows, { ...rows[0], id: 'C3', employee: { fullName: 'New Resource' } }] });
  fireEvent.click(screen.getByRole('button', { name: 'Open C3 notification' }));
  expect(await screen.findByText('New Resource')).toBeInTheDocument();
  expect(screen.queryByText(/claim is unavailable/i)).not.toBeInTheDocument();
});

it('reloads the latest decision even when a notification opens the same claim URL again', async () => {
  view('/claims?claimId=C1'); await screen.findByText('Pending');
  mocks.get.mockResolvedValue({ data: [{ ...rows[0], status: 'Approved' }] });
  fireEvent.click(screen.getByRole('button', { name: 'Open C1 notification' }));
  expect(await screen.findByText('Approved')).toBeInTheDocument();
  expect(screen.queryByTitle('Approve')).not.toBeInTheDocument();
});

it('clears table search when a notification focuses an already loaded claim', async () => {
  view(); await screen.findByText('Resource One');
  fireEvent.change(screen.getByPlaceholderText('Search all columns...'), { target: { value: 'Resource One' } });
  expect(screen.queryByText('Resource Two')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Open C2 notification' }));
  expect(await screen.findByText('Resource Two')).toBeInTheDocument();
  expect(screen.getByPlaceholderText('Search all columns...')).toHaveValue('');
});

it('resets table pagination when focusing one claim from the second page', async () => {
  mocks.get.mockResolvedValue({ data: Array.from({ length: 51 }, (_, index) => ({ ...rows[0], id: `C${index + 1}`, employee: { fullName: `Resource ${index + 1}` } })) });
  view(); await screen.findByText('Resource 1');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('Resource 51')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Open C1 notification' }));
  expect(await screen.findByText('Resource 1')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Prev' })).toBeDisabled();
  expect(screen.queryByText('2 / 1')).not.toBeInTheDocument();
});

it('clears focused table search when showing all claims again', async () => {
  view('/claims?claimId=C1'); await screen.findByText('Resource One');
  fireEvent.change(screen.getByPlaceholderText('Search all columns...'), { target: { value: 'Resource One' } });
  fireEvent.click(screen.getByRole('button', { name: /show all claims/i }));
  expect(await screen.findByText('Resource Two')).toBeInTheDocument();
  expect(screen.getByPlaceholderText('Search all columns...')).toHaveValue('');
});

it('ignores an older fetch that resolves after navigating to another claim', async () => {
  let resolveOlder!: (value: { data: typeof rows }) => void;
  mocks.get.mockImplementationOnce(() => new Promise(resolve => { resolveOlder = resolve; }));
  view();
  await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(1));
  mocks.get.mockResolvedValue({ data: [{ ...rows[1], status: 'Approved' }] });
  fireEvent.click(screen.getByRole('button', { name: 'Open C2 notification' }));
  expect(await screen.findByText('Approved')).toBeInTheDocument();
  await act(async () => { resolveOlder({ data: rows }); });
  await waitFor(() => expect(screen.getByText('Approved')).toBeInTheDocument());
  expect(screen.queryByTitle('Approve')).not.toBeInTheDocument();
});
