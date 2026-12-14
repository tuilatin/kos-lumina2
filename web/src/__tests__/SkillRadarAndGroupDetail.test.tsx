import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SkillRadarChart, {
  CustomRadarTooltip,
  type SkillRadarItem,
} from '../components/skill-dashboard/SkillRadarChart';
import CapabilityGroupDetailSection from '../components/skill-dashboard/CapabilityGroupDetailSection';
import SkillDashboard from '../pages/SkillDashboard';
import type {
  CapabilityGroupDetailResponse,
  SkillDashboardResponse,
} from '../types/skillDashboard';

// Mock api client
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock('../lib/api', () => ({
  default: {
    get: mocks.get,
  },
}));

describe('SD-23: SkillRadarChart Component', () => {
  const mockRadarData: SkillRadarItem[] = [
    {
      groupId: 'grp-data',
      groupName: 'Data Engineering',
      targetLevel: 3.5,
      actualLevel: 2.8,
      gap: -0.7,
    },
    {
      groupId: 'grp-ai',
      groupName: 'Agentic AI & FDE',
      targetLevel: 3.5,
      actualLevel: 2.2,
      gap: -1.3,
    },
    {
      groupId: 'grp-swe',
      groupName: 'Software Engineering',
      targetLevel: 3.0,
      actualLevel: 3.2,
      gap: 0.2,
    },
    {
      groupId: 'grp-arch',
      groupName: 'Solution Architecture',
      targetLevel: 4.0,
      actualLevel: 3.0,
      gap: -1.0,
    },
    {
      groupId: 'grp-mvp',
      groupName: 'MVP Delivery',
      targetLevel: 3.0,
      actualLevel: null,
      gap: null,
    },
  ];

  it('renders Empty State when radar array is empty', () => {
    render(
      <SkillRadarChart
        radar={[]}
        selectedGroupId={null}
        onSelectGroup={vi.fn()}
        year={2026}
        quarter="Q2"
      />
    );

    expect(screen.getByTestId('skill-radar-empty')).toBeInTheDocument();
    expect(screen.getByText('No assessment data for Radar Chart')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Complete skill assessments for this period to visualize Target vs. Actual competency levels.'
      )
    ).toBeInTheDocument();
  });

  it('renders Empty State when all elements have actualLevel === null', () => {
    const unassessedRadar: SkillRadarItem[] = [
      {
        groupId: 'grp-1',
        groupName: 'DevOps',
        targetLevel: 3.0,
        actualLevel: null,
        gap: null,
      },
      {
        groupId: 'grp-2',
        groupName: 'Design Systems',
        targetLevel: 4.0,
        actualLevel: null,
        gap: null,
      },
    ];

    render(
      <SkillRadarChart
        radar={unassessedRadar}
        selectedGroupId={null}
        onSelectGroup={vi.fn()}
        year={2026}
        quarter="Q2"
      />
    );

    expect(screen.getByTestId('skill-radar-empty')).toBeInTheDocument();
    expect(screen.getByText('No assessment data for Radar Chart')).toBeInTheDocument();
  });

  it('renders radar chart header, legend, and standard scale 0–5 description', () => {
    render(
      <SkillRadarChart
        radar={mockRadarData}
        selectedGroupId={null}
        onSelectGroup={vi.fn()}
        year={2026}
        quarter="Q2"
      />
    );

    expect(screen.getByTestId('skill-radar-chart')).toBeInTheDocument();
    expect(screen.getByText('Radar Chart: Target vs Actual Level')).toBeInTheDocument();
    expect(screen.getByText('Target Level')).toBeInTheDocument();
    expect(screen.getByText('Actual Level')).toBeInTheDocument();
  });

  it('calls onSelectGroup when a quick-select pill or axis tick is clicked', () => {
    const handleSelect = vi.fn();
    render(
      <SkillRadarChart
        radar={mockRadarData}
        selectedGroupId={null}
        onSelectGroup={handleSelect}
        year={2026}
        quarter="Q2"
      />
    );

    // Click quick select pill for AI group
    const aiPill = screen.getByTestId('radar-group-pill-grp-ai');
    expect(aiPill).toBeInTheDocument();
    fireEvent.click(aiPill);
    expect(handleSelect).toHaveBeenCalledWith('grp-ai');

    // Click axis tick for SWE group
    const sweTick = screen.getByTestId('radar-group-tick-grp-swe');
    expect(sweTick).toBeInTheDocument();
    fireEvent.click(sweTick);
    expect(handleSelect).toHaveBeenCalledWith('grp-swe');
  });

  it('highlights the selected group in quick select pills and radar tick', () => {
    render(
      <SkillRadarChart
        radar={mockRadarData}
        selectedGroupId="grp-ai"
        onSelectGroup={vi.fn()}
        year={2026}
        quarter="Q2"
      />
    );

    const aiPill = screen.getByTestId('radar-group-pill-grp-ai');
    expect(aiPill).toHaveClass('bg-indigo-600');

    const aiTick = screen.getByTestId('radar-group-tick-grp-ai');
    expect(aiTick.textContent).toContain('Agentic AI & FDE');
    expect(aiTick.textContent).toContain('Actual 2.2 / Target 3.5');
  });

  it('renders CustomRadarTooltip with Target, Actual, and Gap details', () => {
    const item: SkillRadarItem = {
      groupId: 'grp-ai',
      groupName: 'Agentic AI & FDE',
      targetLevel: 3.5,
      actualLevel: 2.2,
      gap: -1.3,
    };

    render(
      <CustomRadarTooltip
        active={true}
        payload={[{ payload: item }]}
        year={2026}
        quarter="Q2"
      />
    );

    expect(screen.getByTestId('radar-tooltip-grp-ai')).toBeInTheDocument();
    expect(screen.getByText('Agentic AI & FDE')).toBeInTheDocument();
    expect(screen.getByText('(2026 - Q2) ↓')).toBeInTheDocument();
    expect(screen.getByText('3.5')).toBeInTheDocument();
    expect(screen.getByText('2.2')).toBeInTheDocument();
    expect(screen.getByText('-1.3')).toBeInTheDocument();
  });
});

