import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Login from './Login';
const post = vi.hoisted(() => vi.fn());
vi.mock('../lib/api', () => ({ default: { post } }));
beforeEach(() => vi.clearAllMocks());
it('logs in with a demo role without contacting Google', async () => {
  post.mockResolvedValue({ data: { user: { id: 'DEMO-PM' }, permissions: [] } });
  const setAuthState = vi.fn();
  render(<MemoryRouter><Login setAuthState={setAuthState} /></MemoryRouter>);
  await userEvent.click(screen.getByRole('button', { name: 'Project Manager' }));
  expect(post).toHaveBeenCalledWith('/api/auth/demo', { identity: 'pm' });
  expect(setAuthState).toHaveBeenCalledWith({ user: { id: 'DEMO-PM' }, permissions: [] });
});
it('shows a useful error when the seed has not been loaded', async () => {
  post.mockRejectedValue({ response: { data: { error: { message: 'Run the demo seed first.' } } } });
  render(<MemoryRouter><Login setAuthState={vi.fn()} /></MemoryRouter>);
  await userEvent.click(screen.getByRole('button', { name: 'Admin' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Run the demo seed first.');
});
