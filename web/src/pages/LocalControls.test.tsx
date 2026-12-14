import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from './Dashboard';
import RbacManager from './RbacManager';
vi.mock('recharts', async () => ({ ...await vi.importActual('recharts'), ResponsiveContainer: () => null }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ isAdmin: true }) }));
vi.mock('../lib/api', () => ({ default: { get: vi.fn(async (url: string) => ({ data: url.includes('metrics') ? { totalEmployees: 4, activeProjects: 2, pendingClaims: 1, pendingRaids: 1 } : url.includes('project-writeback') ? { mode: 'db_only' } : url.includes('weekly-report-recipient') ? { email: 'pmo@example.test' } : [] })) } }));
it('does not advertise a usable Google Sheets sync in the local dashboard', async () => {
  render(<Dashboard />);
  expect(await screen.findByRole('button', { name: 'Sync from Google Sheets' })).toBeDisabled();
});
it('keeps unavailable Sheets writeback and cron actions disabled in Settings', async () => {
  render(<RbacManager />);
  await userEvent.click(screen.getByRole('button', { name: 'System Tools' }));
  expect(screen.getByRole('button', { name: 'DB + Google Sheets' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Trigger Weekly Email' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Trigger Monthly Email' })).toBeDisabled();
});
