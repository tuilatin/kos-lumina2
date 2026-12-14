import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from '../components/layout/Sidebar';
import Topbar from '../components/layout/Topbar';
import PermissionGate from '../components/common/PermissionGate';
import SkillDashboard, { getDefaultQuarter, getDefaultYear } from '../pages/SkillDashboard';
import type {
  CapabilityGroupDetailResponse,
  SkillDashboardOverviewResponse,
  SkillDetailResponse,
} from '../types/skillDashboard';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  user: { fullName: 'Test User', role: 'Admin' },
  canReadSkillDashboard: true,
  canWriteSkillDashboard: true,
  isLoading: false,
}));

vi.mock('../lib/api', () => ({
  default: {
    get: mocks.get,
    post: mocks.post,
  },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: mocks.user,
    isLoading: mocks.isLoading,
    isAdmin: mocks.user.role === 'Admin',
    can: (resource: string, action: string) => {
      if (resource === 'skill-dashboard') {
        return mocks.canReadSkillDashboard &&
          (action === 'read' || (action === 'write' && mocks.canWriteSkillDashboard));
      }
      return true;
    },
    logout: vi.fn(),
  }),
}));

describe('SD-20: Route & Menu Navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user.role = 'Admin';
    mocks.canReadSkillDashboard = true;
    mocks.canWriteSkillDashboard = true;
    mocks.isLoading = false;
  });

  it('displays Skill Dashboard menu item in Sidebar when user has read permission (Admin/PMO)', () => {
    mocks.canReadSkillDashboard = true;
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );

    const skillDashboardLink = screen.getByRole('link', { name: /skill dashboard/i });
    expect(skillDashboardLink).toBeInTheDocument();
    expect(skillDashboardLink).toHaveAttribute('href', '/skill-dashboard');
  });

  it('hides Skill Dashboard menu item in Sidebar when user does not have permission (Employee/PM)', () => {
    mocks.canReadSkillDashboard = false;
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );

    expect(screen.queryByRole('link', { name: /skill dashboard/i })).not.toBeInTheDocument();
  });

  it('shows breadcrumb labels for /skill-dashboard on Topbar', () => {
    render(
      <MemoryRouter initialEntries={['/skill-dashboard']}>
        <Topbar />
      </MemoryRouter>
    );

    expect(screen.getByText('Resource Planning')).toBeInTheDocument();
    expect(screen.getByText('Skill Dashboard')).toBeInTheDocument();
  });

  it('shows nested breadcrumb with clickable Skill Dashboard link on /skill-dashboard/groups/:groupId', () => {
    render(
      <MemoryRouter initialEntries={['/skill-dashboard/groups/grp-data?year=2026&quarter=Q4']}>
        <Topbar />
      </MemoryRouter>
    );

    expect(screen.getByText('Resource Planning')).toBeInTheDocument();
    const skillDashboardLink = screen.getByRole('link', { name: 'Skill Dashboard' });
    expect(skillDashboardLink).toHaveAttribute('href', '/skill-dashboard');
    expect(screen.getByText('Capability Group Details')).toBeInTheDocument();
  });

  it('allows access to SkillDashboard when PermissionGate check passes', () => {
    mocks.canReadSkillDashboard = true;
    mocks.get.mockReturnValue(new Promise(() => {})); // pending

    render(
      <MemoryRouter>
        <PermissionGate resource="skill-dashboard">
          <SkillDashboard />
        </PermissionGate>
      </MemoryRouter>
    );

    expect(screen.queryByText(/access denied/i)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Skill Dashboard' })).toBeInTheDocument();
  });

  it('renders Access Denied state when PermissionGate blocks unauthorized user', () => {
    mocks.canReadSkillDashboard = false;

    render(
      <MemoryRouter>
        <PermissionGate resource="skill-dashboard">
          <SkillDashboard />
        </PermissionGate>
      </MemoryRouter>
    );

    expect(screen.getByText('Access Denied')).toBeInTheDocument();
    expect(screen.getByText("You don't have permission to view this page.")).toBeInTheDocument();
  });
});

