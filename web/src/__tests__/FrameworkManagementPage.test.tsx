import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FrameworkManagementPage from '../pages/FrameworkManagementPage';
import Topbar from '../components/layout/Topbar';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('../lib/api', () => ({
  default: {
    get: mocks.get,
    post: mocks.post,
    patch: mocks.patch,
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { fullName: 'Demo Admin', role: 'Admin' },
    isLoading: false,
    isAdmin: true,
    can: () => true,
    logout: vi.fn(),
  }),
}));

const sampleFrameworks = [
  {
    id: 'fw-1',
    code: 'FW-2026',
    name: 'Lumina Tech Competency Framework',
    description: 'Active framework',
    version: '1.2',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const sampleGroups = [
  {
    id: 'grp-data',
    frameworkId: 'fw-1',
    code: 'GRP-DATA',
    name: 'Data Engineering',
    description: 'Data pipelines',
    targetLevel: 3,
    status: 'ACTIVE',
    displayOrder: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    skills: [
      {
        id: 'sk-data-01',
        frameworkId: 'fw-1',
        groupId: 'grp-data',
        code: 'SKL-DATA-01',
        name: 'SQL & Query Optimization',
        description: null,
        targetLevel: 4,
        status: 'ACTIVE',
        displayOrder: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  },
  {
    id: 'grp-ai',
    frameworkId: 'fw-1',
    code: 'GRP-AI',
    name: 'Agentic AI & FDE',
    description: 'AI engineering',
    targetLevel: null,
    status: 'ACTIVE',
    displayOrder: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    skills: [
      {
        id: 'sk-ai-01',
        frameworkId: 'fw-1',
        groupId: 'grp-ai',
        code: 'SKL-AI-01',
        name: 'Prompt & Context Engineering',
        description: null,
        targetLevel: 3,
        status: 'ACTIVE',
        displayOrder: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'sk-ai-old',
        frameworkId: 'fw-1',
        groupId: 'grp-ai',
        code: 'SKL-AI-OLD',
        name: 'Legacy Dialogflow v1',
        description: null,
        targetLevel: 2,
        status: 'INACTIVE',
        displayOrder: 2,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  },
];

function renderPage(initialEntry = '/skill-dashboard/framework?year=2026&quarter=Q2') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <FrameworkManagementPage />
    </MemoryRouter>,
  );
}

describe('SD-09..SD-12 & SD-27: FrameworkManagementPage (Full Page & Right-side Drawers)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/skill-dashboard/frameworks') {
        return Promise.resolve({ data: sampleFrameworks });
      }
      if (url === '/api/skill-dashboard/groups') {
        return Promise.resolve({ data: sampleGroups });
      }
      if (url === '/api/skill-dashboard/audit-logs') {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    });
    mocks.post.mockResolvedValue({ data: {} });
    mocks.patch.mockResolvedValue({ data: {} });
  });

  it('renders Full Page layout (no floating modal), Topbar breadcrumb, and Back to Skill Dashboard navigation', async () => {
    render(
      <MemoryRouter initialEntries={['/skill-dashboard/framework?year=2026&quarter=Q2']}>
        <Topbar />
        <FrameworkManagementPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('framework-management-page')).toBeInTheDocument();
    expect(screen.queryByTestId('framework-management-modal')).not.toBeInTheDocument();
    expect(screen.getByText('Framework Management')).toBeInTheDocument();

    expect(await screen.findByTestId('catalog-group-row-grp-data')).toBeInTheDocument();
    expect(screen.getByTestId('active-framework-badge')).toHaveTextContent('FW-2026 (ACTIVE)');

    fireEvent.click(screen.getByTestId('back-to-skill-dashboard-button'));
    expect(mocks.navigate).toHaveBeenCalledWith('/skill-dashboard?year=2026&quarter=Q2');
  });

  it('opens Right-side Drawer for Add/Edit Framework (SD-09) and calls POST / PATCH', async () => {
    mocks.post.mockResolvedValueOnce({
      data: {
        id: 'fw-new',
        code: 'FW-CLOUD',
        name: 'Cloud Framework',
        description: null,
        version: '1.0',
        status: 'ACTIVE',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    renderPage();
    await screen.findByTestId('catalog-group-row-grp-data');

    fireEvent.click(screen.getByTestId('add-framework-button'));
    const drawer = screen.getByTestId('framework-form-drawer');
    expect(drawer).toBeInTheDocument();
    expect(drawer.className).toContain('justify-end');

    fireEvent.change(screen.getByTestId('fw-code-input'), { target: { value: 'fw-cloud' } });
    fireEvent.change(screen.getByTestId('fw-name-input'), { target: { value: 'Cloud Framework' } });
    fireEvent.click(screen.getByTestId('fw-form-submit-btn'));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/skill-dashboard/frameworks', {
        code: 'FW-CLOUD',
        name: 'Cloud Framework',
        version: '1.0',
        description: null,
        status: 'ACTIVE',
      });
    });

    await waitFor(() => {
      expect(screen.queryByTestId('framework-form-drawer')).not.toBeInTheDocument();
    });
  });

  it('opens Right-side Drawer for Add/Edit Capability Group (SD-10), keeps unsaved state discarded on Cancel, and submits POST', async () => {
    mocks.post.mockResolvedValueOnce({
      data: {
        id: 'grp-sec',
        frameworkId: 'fw-1',
        code: 'GRP-SE',
        name: 'Security Engineering',
        description: null,
        targetLevel: 4,
        status: 'ACTIVE',
        displayOrder: 3,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    renderPage();
    await screen.findByTestId('catalog-group-row-grp-data');

    // Open Add Group Drawer & cancel without saving
    fireEvent.click(screen.getByTestId('add-capability-group-button'));
    const drawer = screen.getByTestId('group-form-drawer');
    expect(drawer).toBeInTheDocument();
    expect(drawer.className).toContain('justify-end');
    expect(screen.queryByTestId('group-target-level-selected-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('group-code-input')).toBeDisabled();
    expect(screen.getByTestId('group-code-input')).toHaveAttribute('placeholder', 'Auto-generated...');

    fireEvent.change(screen.getByTestId('group-name-input'), { target: { value: 'Temp Group' } });
    expect(screen.getByTestId('group-code-input')).toHaveValue('GRP-TG');
    fireEvent.click(screen.getByTestId('group-form-cancel-btn'));
    expect(screen.queryByTestId('group-form-drawer')).not.toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();

    // Open again and submit valid group (auto-generated code from initials: Security Engineering -> GRP-SE)
    fireEvent.click(screen.getByTestId('add-capability-group-button'));
    fireEvent.change(screen.getByTestId('group-name-input'), { target: { value: 'Security Engineering' } });
    expect(screen.getByTestId('group-code-input')).toHaveValue('GRP-SE');
    fireEvent.click(screen.getByTestId('target-level-btn-4.0'));
    fireEvent.click(screen.getByTestId('group-form-submit-btn'));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/skill-dashboard/groups',
        expect.objectContaining({
          frameworkId: 'fw-1',
          code: 'GRP-SE',
          name: 'Security Engineering',
          targetLevel: 4,
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByTestId('group-form-drawer')).not.toBeInTheDocument();
      expect(screen.getByTestId('catalog-group-row-grp-sec')).toBeInTheDocument();
    });
  });

  it('opens the correct Group Drawer from editGroupId URL', async () => {
    renderPage('/skill-dashboard/framework?year=2026&quarter=Q2&editGroupId=grp-ai');

    await screen.findByTestId('group-form-drawer');

    expect(screen.getByTestId('group-code-input')).toHaveValue('GRP-AI');
    expect(screen.getByTestId('group-name-input')).toHaveValue('Agentic AI & FDE');
  });

  it('closes Edit Group Drawer after PATCH and does not reopen after catalog update', async () => {
    mocks.patch.mockResolvedValueOnce({
      data: {
        id: 'grp-data',
        code: 'GRP-DATA',
        name: 'Updated Data Engineering',
        description: 'Updated description',
        targetLevel: 3,
        displayOrder: 1,
        status: 'ACTIVE',
      },
    });

    renderPage('/skill-dashboard/framework?year=2026&quarter=Q2&editGroupId=grp-data');

    await screen.findByTestId('group-form-drawer');

    expect(screen.getByTestId('group-name-input')).toHaveValue('Data Engineering');

    fireEvent.change(screen.getByTestId('group-name-input'), {
      target: { value: 'Updated Data Engineering' },
    });

    fireEvent.click(screen.getByTestId('group-form-submit-btn'));

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith(
        '/api/skill-dashboard/groups/grp-data',
        expect.objectContaining({
          name: 'Updated Data Engineering',
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByTestId('group-form-drawer')).not.toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByTestId('catalog-group-row-grp-data'))
        .toHaveTextContent('Updated Data Engineering');
    });

    expect(screen.queryByTestId('group-form-drawer')).not.toBeInTheDocument();
  });

  it('supports Tab 2 Skills (--All-- filter, single Add New Skill button, Right-side Skill Drawer, and Disable confirmation)', async () => {
    mocks.post.mockResolvedValueOnce({
      data: {
        id: 'sk-ai-new',
        frameworkId: 'fw-1',
        groupId: 'grp-ai',
        code: 'SKL-AI-02',
        name: 'RAG Architecture',
        description: null,
        targetLevel: null,
        status: 'ACTIVE',
        displayOrder: 3,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    renderPage();
    await screen.findByTestId('catalog-group-row-grp-data');

    fireEvent.click(screen.getByTestId('tab-skills'));
    const filter = screen.getByTestId('skill-tab-group-filter') as HTMLSelectElement;
    // Defaults to the capability group selected in Tab 1 (grp-data)
    expect(filter.value).toBe('grp-data');
    expect(screen.getByTestId('skills-tab-row-sk-data-01')).toBeInTheDocument();
    expect(screen.queryByTestId('skills-tab-row-sk-ai-01')).not.toBeInTheDocument();

    // Switching filter to --All-- shows skills across all groups
    fireEvent.change(filter, { target: { value: '' } });
    expect(screen.getByTestId('skills-tab-row-sk-data-01')).toBeInTheDocument();
    expect(screen.getByTestId('skills-tab-row-sk-ai-01')).toBeInTheDocument();

    // Only one Add New Skill button exists
    expect(screen.getAllByRole('button', { name: /Add New Skill/i })).toHaveLength(1);

    // Filter to grp-ai
    fireEvent.change(filter, { target: { value: 'grp-ai' } });
    expect(screen.queryByTestId('skills-tab-row-sk-data-01')).not.toBeInTheDocument();
    expect(screen.getByTestId('skills-tab-row-sk-ai-01')).toBeInTheDocument();

    // Click Add New Skill -> opens Right-side Drawer pre-selected to grp-ai
    fireEvent.click(screen.getByTestId('add-new-skill-button'));
    const skillDrawer = screen.getByTestId('skill-form-drawer');
    expect(skillDrawer).toBeInTheDocument();
    expect(skillDrawer.className).toContain('justify-end');
    expect((screen.getByTestId('skill-group-select') as HTMLSelectElement).value).toBe('grp-ai');
    expect(screen.queryByTestId('skill-target-level-selected-badge')).not.toBeInTheDocument();

    expect(screen.getByTestId('skill-code-input')).toBeDisabled();
    expect(screen.getByTestId('skill-code-input')).toHaveAttribute('placeholder', 'Auto-generated...');

    fireEvent.change(screen.getByTestId('skill-name-input'), { target: { value: 'RAG Architecture' } });
    expect(screen.getByTestId('skill-code-input')).toHaveValue('SKL-AI-02');
    fireEvent.click(screen.getByTestId('skill-form-submit-btn'));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/api/skill-dashboard/skills',
        expect.objectContaining({
          groupId: 'grp-ai',
          code: 'SKL-AI-02',
          name: 'RAG Architecture',
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByTestId('skill-form-drawer')).not.toBeInTheDocument();
    });

    // Disable skill requires confirmation
    fireEvent.click(screen.getByTestId('skill-tab-toggle-status-btn-sk-ai-01'));
    expect(screen.getByTestId('status-confirm-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('confirm-status-change-btn'));

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith('/api/skill-dashboard/skills/sk-ai-01', {
        status: 'INACTIVE',
      });
    });
  });

  it('loads Change History (SD-12) in Tab 3 and handles 409 CONFLICT preserving Drawer inputs', async () => {
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/skill-dashboard/frameworks') {
        return Promise.resolve({ data: sampleFrameworks });
      }
      if (url === '/api/skill-dashboard/groups') {
        return Promise.resolve({ data: sampleGroups });
      }
      if (url === '/api/skill-dashboard/audit-logs') {
        return Promise.resolve({
          data: [
            {
              id: 'log-1',
              entityType: 'GROUP',
              entityId: 'grp-ai',
              action: 'UPDATE',
              year: null,
              quarter: null,
              beforeData: { code: 'GRP-AI', targetLevel: 3 },
              afterData: { code: 'GRP-AI', targetLevel: 4 },
              changedBy: 'EMP-ADMIN-01',
              changedAt: '2026-11-13T09:15:00.000Z',
            },
          ],
        });
      }
      return Promise.resolve({ data: [] });
    });

    mocks.post.mockRejectedValueOnce({
      response: {
        status: 409,
        data: { error: { code: 'CONFLICT', message: 'Skill code already exists in this framework' } },
      },
    });

    renderPage();
    await screen.findByTestId('catalog-group-row-grp-data');

    // Verify 409 conflict keeps Drawer open and preserves inputs
    fireEvent.click(screen.getByTestId('add-new-skill-button'));
    fireEvent.change(screen.getByTestId('skill-name-input'), { target: { value: 'Conflict Skill' } });
    expect(screen.getByTestId('skill-code-input')).toHaveValue('SKL-DATA-02');
    fireEvent.click(screen.getByTestId('skill-form-submit-btn'));

    expect(await screen.findByTestId('skill-form-error')).toHaveTextContent(
      'Skill code already exists in this framework',
    );
    expect(screen.getByTestId('skill-form-drawer')).toBeInTheDocument();
    expect((screen.getByTestId('skill-code-input') as HTMLInputElement).value).toBe('SKL-DATA-02');

    fireEvent.click(screen.getByTestId('skill-form-cancel-btn'));

    // Tab 3 Audit Trail
    fireEvent.click(screen.getByTestId('tab-change-history'));
    expect(await screen.findByTestId('audit-log-item-log-1')).toHaveTextContent('GRP-AI');
    expect(screen.getByTestId('audit-log-item-log-1')).toHaveTextContent('EMP-ADMIN-01');
  });
});