describe('SD-24: CapabilityGroupDetailSection Component', () => {
  const mockDetailResponse: CapabilityGroupDetailResponse = {
    period: { year: 2026, quarter: 'Q2' },
    group: {
      id: 'grp-ai',
      frameworkId: 'fw-1',
      code: 'GRP-AI',
      name: 'Agentic AI & FDE',
      description: 'Generative AI and forward deployed engineering competencies',
      targetLevel: 3.5,
      actualLevel: 2.2,
      gap: -1.3,
      employeeCount: 4,
      activeSkillCount: 4,
      lastAssessmentAt: '2026-06-15T10:00:00.000Z',
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      period: { year: 2026, quarter: 'Q2' },
    },
    skills: [
      {
        id: 'sk-llm',
        groupId: 'grp-ai',
        code: 'LLM',
        name: 'LLM Architectures',
        description: null,
        targetLevel: 4.0,
        status: 'ACTIVE',
        displayOrder: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    employees: [],
    levelDistribution: [
      { level: 0, count: 0 },
      { level: 1, count: 1 },
      { level: 2, count: 2 },
      { level: 3, count: 1 },
      { level: 4, count: 0 },
      { level: 5, count: 0 },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches group details with year and quarter, displaying headers and period badge', async () => {
    mocks.get.mockResolvedValueOnce({ data: mockDetailResponse });

    render(
      <CapabilityGroupDetailSection
        groupId="grp-ai"
        selectedGroup={mockDetailResponse.group}
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard/groups/grp-ai', {
        params: { year: 2026, quarter: 'Q2' },
      });
    });

    expect(await screen.findByTestId('group-detail-name')).toHaveTextContent('Agentic AI & FDE');
    expect(screen.getByTestId('group-detail-period-badge')).toHaveTextContent('Period: 2026 - Q2');
    expect(screen.getByTestId('group-detail-description')).toHaveTextContent(
      'Generative AI and forward deployed engineering competencies'
    );
  });

  it('renders 4 KPI overview cards with Target, Actual, Gap (in red if negative), and Employees', async () => {
    mocks.get.mockResolvedValueOnce({
      data: {
        ...mockDetailResponse,
        group: {
          ...mockDetailResponse.group,
          inactiveSkillCount: 1,
          lastUpdatedAt: '2026-06-15T10:00:00.000Z',
          lastUpdatedBy: 'Demo Admin',
          lastUpdatedByRole: 'Admin',
        },
      },
    });

    render(
      <CapabilityGroupDetailSection
        groupId="grp-ai"
        selectedGroup={mockDetailResponse.group}
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('kpi-target-level')).toHaveTextContent('3.5');
      expect(screen.getByTestId('kpi-actual-level')).toHaveTextContent('2.2');
      expect(screen.getByTestId('kpi-skill-gap')).toHaveTextContent('-1.3');
      expect(screen.getByTestId('kpi-assessed-employees')).toHaveTextContent('4 members');
    });

    // Check negative gap color
    expect(screen.getByTestId('kpi-skill-gap')).toHaveClass('text-red-600');
    expect(screen.getByText('Training priority')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-active-skills')).toHaveTextContent('4 skills');
    expect(screen.getByText('+1 inactive skill')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-last-updated-by')).toHaveTextContent('by Demo Admin (Admin)');
  });

  it('renders Level Distribution & Standard Reference Scale (0 – 5) with 6 level pills and Not Assessed pill', async () => {
    mocks.get.mockResolvedValueOnce({ data: mockDetailResponse });

    render(
      <CapabilityGroupDetailSection
        groupId="grp-ai"
        selectedGroup={mockDetailResponse.group}
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(
        screen.getByText('Level Distribution & Standard Reference Scale (0 – 5)')
      ).toBeInTheDocument();
    });

    expect(screen.getByTestId('level-distribution-count-0')).toHaveTextContent('0Unaware (0)');
    expect(screen.getByTestId('level-distribution-count-1')).toHaveTextContent('1Beginner (1)');
    expect(screen.getByTestId('level-distribution-count-2')).toHaveTextContent('2Capable (2)');
    expect(screen.getByTestId('level-distribution-count-3')).toHaveTextContent('3Proficient (1)');
    expect(screen.getByTestId('level-distribution-count-4')).toHaveTextContent('4Master (0)');
    expect(screen.getByTestId('level-distribution-count-5')).toHaveTextContent('5Cross-team Ref (0)');
    expect(screen.getByTestId('level-distribution-not-assessed')).toHaveTextContent('-Not Assessed');
    expect(screen.getByTestId('level-distribution-count-0')).toHaveClass('text-gray-700');
    expect(screen.getByTestId('level-distribution-count-1')).toHaveClass('text-orange-700');
    expect(screen.getByTestId('level-distribution-count-2')).toHaveClass('text-amber-800');
    expect(screen.getByTestId('level-distribution-count-3')).toHaveClass('text-blue-700');
    expect(screen.getByTestId('level-distribution-count-4')).toHaveClass('text-emerald-700');
    expect(screen.getByTestId('level-distribution-count-5')).toHaveClass('text-indigo-700');
  });

  it('renders group-skill-matrix-slot and supports custom children for SD-25', async () => {
    mocks.get.mockResolvedValueOnce({ data: mockDetailResponse });

    render(
      <CapabilityGroupDetailSection
        groupId="grp-ai"
        selectedGroup={mockDetailResponse.group}
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      >
        <div data-testid="mock-employee-skill-matrix">Employee Skill Matrix SD-25 Component</div>
      </CapabilityGroupDetailSection>
    );

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard/groups/grp-ai', {
        params: { year: 2026, quarter: 'Q2' },
      });
    });

    expect(await screen.findByTestId('group-skill-matrix-slot')).toBeInTheDocument();
    expect(screen.getByTestId('mock-employee-skill-matrix')).toBeInTheDocument();
    expect(screen.getByText('Employee Skill Matrix SD-25 Component')).toBeInTheDocument();
  });

  it('calls onClose when Close Detail button is clicked', async () => {
    mocks.get.mockResolvedValueOnce({ data: mockDetailResponse });
    const handleClose = vi.fn();

    render(
      <CapabilityGroupDetailSection
        groupId="grp-ai"
        selectedGroup={mockDetailResponse.group}
        year={2026}
        quarter="Q2"
        onClose={handleClose}
      />
    );

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard/groups/grp-ai', {
        params: { year: 2026, quarter: 'Q2' },
      });
    });

    const closeBtn = await screen.findByTestId('close-group-detail-button');
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});

