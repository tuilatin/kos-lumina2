import { beforeEach, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../lib/api', () => ({ default: client }));
const push = vi.hoisted(() => ({ forgetPushOnLogout: vi.fn().mockResolvedValue(undefined), syncPushSubscription: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../features/notifications/pushClient', () => push);
import { AuthProvider, useAuth } from './AuthContext';

function Session() {
  const { isAuthenticated, isLoading, logout } = useAuth();
  return <><span>{isLoading ? 'loading' : isAuthenticated ? 'signed in' : 'anonymous'}</span><button onClick={() => void logout()}>Log out</button></>;
}
beforeEach(() => {
  vi.clearAllMocks();
  client.get.mockResolvedValue({ data: { user: { id: 'EMP1', fullName: 'User', role: 'Employee' }, permissions: [] } });
  client.post.mockResolvedValue({});
});

it('clears an expired session locally without making another auth request', async () => {
  render(<AuthProvider><Session /></AuthProvider>);
  await screen.findByText('signed in');
  act(() => window.dispatchEvent(new CustomEvent('lumina:session-expired')));
  expect(await screen.findByText('anonymous')).toBeInTheDocument();
  expect(client.post).not.toHaveBeenCalled();
});

it('still clears the server cookie on explicit user logout', async () => {
  render(<AuthProvider><Session /></AuthProvider>);
  await screen.findByText('signed in');
  await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
  expect(client.post).toHaveBeenCalledWith('/api/auth/logout', {});
  expect(await screen.findByText('anonymous')).toBeInTheDocument();
  expect(push.forgetPushOnLogout).toHaveBeenCalledWith();
  expect(push.forgetPushOnLogout.mock.invocationCallOrder[0]).toBeLessThan(client.post.mock.invocationCallOrder[0]!);
});

it('removes a stale browser subscription if the initial session probe is unauthorized', async () => {
  client.get.mockRejectedValue({ response: { status: 401 } });
  render(<AuthProvider><Session /></AuthProvider>);
  expect(await screen.findByText('anonymous')).toBeInTheDocument();
  expect(push.forgetPushOnLogout).toHaveBeenCalledWith(false);
});

it('keeps device opt-in during a temporary session probe outage', async () => {
  client.get.mockRejectedValue({ response: { status: 502 } });
  render(<AuthProvider><Session /></AuthProvider>);
  expect(await screen.findByText('anonymous')).toBeInTheDocument();
  expect(push.forgetPushOnLogout).not.toHaveBeenCalled();
});
