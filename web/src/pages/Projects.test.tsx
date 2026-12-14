import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import Projects from './Projects';

const get = vi.fn();
const toastError = vi.fn();

vi.mock('../lib/api', () => ({ default: { get: (...args: unknown[]) => get(...args) } }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('react-hot-toast', () => ({ toast: { error: (...args: unknown[]) => toastError(...args) } }));
vi.mock('../components/common/DataTable', () => ({ default: () => <div data-testid="table" /> }));
vi.mock('../components/common/FilterDropdown', () => ({ default: () => <div /> }));
vi.mock('../components/forms/ProjectEditDrawer', () => ({
  default: ({ onSuccess }: { onSuccess: () => void | Promise<void> }) => (
    <button type="button" onClick={() => void onSuccess()}>Trigger refresh</button>
  ),
}));

describe('Projects', () => {
  beforeEach(() => {
    get.mockReset();
    toastError.mockReset();
  });

  it('shows an error when post-save refresh fails', async () => {
    get.mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(new Error('offline'));
    render(<Projects />);
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Trigger refresh' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Failed to refresh projects'));
  });
});