describe('SD-21: Year/Quarter Filters & Page State Management', () => {
  const currentYear = getDefaultYear();
  const currentQuarter = getDefaultQuarter();

  const mockOverviewData: SkillDashboardOverviewResponse = {
    period: { year: currentYear, quarter: currentQuarter },
    groups: [
      {
        id: 'group-1',
        frameworkId: 'fw-1',
        code: 'ENG',
        name: 'Engineering',
        description: null,
        targetLevel: 3,
        status: 'ACTIVE',
        displayOrder: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        period: { year: currentYear, quarter: currentQuarter },
        actualLevel: 2.8,
        gap: -0.2,
        employeeCount: 5,
        lastAssessmentAt: '2026-03-01T00:00:00.000Z',
      },
    ],
    radar: [
      {
        groupId: 'group-1',
        groupName: 'Engineering',
        targetLevel: 3,
        actualLevel: 2.8,
        gap: -0.2,
      },
    ],
    updatedAt: '2026-03-01T00:00:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user.role = 'Admin';
    mocks.canReadSkillDashboard = true;
    mocks.canWriteSkillDashboard = true;
    mocks.get.mockResolvedValue({ data: mockOverviewData });
    mocks.post.mockResolvedValue({ data: { year: currentYear, quarter: currentQuarter, isLocked: true } });
  });

  it('computes correct default quarter based on month', () => {
    expect(getDefaultQuarter(new Date(2026, 0, 15))).toBe('Q1');
    expect(getDefaultQuarter(new Date(2026, 2, 31))).toBe('Q1');
    expect(getDefaultQuarter(new Date(2026, 3, 1))).toBe('Q2');
    expect(getDefaultQuarter(new Date(2026, 5, 30))).toBe('Q2');
    expect(getDefaultQuarter(new Date(2026, 6, 1))).toBe('Q3');
    expect(getDefaultQuarter(new Date(2026, 8, 30))).toBe('Q3');
    expect(getDefaultQuarter(new Date(2026, 9, 1))).toBe('Q4');
    expect(getDefaultQuarter(new Date(2026, 11, 31))).toBe('Q4');
  });

  it('fetches dashboard data for default year and quarter on initial render', async () => {
    render(<SkillDashboard />);

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard', {
        params: { year: currentYear, quarter: currentQuarter },
      });
    });

    expect(await screen.findByTestId('skill-overview-grid')).toBeInTheDocument();
  });

  it('clears previous data and shows loading when switching quarter or year', async () => {
    let resolveFirstRequest: (value: { data: SkillDashboardOverviewResponse }) => void;
    mocks.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirstRequest = resolve;
        })
    );

    render(<SkillDashboard />);

    expect(screen.getByTestId('skill-dashboard-loading')).toBeInTheDocument();

    // Resolve first request
    resolveFirstRequest!({ data: mockOverviewData });
    expect(await screen.findByTestId('skill-overview-grid')).toBeInTheDocument();

    // Prepare delayed second request
    let resolveSecondRequest: (value: { data: SkillDashboardOverviewResponse }) => void;
    mocks.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSecondRequest = resolve;
        })
    );

    // Switch quarter to Q1 (or Q2 if default is Q1)
    const targetQuarter = currentQuarter === 'Q1' ? 'Q2' : 'Q1';
    fireEvent.click(screen.getByTestId(`skill-quarter-${targetQuarter}`));

    // Old grid data must be cleared immediately, loading state must show
    expect(screen.queryByTestId('skill-overview-grid')).not.toBeInTheDocument();
    expect(screen.getByTestId('skill-dashboard-loading')).toBeInTheDocument();

    expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard', {
      params: { year: currentYear, quarter: targetQuarter },
    });

    // Resolve second request
    resolveSecondRequest!({
      data: {
        ...mockOverviewData,
        period: { year: currentYear, quarter: targetQuarter },
      },
    });

    expect(await screen.findByTestId('skill-overview-grid')).toBeInTheDocument();
  });

  it('calls API with selected year when year filter changes', async () => {
    render(<SkillDashboard />);
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(1));

    const yearSelect = screen.getByTestId('skill-year-select');
    const newYear = currentYear - 1;

    fireEvent.change(yearSelect, { target: { value: String(newYear) } });

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard', {
        params: { year: newYear, quarter: currentQuarter },
      });
    });
  });

  it('lets PMO request an unlock through Admin notifications without unlocking directly', async () => {
    mocks.user.role = 'PMO';
    mocks.get.mockResolvedValueOnce({
      data: { ...mockOverviewData, periodLock: { isLocked: true } },
    });
    render(<SkillDashboard />);

    await screen.findByTestId('skill-overview-grid');
    fireEvent.click(screen.getByRole('button', { name: `Unlock ${currentQuarter}` }));

    expect(screen.getByText('You do not have permission to unlock this period. Only an Admin can unlock it.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('request-unlock-quarter'));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(
      `/api/skill-dashboard/periods/${currentYear}/${currentQuarter}/unlock-request`,
    ));
    expect(mocks.post).not.toHaveBeenCalledWith(
      `/api/skill-dashboard/periods/${currentYear}/${currentQuarter}/unlock`,
    );
    expect(await screen.findByRole('status')).toHaveTextContent('was sent to Admin notifications');
  });

  it('shows only one plus sign in the Add Assessment button label', async () => {
    render(<SkillDashboard />);

    const addAssessmentButton = await screen.findByTestId('add-assessment-button');
    expect(addAssessmentButton).toHaveTextContent('Add Assessment');
    expect(addAssessmentButton).not.toHaveTextContent('+ Add Assessment');
  });

  it('renders empty state when dashboardData has no groups or hasData is false', async () => {
    mocks.get.mockResolvedValueOnce({
      data: {
        period: { year: currentYear, quarter: currentQuarter },
        groups: [],
        radar: [],
        updatedAt: null,
      },
    });

    render(<SkillDashboard />);

    expect(await screen.findByTestId('skill-dashboard-empty')).toBeInTheDocument();
    expect(screen.getByText('No assessment data available')).toBeInTheDocument();
    expect(
      screen.getByText(`No competency assessment data found for ${currentQuarter} ${currentYear}.`)
    ).toBeInTheDocument();
  });

  it('renders API error state and allows retry', async () => {
    mocks.get.mockRejectedValueOnce(new Error('Network connection interrupted'));

    render(<SkillDashboard />);

    expect(await screen.findByTestId('skill-dashboard-error')).toBeInTheDocument();
    expect(screen.getByText('API ERROR STATE')).toBeInTheDocument();
    expect(screen.getByText('Unable to load Skill Dashboard data')).toBeInTheDocument();
    expect(screen.getByText(/An error occurred while connecting to the server\./i)).toBeInTheDocument();
    expect(screen.getByText('Year:')).toBeInTheDocument();
    expect(screen.getByText('Quarter:')).toBeInTheDocument();

    const retryBtn = screen.getByRole('button', { name: /retry/i });
    expect(retryBtn).toBeInTheDocument();

    // Now mock success for retry
    mocks.get.mockResolvedValueOnce({ data: mockOverviewData });
    fireEvent.click(retryBtn);

    expect(await screen.findByTestId('skill-overview-grid')).toBeInTheDocument();
    expect(screen.queryByTestId('skill-dashboard-error')).not.toBeInTheDocument();
  });

  it('correctly derives hasData and displays overview grid when groups is non-empty', async () => {
    mocks.get.mockResolvedValueOnce({
      data: mockOverviewData,
    });

    render(<SkillDashboard />);

    expect(await screen.findByTestId('skill-overview-grid')).toBeInTheDocument();
    expect(screen.queryByTestId('skill-dashboard-empty')).not.toBeInTheDocument();
  });

  it('opens the assessment form and locks/unlocks the selected quarter through the header actions', async () => {
    render(<SkillDashboard />);

    await screen.findByTestId('skill-overview-grid');
    fireEvent.click(screen.getByTestId('add-assessment-button'));
    expect(await screen.findByRole('heading', { name: 'Add Skill Assessment' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Lock Quarter/ }));
    expect(screen.getByText(/Confirm Quarterly Data Lock/)).toBeInTheDocument();
    mocks.get.mockResolvedValueOnce({
      data: {
        ...mockOverviewData,
        periodLock: { year: currentYear, quarter: currentQuarter, isLocked: true, lockedAt: '2026-03-01T00:00:00.000Z', lockedBy: 'admin-1' },
      },
    });
    fireEvent.click(screen.getByTestId('confirm-lock-quarter'));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        `/api/skill-dashboard/periods/${currentYear}/${currentQuarter}/lock`,
      );
      expect(screen.getByTestId('add-assessment-button')).toBeDisabled();
    });

    expect(screen.getByRole('button', { name: /^Unlock/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Unlock/ }));
    expect(screen.getByText(/Confirm Quarterly Data Unlock/)).toBeInTheDocument();
    expect(screen.getByTestId('add-assessment-button')).toBeDisabled();
    mocks.get.mockResolvedValueOnce({
      data: {
        ...mockOverviewData,
        periodLock: { year: currentYear, quarter: currentQuarter, isLocked: false, lockedAt: null, lockedBy: null },
      },
    });
    fireEvent.click(screen.getByTestId('confirm-unlock-quarter'));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        `/api/skill-dashboard/periods/${currentYear}/${currentQuarter}/unlock`,
      );
      expect(screen.getByTestId('add-assessment-button')).toBeEnabled();
    });
  });

  it('opens the assessment form with the group or skill preselected from detail actions', async () => {
    const sampleOverview: SkillDashboardOverviewResponse = {
      period: { year: currentYear, quarter: currentQuarter },
      periodLock: { year: currentYear, quarter: currentQuarter, isLocked: false, lockedAt: null, lockedBy: null },
      groups: [
        {
          id: 'grp-data',
          frameworkId: 'fw-1',
          code: 'GRP-DATA',
          name: 'Data Engineering',
          description: 'Core data pipelines',
          targetLevel: 3,
          status: 'ACTIVE',
          displayOrder: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          period: { year: currentYear, quarter: currentQuarter },
          actualLevel: 3.1,
          gap: 0.1,
          employeeCount: 4,
          lastAssessmentAt: '2026-03-01T00:00:00.000Z',
        },
      ],
      radar: [
        { groupId: 'grp-data', groupName: 'Data Engineering', targetLevel: 3, actualLevel: 3.1, gap: 0.1 },
      ],
      updatedAt: '2026-03-01T00:00:00.000Z',
    };

    const sampleSkill = {
      id: 'sk-sql',
      groupId: 'grp-data',
      code: 'SKL-SQL',
      name: 'SQL & Query Optimization',
      description: 'Complex queries',
      targetLevel: 4,
      status: 'ACTIVE' as const,
      displayOrder: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const sampleGroupDetail: CapabilityGroupDetailResponse = {
      period: { year: currentYear, quarter: currentQuarter },
      group: { ...sampleOverview.groups[0], activeSkillCount: 1 },
      skills: [sampleSkill],
      employees: [
        {
          employee: { id: 'emp-1', fullName: 'Alex Rivera', jobTitle: 'Data Engineer' },
          skills: [{ skillId: 'sk-sql', level: 4 }],
          averageLevel: 4,
        },
      ],
      levelDistribution: [
        { level: 0, count: 0 },
        { level: 1, count: 0 },
        { level: 2, count: 0 },
        { level: 3, count: 0 },
        { level: 4, count: 1 },
        { level: 5, count: 0 },
      ],
    };

    const sampleSkillDetail: SkillDetailResponse = {
      period: { year: currentYear, quarter: currentQuarter },
      skill: sampleSkill,
      group: { id: 'grp-data', code: 'GRP-DATA', name: 'Data Engineering' },
      metrics: {
        targetLevel: 4,
        actualLevel: 4,
        gap: 0,
        employeeCount: 1,
        lastAssessmentAt: '2026-03-01T00:00:00.000Z',
        totalGroupEmployees: 1,
      },
      levelDistribution: sampleGroupDetail.levelDistribution!,
      assessments: [],
    };

    mocks.get.mockImplementation((path: string) => {
      if (path === '/api/skill-dashboard') {
        return Promise.resolve({ data: sampleOverview });
      }
      if (path === '/api/skill-dashboard/groups') {
        return Promise.resolve({ data: [{ ...sampleOverview.groups[0], skills: [sampleSkill] }] });
      }
      if (path === '/api/employees') {
        return Promise.resolve({ data: [{ id: 'emp-1', fullName: 'Alex Rivera', jobTitle: 'Data Engineer', endDate: null }] });
      }
      if (path.startsWith('/api/skill-dashboard/groups/')) {
        return Promise.resolve({ data: sampleGroupDetail });
      }
      if (path.startsWith('/api/skill-dashboard/skills/')) {
        return Promise.resolve({ data: sampleSkillDetail });
      }
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });

    render(<SkillDashboard />);
    expect(await screen.findByTestId('skill-overview-grid')).toBeInTheDocument();
    // Capability Group Details must stay hidden until a row in Capability Group Summary is clicked
    expect(screen.queryByTestId('group-detail-name')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('capability-group-row-grp-data'));
    await screen.findByTestId('group-detail-name');

    fireEvent.click(screen.getByTestId('assess-member-button'));
    expect(await screen.findByRole('heading', { name: 'Add Skill Assessment' })).toBeInTheDocument();
    expect(screen.getByLabelText('Capability Group *')).toHaveValue('grp-data');
    expect(screen.getByLabelText('Assessment Year *')).toHaveValue(String(currentYear));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    fireEvent.click(screen.getByTestId('skill-column-header-sk-sql'));
    fireEvent.click(await screen.findByTestId('add-skill-assessment-button'));
    expect(await screen.findByRole('heading', { name: 'Add Skill Assessment' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText('Capability Group *')).toHaveValue('grp-data');
      expect(screen.getByLabelText('Skill in Group *')).toHaveValue('sk-sql');
    });
  });
});