describe('SD-23 & SD-24: SkillDashboard Page Integration', () => {
  const mockDashboardData: SkillDashboardResponse = {
    period: { year: 2026, quarter: 'Q2' },
    groups: [
      {
        id: 'grp-ai',
        frameworkId: 'fw-1',
        code: 'GRP-AI',
        name: 'Agentic AI & FDE',
        description: 'Generative AI competencies',
        targetLevel: 3.5,
        status: 'ACTIVE',
        displayOrder: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        period: { year: 2026, quarter: 'Q2' },
        actualLevel: 2.2,
        gap: -1.3,
        employeeCount: 4,
        lastAssessmentAt: '2026-06-15T10:00:00.000Z',
      },
    ],
    radar: [
      {
        groupId: 'grp-ai',
        groupName: 'Agentic AI & FDE',
        targetLevel: 3.5,
        actualLevel: 2.2,
        gap: -1.3,
      },
    ],
    updatedAt: '2026-06-15T10:00:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/skill-dashboard') {
        return Promise.resolve({ data: mockDashboardData });
      }
      if (url.startsWith('/api/skill-dashboard/groups/')) {
        return Promise.resolve({
          data: {
            period: { year: 2026, quarter: 'Q2' },
            group: {
              ...mockDashboardData.groups[0],
              activeSkillCount: 3,
            },
            skills: [],
            employees: [],
            levelDistribution: [
              { level: 0, count: 0 },
              { level: 1, count: 0 },
              { level: 2, count: 2 },
              { level: 3, count: 2 },
              { level: 4, count: 0 },
              { level: 5, count: 0 },
            ],
          },
        });
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });
  });

  it('renders Radar Chart inside skill-radar-chart-slot and mounts CapabilityGroupDetailSection on group select', async () => {
    render(<SkillDashboard />);

    // Wait for initial dashboard load - detail modal is hidden until a group is clicked in Capability Group Summary
    expect(await screen.findByTestId('skill-radar-chart')).toBeInTheDocument();
    expect(screen.queryByTestId('capability-group-detail-section')).not.toBeInTheDocument();

    // Select group via Capability Group Summary table row
    const groupRow = screen.getByTestId('capability-group-row-grp-ai');
    fireEvent.click(groupRow);

    // Detail view replaces overview grid with selected group data
    expect(await screen.findByTestId('capability-group-detail-section')).toBeInTheDocument();
    expect(screen.queryByTestId('skill-overview-grid')).not.toBeInTheDocument();
    expect(screen.getByTestId('group-detail-name')).toHaveTextContent('Agentic AI & FDE');

    // Close detail view returns to Skill Dashboard overview
    const closeBtn = screen.getByTestId('close-group-detail-button');
    fireEvent.click(closeBtn);

    expect(screen.queryByTestId('capability-group-detail-section')).not.toBeInTheDocument();
    expect(await screen.findByTestId('skill-overview-grid')).toBeInTheDocument();
  });

  it('renders error state instead of preview data when API endpoint returns 404 Route Not Found', async () => {
    const routeNotFoundError = {
      response: {
        status: 404,
        data: { error: { message: 'Route GET /api/skill-dashboard not found' } },
      },
      message: 'Request failed with status code 404',
    };

    mocks.get.mockRejectedValueOnce(routeNotFoundError);

    render(<SkillDashboard />);

    expect(await screen.findByTestId('skill-dashboard-error')).toBeInTheDocument();
    expect(screen.queryByTestId('skill-overview-grid')).not.toBeInTheDocument();
  });

  it('CapabilityGroupDetailSection renders error state instead of preview data when detail route returns 404', async () => {
    const detail404Error = {
      response: {
        status: 404,
        data: { error: { message: 'Route GET /api/skill-dashboard/groups/grp-ai not found' } },
      },
      message: 'Request failed with status code 404',
    };

    mocks.get.mockRejectedValueOnce(detail404Error);

    render(
      <CapabilityGroupDetailSection
        groupId="grp-ai"
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      />
    );

    expect(
      await screen.findByText('Route GET /api/skill-dashboard/groups/grp-ai not found'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('group-detail-error')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-target-level')).toHaveTextContent('-');
  });
});
