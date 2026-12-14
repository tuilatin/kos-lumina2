import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProjectDetail from './ProjectDetail';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();

vi.mock('../lib/api', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    can: (resource: string, action = 'read') =>
      (resource === 'raid' || resource === 'actions' || resource === 'projects' || resource === 'weekly-reports') && action === 'write',
  }),
}));

vi.mock('../components/common/DataTable', () => ({
  default: ({ data }: { data: Array<unknown> }) => <div data-testid="datatable">{data.length}</div>,
}));

vi.mock('../components/forms/RaidFormDrawer', () => ({
  default: ({ isOpen, initialData }: { isOpen: boolean; initialData: { projectId?: string } | null }) =>
    isOpen ? <div data-testid="raid-drawer">{initialData?.projectId ?? 'missing'}</div> : null,
}));

vi.mock('../components/forms/ActionFormDrawer', () => ({
  default: ({ isOpen, initialData }: { isOpen: boolean; initialData: { projectId?: string } | null }) =>
    isOpen ? <div data-testid="action-drawer">{initialData?.projectId ?? 'missing'}</div> : null,
}));

vi.mock('../components/forms/MilestoneFormDrawer', () => ({
  default: () => null,
}));

vi.mock('../components/forms/ProjectEditDrawer', () => ({
  default: () => null,
}));

const projectResponse = {
  id: 'PRJ-001',
  name: 'Lumina Alpha',
  status: 'DELIVERING',
  raidItems: [],
  actionItems: [],
  pnlReports: [],
  weeklyReports: [],
  allocations: [],
  milestones: [],
  budgets: [],
  contracts: [],
  payments: [],
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/projects/PRJ-001']}>
      <Routes>
        <Route path="/projects/:id" element={<ProjectDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProjectDetail create flows', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockPatch.mockReset();
    mockGet.mockResolvedValue({ data: projectResponse });
  });

  it('opens RAID drawer with seeded projectId for create flow', async () => {
    renderPage();

    await screen.findByText('Lumina Alpha');

    fireEvent.click(screen.getByRole('button', { name: 'RAID' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add RAID' }));

    await waitFor(() => {
      expect(screen.getByTestId('raid-drawer')).toHaveTextContent('PRJ-001');
    });
  });

  it('opens Action drawer with seeded projectId for create flow', async () => {
    renderPage();

    await screen.findByText('Lumina Alpha');

    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Action' }));

    await waitFor(() => {
      expect(screen.getByTestId('action-drawer')).toHaveTextContent('PRJ-001');
    });
  });
});
