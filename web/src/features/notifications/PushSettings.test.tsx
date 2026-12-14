import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const client = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const push = vi.hoisted(() => ({ detectPushSupport: vi.fn(), currentSubscription: vi.fn(), enablePush: vi.fn(), disablePush: vi.fn() }));
vi.mock('../../lib/api', () => ({ default: client }));
vi.mock('./pushClient', () => push);
import PushSettings from './PushSettings';
beforeEach(() => {
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/155.0.0.0 Safari/537.36', platform: 'Win32', maxTouchPoints: 0 });
  vi.stubGlobal('Notification', { permission: 'default' });
  vi.clearAllMocks(); push.detectPushSupport.mockReturnValue('supported'); push.currentSubscription.mockResolvedValue(null);
  client.get.mockResolvedValue({ data: { enabled: true, publicKey: 'public' } }); client.post.mockResolvedValue({}); push.enablePush.mockResolvedValue(undefined); push.disablePush.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());
it('shows Brave setup before opt-in without requesting notification permission', async () => {
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 Chrome/155.0.0.0 Safari/537.36', platform: 'Win32', brave: {} });
  render(<PushSettings />);
  await screen.findByRole('button', { name: 'Enable on this device' });
  expect(screen.getByLabelText('Your browser')).toHaveValue('brave');
  expect(screen.getByText('Use Google services for push messaging')).toBeVisible();
  expect(screen.getByText('brave://settings/privacy')).toBeVisible();
  expect(screen.getByRole('region', { name: 'Notification setup guide' })).toBeVisible();
  expect(push.enablePush).not.toHaveBeenCalled();
});
it('explains how to recover blocked permission for the current Lumina site', async () => {
  vi.stubGlobal('Notification', { permission: 'denied' });
  render(<PushSettings />);
  await screen.findByRole('button', { name: 'Enable on this device' });
  expect(screen.getByText(/Notifications are blocked for Lumina/)).toBeVisible();
  expect(screen.getByText(window.location.origin)).toBeVisible();
  expect(screen.getByText(/reload Lumina and try Enable on this device again/)).toBeVisible();
});
it('lets users choose another browser to see the matching settings instructions', async () => {
  render(<PushSettings />);
  await screen.findByRole('button', { name: 'Enable on this device' });
  await userEvent.selectOptions(screen.getByLabelText('Your browser'), 'firefox');
  expect(screen.getByText(/Send Notifications/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Official browser instructions' })).toHaveAttribute('href', 'https://support.mozilla.org/en-US/kb/push-notifications-firefox');
});
it('keeps test and operating-system troubleshooting available after enabling', async () => {
  render(<PushSettings />);
  await userEvent.click(await screen.findByRole('button', { name: 'Enable on this device' }));
  expect(screen.getByText('This device is registered for notifications.')).toBeVisible();
  await userEvent.click(screen.getByText('Enabled, but no notification?'));
  expect(screen.getByText(/Windows Settings → System → Notifications/)).toBeVisible();
  expect(screen.getByText(/Do not disturb/)).toBeVisible();
});
it('provides iPhone setup steps instead of desktop browser settings', async () => {
  push.detectPushSupport.mockReturnValue('needs-install');
  vi.stubGlobal('navigator', { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5 });
  render(<PushSettings />);
  expect(await screen.findByText(/Share → Add to Home Screen/)).toBeVisible();
  expect(screen.queryByLabelText('Your browser')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Enable on this device' })).not.toBeInTheDocument();
});
it('enables notifications and can queue a device test', async () => {
  render(<PushSettings />);
  await userEvent.click(await screen.findByRole('button', { name: 'Enable on this device' }));
  expect(push.enablePush).toHaveBeenCalledWith('public');
  await userEvent.click(screen.getByRole('button', { name: 'Send test notification' }));
  expect(client.post).toHaveBeenCalledWith('/api/push/test', {});
  expect(screen.getByRole('status')).toHaveTextContent('Test queued');
});
it('disables only this device', async () => {
  push.currentSubscription.mockResolvedValue({ endpoint: 'test' }); render(<PushSettings />);
  await userEvent.click(await screen.findByRole('button', { name: 'Turn off on this device' }));
  expect(push.disablePush).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Enable on this device' })).toBeInTheDocument();
});
it('keeps disabled state and explains permission rejection', async () => {
  push.enablePush.mockRejectedValue(new Error('Notification permission was not granted.')); render(<PushSettings />);
  await userEvent.click(await screen.findByRole('button', { name: 'Enable on this device' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('permission');
  expect(screen.queryByRole('button', { name: 'Send test notification' })).not.toBeInTheDocument();
});
it('explains the iPhone installation requirement without asking for permission', async () => {
  push.detectPushSupport.mockReturnValue('needs-install'); render(<PushSettings />);
  expect(await screen.findByText(/add Lumina to your Home Screen/)).toBeInTheDocument(); expect(push.enablePush).not.toHaveBeenCalled();
});
