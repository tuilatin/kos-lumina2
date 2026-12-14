import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
const session = vi.hoisted(() => ({ user: { id: 'E1', role: 'Member' } }));
vi.mock('../../lib/api', () => ({ default: client }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => session }));
import NotificationsPage from './NotificationsPage';
import NotificationBell from './NotificationBell';
const notification = { id: 'N1', title: 'Budget decision', body: 'Your request was reviewed', url: '/budgets', type: 'BUDGET', readAt: null, createdAt: '2026-10-16T09:00:00Z' };
beforeEach(() => {
  vi.clearAllMocks();
  session.user = { id: 'E1', role: 'Member' };
  client.get.mockImplementation(async (url: string) => {
    if (url === '/api/push/config') return { data: { enabled: false, publicKey: null } };
    return { data: { items: [notification], total: 1, unreadCount: 1, page: 1, pageSize: 20 } };
  });
  client.post.mockResolvedValue({ data: { updated: 1 } });
});
it('preserves operational alerts for the Project Manager role returned by auth/me', async () => {
  session.user.role = 'Project Manager'; view();
  expect(await screen.findByText(/Active project alerts/)).toBeInTheDocument();
  await waitFor(() => expect(client.get).toHaveBeenCalledWith('/api/notifications/alerts', expect.anything()));
});
function view(element = <NotificationsPage />) {
  return render(<MemoryRouter initialEntries={['/notifications']}><Routes><Route path="/notifications" element={element} /><Route path="/budgets" element={<BudgetDestination />} /><Route path="/claims" element={<BudgetDestination />} /></Routes></MemoryRouter>);
}
it('marks read before opening the exact claim link', async () => {
  client.get.mockImplementation(async (url: string) => url === '/api/push/config' ? { data: { enabled: false, publicKey: null } } :
    { data: { items: [{ ...notification, url: '/claims?claimId=CLM-TEST1' }], total: 1, unreadCount: 1 } });
  view(); await userEvent.click(await screen.findByRole('button', { name: /Open: Budget decision/i }));
  expect(client.post).toHaveBeenCalledWith('/api/notifications/read', { ids: ['N1'] });
  expect(await screen.findByText('/claims?claimId=CLM-TEST1')).toBeInTheDocument();
});
function BudgetDestination() { const location = useLocation(); return <><p>Budget detail</p><output>{location.pathname}{location.search}</output></>; }
it('preserves the exact budget ID when opening a business notification', async () => {
  client.get.mockImplementation(async (url: string) => url === '/api/push/config' ? { data: { enabled: false, publicKey: null } } :
    { data: { items: [{ ...notification, url: '/budgets?budgetId=B-TEST1' }], total: 1, unreadCount: 1 } });
  view(); await userEvent.click(await screen.findByRole('button', { name: /Open: Budget decision/i }));
  expect(client.post).toHaveBeenCalledWith('/api/notifications/read', { ids: ['N1'] });
  expect(await screen.findByText('/budgets?budgetId=B-TEST1')).toBeInTheDocument();
});
it('shows the personal inbox and marks an item read before opening its link', async () => {
  view();
  await userEvent.click(await screen.findByRole('button', { name: /Open: Budget decision/i }));
  expect(client.post).toHaveBeenCalledWith('/api/notifications/read', { ids: ['N1'] });
  expect(await screen.findByText('Budget detail')).toBeInTheDocument();
});
it('marks all notifications read', async () => {
  view(); await userEvent.click(await screen.findByRole('button', { name: /Mark all as read/i }));
  expect(client.post).toHaveBeenCalledWith('/api/notifications/read', { all: true });
});
it('renders unread count on the bell and refreshes when a push message arrives', async () => {
  const sw = new EventTarget(); vi.stubGlobal('navigator', { serviceWorker: sw });
  view(<NotificationBell />);
  expect(await screen.findByRole('button', { name: /Notifications, 1 unread/i })).toBeInTheDocument();
  const calls = client.get.mock.calls.length;
  sw.dispatchEvent(new MessageEvent('message', { data: { type: 'lumina:notification' } }));
  await waitFor(() => expect(client.get.mock.calls.length).toBeGreaterThan(calls));
  vi.unstubAllGlobals();
});
it('shows a recoverable loading error instead of a misleading empty inbox', async () => {
  client.get.mockRejectedValue(new Error('Offline')); view();
  expect(await screen.findByText(/Could not load notifications/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
});
it('does not navigate to an external URL stored in a notification', async () => {
  client.get.mockResolvedValue({ data: { items: [{ ...notification, url: '//other.test' }], total: 1, unreadCount: 1 } });
  view(); await userEvent.click(await screen.findByRole('button', { name: /Open: Budget decision/i }));
  expect(screen.queryByText('Budget detail')).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
});
