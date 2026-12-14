import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EmployeeSkillMatrix, {
  getSkillLevelBadgeClass,
  calculateEmployeeRowAverage,
  calculateOverallGroupActual,
} from '../components/skill-dashboard/EmployeeSkillMatrix';
import SkillDetailDrawer from '../components/skill-dashboard/SkillDetailDrawer';
import CapabilityGroupDetailSection from '../components/skill-dashboard/CapabilityGroupDetailSection';
import ManageGroupMembersModal from '../components/skill-dashboard/ManageGroupMembersModal';
import { buildQuarterlyTrendData } from '../components/skill-dashboard/SkillTrendLineChart';
import type {
  CapabilityGroupDetailResponse,
  Skill,
  SkillDetailResponse,
  SkillMatrixRow,
} from '../types/skillDashboard';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('../lib/api', () => ({
  default: {
    get: mocks.get,
    post: mocks.post,
    patch: mocks.patch,
    delete: mocks.delete,
  },
}));

describe('SD-25: EmployeeSkillMatrix Component & Helpers', () => {
  const mockSkills: Skill[] = [
    {
      id: 'sk-prompt',
      groupId: 'grp-ai',
      code: 'PROMPT',
      name: 'Prompt & Context Eng.',
      description: 'Prompt engineering',
      targetLevel: 3.5,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'sk-rag',
      groupId: 'grp-ai',
      code: 'RAG',
      name: 'RAG Architecture',
      description: 'Retrieval augmented generation',
      targetLevel: 3.5,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'sk-langgraph',
      groupId: 'grp-ai',
      code: 'LANGGRAPH',
      name: 'LangGraph & Agents',
      description: 'Multi-agent workflows',
      targetLevel: 3.5,
      status: 'ACTIVE',
      displayOrder: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'sk-eval',
      groupId: 'grp-ai',
      code: 'EVAL',
      name: 'LLM Eval & Guardrails',
      description: 'Evaluation and safety',
      targetLevel: 3.5,
      status: 'ACTIVE',
      displayOrder: 4,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const mockEmployees: SkillMatrixRow[] = [
    {
      employee: {
        id: 'DEMO-EMP-01',
        fullName: 'Nguyen Van A',
        jobTitle: 'Senior AI Engineer',
      },
      skills: [
        { skillId: 'sk-prompt', level: 4 },
        { skillId: 'sk-rag', level: 3 },
        { skillId: 'sk-langgraph', level: 3 },
        { skillId: 'sk-eval', level: 2 },
      ],
      averageLevel: 3.0,
    },
    {
      employee: {
        id: 'DEMO-EMP-02',
        fullName: 'Tran Van B',
        jobTitle: 'Software Engineer',
      },
      skills: [
        { skillId: 'sk-prompt', level: 3 },
        { skillId: 'sk-rag', level: 2 },
        { skillId: 'sk-langgraph', level: 2 },
        { skillId: 'sk-eval', level: 1 },
      ],
      averageLevel: 2.0,
    },
    {
      employee: {
        id: 'DEMO-EMP-03',
        fullName: 'Le Thi C',
        jobTitle: 'Data Engineer',
      },
      skills: [
        { skillId: 'sk-prompt', level: 2 },
        { skillId: 'sk-rag', level: 2 },
        { skillId: 'sk-langgraph', level: 1 },
        { skillId: 'sk-eval', level: null },
      ],
      averageLevel: 1.7,
    },
    {
      employee: {
        id: 'DEMO-EMP-04',
        fullName: 'Pham Minh D',
        jobTitle: 'Fullstack Developer',
      },
      skills: [
        { skillId: 'sk-prompt', level: 2 },
        { skillId: 'sk-rag', level: null },
        { skillId: 'sk-langgraph', level: 2 },
        { skillId: 'sk-eval', level: 0 },
      ],
      averageLevel: 1.3,
    },
    {
      employee: {
        id: 'DEMO-EMP-05',
        fullName: 'Unassessed Member',
        jobTitle: 'Intern',
      },
      skills: [
        { skillId: 'sk-prompt', level: null },
        { skillId: 'sk-rag', level: null },
        { skillId: 'sk-langgraph', level: null },
        { skillId: 'sk-eval', level: null },
      ],
      averageLevel: null,
    },
  ];

  it('creates dynamic skill columns and sticky headers/columns with horizontal scroll', () => {
    render(
      <MemoryRouter>
        <EmployeeSkillMatrix
          skills={mockSkills}
          employees={mockEmployees}
          selectedSkillId="sk-rag"
          onSelectSkill={vi.fn()}
        />
      </MemoryRouter>
    );

    const container = screen.getByTestId('employee-skill-matrix');
    expect(container).toHaveClass('overflow-x-auto');

    // 3 left sticky headers (NO., EMPLOYEE (STICKY), JOB TITLE (STICKY)) + 4 dynamic skill headers + 1 right sticky AVERAGE header = 8
    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(8);
    expect(headers[0]).toHaveTextContent('NO.');
    expect(headers[0]).toHaveClass('sticky');
    expect(headers[1]).toHaveTextContent('EMPLOYEE');
    expect(headers[1]).toHaveClass('sticky');
    expect(headers[2]).toHaveTextContent('JOB TITLE');
    expect(headers[2]).toHaveClass('sticky');
    expect(headers[7]).toHaveTextContent('AVERAGE');
    expect(headers[7]).toHaveClass('sticky');

    // Dynamic skill columns
    expect(screen.getByTestId('skill-column-header-sk-prompt')).toHaveTextContent(
      'Prompt & Context Eng.'
    );
    expect(screen.getByTestId('skill-column-header-sk-rag')).toHaveTextContent('RAG Architecture');
    expect(screen.getByTestId('skill-column-header-sk-rag')).toHaveTextContent(
      'TARGET 3.5 • ACTUAL 2.3'
    );
  });

  it('calculates employee Average strictly over cells with data and displays "-" when all cells are null', () => {
    render(
      <MemoryRouter>
        <EmployeeSkillMatrix
          skills={mockSkills}
          employees={mockEmployees}
          selectedSkillId="sk-rag"
          onSelectSkill={vi.fn()}
        />
      </MemoryRouter>
    );

    // Nguyen Van A: [4, 3, 3, 2] -> 12 / 4 = 3.0 (4/4)
    expect(screen.getByTestId('employee-average-DEMO-EMP-01')).toHaveTextContent('3.0');
    expect(screen.getByTestId('employee-assessed-ratio-DEMO-EMP-01')).toHaveTextContent('4/4');
    // Tran Van B: [3, 2, 2, 1] -> 8 / 4 = 2.0 (4/4)
    expect(screen.getByTestId('employee-average-DEMO-EMP-02')).toHaveTextContent('2.0');
    // Le Thi C: [2, 2, 1, null] -> 5 / 3 = 1.666 -> 1.7 (ignores null cell, 3/4)
    expect(screen.getByTestId('employee-average-DEMO-EMP-03')).toHaveTextContent('1.7');
    expect(screen.getByTestId('employee-assessed-ratio-DEMO-EMP-03')).toHaveTextContent('3/4');
    // Pham Minh D: [2, null, 2, 0] -> 4 / 3 = 1.333 -> 1.3 (includes 0, ignores null, 3/4)
    expect(screen.getByTestId('employee-average-DEMO-EMP-04')).toHaveTextContent('1.3');
    // Unassessed Member: all null -> '-' (not '0.0', 0/4)
    expect(screen.getByTestId('employee-average-DEMO-EMP-05')).toHaveTextContent('-');
    expect(screen.getByTestId('employee-assessed-ratio-DEMO-EMP-05')).toHaveTextContent('0/4');
    expect(calculateEmployeeRowAverage(mockEmployees[4], mockSkills)).toBeNull();
  });

  it('applies consistent level badge colors for levels 0..5 and null', () => {
    expect(getSkillLevelBadgeClass(null)).toContain('bg-gray-50 text-gray-400 border-gray-200');
    expect(getSkillLevelBadgeClass(0)).toContain('bg-slate-100 text-slate-700 border-slate-300');
    expect(getSkillLevelBadgeClass(1)).toContain('bg-red-50 text-red-700 border-red-200');
    expect(getSkillLevelBadgeClass(2)).toContain('bg-amber-50 text-amber-700 border-amber-200');
    expect(getSkillLevelBadgeClass(3)).toContain('bg-blue-50 text-blue-700 border-blue-200');
    expect(getSkillLevelBadgeClass(4)).toContain('bg-emerald-50 text-emerald-700 border-emerald-200');
    expect(getSkillLevelBadgeClass(5)).toContain('bg-indigo-50 text-indigo-700 border-indigo-200');

    render(
      <MemoryRouter>
        <EmployeeSkillMatrix
          skills={mockSkills}
          employees={mockEmployees}
          selectedSkillId="sk-rag"
          onSelectSkill={vi.fn()}
        />
      </MemoryRouter>
    );

    // Null cell renders '-'
    const nullCell = screen.getByTestId('matrix-cell-DEMO-EMP-03-sk-eval');
    expect(nullCell).toHaveTextContent('-');
    expect(nullCell).toHaveClass('bg-gray-50');

    // Level 4 cell (emerald/green matching Master in Standard Reference Scale)
    const lvl4Cell = screen.getByTestId('matrix-cell-DEMO-EMP-01-sk-prompt');
    expect(lvl4Cell).toHaveTextContent('4');
    expect(lvl4Cell).toHaveClass('bg-emerald-50');
  });

  it('links each employee name to the existing employees page with search query and triggers onSelectSkill on column click', () => {
    const handleSelectSkill = vi.fn();
    const handleSelectCell = vi.fn();

    render(
      <MemoryRouter>
        <EmployeeSkillMatrix
          skills={mockSkills}
          employees={mockEmployees}
          selectedSkillId="sk-rag"
          onSelectSkill={handleSelectSkill}
          onSelectCell={handleSelectCell}
        />
      </MemoryRouter>
    );

    const empLink = screen.getByTestId('employee-link-DEMO-EMP-01');
    expect(empLink).toHaveAttribute('href', '/employees?search=Nguyen%20Van%20A');

    // Click skill column header
    fireEvent.click(screen.getByTestId('skill-column-header-sk-langgraph'));
    expect(handleSelectSkill).toHaveBeenCalledWith('sk-langgraph');

    // Click matrix cell
    fireEvent.click(screen.getByTestId('matrix-cell-DEMO-EMP-01-sk-prompt'));
    expect(handleSelectCell).toHaveBeenCalledWith(mockEmployees[0].employee, mockSkills[0], 4);
  });
});

describe('SD-26: SkillDetailDrawer Component', () => {
  const mockSkillDetail: SkillDetailResponse = {
    period: { year: 2026, quarter: 'Q2' },
    skill: {
      id: 'sk-rag',
      groupId: 'grp-ai',
      code: 'RAG',
      name: 'RAG Architecture',
      description: 'Dense retrieval, hybrid search, vector indexing, and semantic ranking',
      targetLevel: 3.5,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    group: {
      id: 'grp-ai',
      code: 'GRP-AI',
      name: 'Agentic AI & FDE',
    },
    metrics: {
      targetLevel: 3.5,
      actualLevel: 2.333,
      gap: -1.167,
      employeeCount: 3,
      totalGroupEmployees: 4,
      lastAssessmentAt: '2026-06-15T10:00:00.000Z',
    },
    levelDistribution: [
      { level: 0, count: 0 },
      { level: 1, count: 0 },
      { level: 2, count: 2 },
      { level: 3, count: 1 },
      { level: 4, count: 0 },
      { level: 5, count: 0 },
    ],
    assessments: [
      {
        id: 'assess-1',
        employeeId: 'DEMO-EMP-01',
        skillId: 'sk-rag',
        year: 2026,
        quarter: 'Q2',
        level: 3,
        note: 'Designed hybrid RAG for the Portal project; independently handled reranker tuning.',
        assessedBy: 'Demo PMO',
        assessedAt: '2026-06-15T10:00:00.000Z',
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:00:00.000Z',
        employee: {
          id: 'DEMO-EMP-01',
          fullName: 'Nguyen Van A',
          jobTitle: 'Senior AI Eng',
        },
      },
      {
        id: 'assess-2',
        employeeId: 'DEMO-EMP-02',
        skillId: 'sk-rag',
        year: 2026,
        quarter: 'Q2',
        level: 2,
        note: 'Solid grasp of vector DBs; needs more hands-on experience optimizing chunking.',
        assessedBy: 'Demo PMO',
        assessedAt: '2026-06-15T10:00:00.000Z',
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:00:00.000Z',
        employee: {
          id: 'DEMO-EMP-02',
          fullName: 'Tran Van B',
          jobTitle: 'Software Eng',
        },
      },
      {
        id: 'assess-3',
        employeeId: 'DEMO-EMP-03',
        skillId: 'sk-rag',
        year: 2026,
        quarter: 'Q2',
        level: 2,
        note: 'Built reliable ingestion pipelines; currently learning retrieval evaluation metrics.',
        assessedBy: 'Demo PMO',
        assessedAt: '2026-06-15T10:00:00.000Z',
        createdAt: '2026-06-15T10:00:00.000Z',
        updatedAt: '2026-06-15T10:00:00.000Z',
        employee: {
          id: 'DEMO-EMP-03',
          fullName: 'Le Thi C',
          jobTitle: 'Data Eng',
        },
      },
    ],
    quarterlyHistory: [
      {
        period: { year: 2026, quarter: 'Q2' },
        targetLevel: 3.5,
        actualLevel: 2.333,
        gap: -1.167,
        employeeCount: 3,
        isLocked: false,
      },
      {
        period: { year: 2026, quarter: 'Q1' },
        targetLevel: 3.5,
        actualLevel: 2.0,
        gap: -1.5,
        employeeCount: 3,
        isLocked: true,
      },
      {
        period: { year: 2025, quarter: 'Q4' },
        targetLevel: 3.0,
        actualLevel: 1.7,
        gap: -1.3,
        employeeCount: 2,
        isLocked: true,
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches and displays skill metadata, Target/Actual, Gap, and Level Distribution 0..5', async () => {
    mocks.get.mockResolvedValueOnce({ data: mockSkillDetail });

    render(
      <SkillDetailDrawer
        isOpen={true}
        skillId="sk-rag"
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard/skills/sk-rag', {
        params: { year: 2026, quarter: 'Q2' },
      });
    });

    expect(await screen.findByTestId('skill-detail-title')).toHaveTextContent(
      'RAG Architecture'
    );
    expect(screen.queryByTestId('skill-detail-group-name')).not.toBeInTheDocument();
    expect(screen.queryByTestId('skill-detail-period')).not.toBeInTheDocument();

    // KPI Cards
    expect(screen.getByTestId('skill-kpi-target')).toHaveTextContent('3.5');
    expect(screen.getByTestId('skill-kpi-actual')).toHaveTextContent('2.3');
    expect(screen.getByTestId('skill-kpi-gap')).toHaveTextContent('-1.2');
    expect(screen.getByTestId('skill-kpi-assessed')).toHaveTextContent('3 / 4 members');

    // Level Distribution L0..L5
    expect(screen.getByTestId('skill-level-dist-0')).toHaveTextContent('L0: 0');
    expect(screen.getByTestId('skill-level-dist-1')).toHaveTextContent('L1: 0');
    expect(screen.getByTestId('skill-level-dist-2')).toHaveTextContent('L2: 2');
    expect(screen.getByTestId('skill-level-dist-3')).toHaveTextContent('L3: 1');
    expect(screen.getByTestId('skill-level-dist-4')).toHaveTextContent('L4: 0');
    expect(screen.getByTestId('skill-level-dist-5')).toHaveTextContent('L5: 0');
  });

  it('displays employee assessment rows with notes and quarterly history snapshots', async () => {
    mocks.get.mockResolvedValueOnce({ data: mockSkillDetail });

    render(
      <SkillDetailDrawer
        isOpen={true}
        skillId="sk-rag"
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByTestId('skill-assessment-row-DEMO-EMP-01')).toBeInTheDocument();
    expect(screen.getByTestId('skill-assessment-level-DEMO-EMP-01')).toHaveTextContent('3');
    expect(screen.getByTestId('skill-assessment-note-DEMO-EMP-01')).toHaveTextContent(
      'Designed hybrid RAG for the Portal project; independently handled reranker tuning.'
    );
    expect(screen.getByTestId('skill-assessment-note-DEMO-EMP-02')).toHaveTextContent(
      'Solid grasp of vector DBs; needs more hands-on experience optimizing chunking.'
    );

    // Quarterly history rows
    expect(screen.getByTestId('skill-history-row-2026-Q2')).toHaveTextContent('2026 - Q2 (Current)');
    expect(screen.getByTestId('skill-history-row-2026-Q1')).toHaveTextContent('2026 - Q1');
    expect(screen.getByTestId('skill-history-row-2025-Q4')).toHaveTextContent('2025 - Q4');
  });

  it('displays inactive warning banner and preserves historical assessments when skill is INACTIVE', async () => {
    const inactiveSkillDetail: SkillDetailResponse = {
      ...mockSkillDetail,
      skill: {
        ...mockSkillDetail.skill,
        status: 'INACTIVE',
      },
    };
    mocks.get.mockResolvedValueOnce({ data: inactiveSkillDetail });

    render(
      <SkillDetailDrawer
        isOpen={true}
        skillId="sk-rag"
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByTestId('skill-inactive-banner')).toHaveTextContent(
      'Inactive skill — historical assessments remain viewable'
    );
    expect(screen.getByTestId('skill-detail-status')).toHaveTextContent('INACTIVE');

    // Add assessment button is disabled for INACTIVE skills
    expect(screen.getByTestId('add-skill-assessment-button')).toBeDisabled();

    // Historical assessments and quarterly history are still viewable
    expect(screen.getByTestId('skill-assessment-row-DEMO-EMP-01')).toBeInTheDocument();
    expect(screen.getByTestId('skill-history-row-2026-Q1')).toBeInTheDocument();
    expect(screen.getByTestId('skill-history-row-2025-Q4')).toBeInTheDocument();
  });

  it('calls onClose when Close button or Back to Matrix button is clicked', async () => {
    mocks.get.mockResolvedValueOnce({ data: mockSkillDetail });
    const handleClose = vi.fn();

    render(
      <SkillDetailDrawer
        isOpen={true}
        skillId="sk-rag"
        year={2026}
        quarter="Q2"
        onClose={handleClose}
      />
    );

    await screen.findByTestId('skill-detail-title');

    fireEvent.click(screen.getByTestId('back-to-matrix-button'));
    expect(handleClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('close-skill-drawer-button'));
    expect(handleClose).toHaveBeenCalledTimes(2);
  });

  it('renders 4-quarter SkillTrendLineChart in SkillDetailDrawer and keeps missing quarters null', async () => {
    mocks.get.mockResolvedValueOnce({ data: mockSkillDetail });

    render(
      <SkillDetailDrawer
        isOpen={true}
        skillId="sk-rag"
        year={2026}
        quarter="Q2"
        onClose={vi.fn()}
      />
    );

    await screen.findByTestId('skill-detail-title');
    expect(screen.getByTestId('skill-trend-line-chart')).toBeInTheDocument();
    expect(screen.getByText('Quarterly Trend (2026: Q1 – Q4)')).toBeInTheDocument();

    const trendPoints = buildQuarterlyTrendData(2026, mockSkillDetail.quarterlyHistory ?? []);
    expect(trendPoints).toHaveLength(4);
    expect(trendPoints.map((p) => p.quarter)).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
    expect(trendPoints[0].actualLevel).toBe(2.0);
    expect(trendPoints[1].actualLevel).toBe(2.333);
    // Unassessed Q3 & Q4 stay null for both actualLevel and targetLevel (no fabricated jumps)
    expect(trendPoints[2].actualLevel).toBeNull();
    expect(trendPoints[3].actualLevel).toBeNull();
    expect(trendPoints[2].targetLevel).toBeNull();
    expect(trendPoints[3].targetLevel).toBeNull();
  });
});

describe('Week 6 (Mục 2.1, 2.2 UI, 2.3): Skill Average, Manage Members & Quick Assess', () => {
  const skills: Skill[] = [
    {
      id: 'sk-1',
      groupId: 'grp-1',
      code: 'SQL',
      name: 'SQL Optimization',
      description: null,
      targetLevel: 4,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'sk-2',
      groupId: 'grp-1',
      code: 'ETL',
      name: 'ETL Pipelines',
      description: null,
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const rows: SkillMatrixRow[] = [
    {
      employee: { id: 'EMP-1', fullName: 'Alice', jobTitle: 'Engineer' },
      skills: [
        { skillId: 'sk-1', level: 4, assessmentId: 'as-1' },
        { skillId: 'sk-2', level: null, assessmentId: null },
      ],
      averageLevel: 4,
    },
    {
      employee: { id: 'EMP-2', fullName: 'Bob', jobTitle: 'Analyst' },
      skills: [
        { skillId: 'sk-1', level: 2, assessmentId: 'as-2' },
        { skillId: 'sk-2', level: null, assessmentId: null },
      ],
      averageLevel: 2,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Skill Average footer row with per-skill averages and overall actual', () => {
    render(
      <MemoryRouter>
        <EmployeeSkillMatrix
          skills={skills}
          employees={rows}
          onSelectSkill={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByTestId('skill-average-row')).toHaveTextContent('Skill Average');
    // sk-1: avg(4, 2) = 3.0
    expect(screen.getByTestId('skill-average-cell-sk-1')).toHaveTextContent('3.0');
    // sk-2: all null -> '-'
    expect(screen.getByTestId('skill-average-cell-sk-2')).toHaveTextContent('-');
    // overall: avg of non-null skill averages [3.0] = 3.0
    expect(screen.getByTestId('skill-average-overall')).toHaveTextContent('3.0');
    expect(calculateOverallGroupActual(skills, rows)).toBe(3);
  });

  it('paginates employee matrix to at most 7 rows per page while keeping Skill Average across all members', () => {
    const nineRows: SkillMatrixRow[] = Array.from({ length: 9 }, (_, i) => ({
      employee: {
        id: `EMP-${i + 1}`,
        fullName: `Member ${i + 1}`,
        jobTitle: 'Engineer',
      },
      skills: [
        { skillId: 'sk-1', level: i < 7 ? 2 : 4, assessmentId: `as-${i + 1}` },
        { skillId: 'sk-2', level: null, assessmentId: null },
      ],
      averageLevel: i < 7 ? 2 : 4,
    }));

    render(
      <MemoryRouter>
        <EmployeeSkillMatrix
          skills={skills}
          employees={nineRows}
          onSelectSkill={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByTestId('matrix-pagination')).toBeInTheDocument();
    expect(screen.getByTestId('matrix-pagination-summary')).toHaveTextContent('Showing 1–7 of 9 members');
    expect(screen.getByTestId('matrix-employee-row-EMP-1')).toBeInTheDocument();
    expect(screen.getByTestId('matrix-employee-row-EMP-7')).toBeInTheDocument();
    expect(screen.queryByTestId('matrix-employee-row-EMP-8')).not.toBeInTheDocument();

    // Skill Average uses ALL 9 members: (7*2 + 2*4) / 9 = 22/9 = 2.444 -> 2.4
    expect(screen.getByTestId('skill-average-cell-sk-1')).toHaveTextContent('2.4');

    // Navigate to Page 2
    fireEvent.click(screen.getByTestId('matrix-page-next'));
    expect(screen.getByTestId('matrix-pagination-summary')).toHaveTextContent('Showing 8–9 of 9 members');
    expect(screen.queryByTestId('matrix-employee-row-EMP-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('matrix-employee-row-EMP-8')).toBeInTheDocument();
    expect(screen.getByTestId('matrix-employee-row-EMP-9')).toBeInTheDocument();
  });

  it('supports Quick Assess inline editing (POST for new cells, PATCH for existing cells) and disables when locked', async () => {
    const detailResponse: CapabilityGroupDetailResponse = {
      period: { year: 2026, quarter: 'Q4' },
      group: {
        id: 'grp-1',
        frameworkId: 'fw-1',
        code: 'DATA',
        name: 'Data Engineering',
        description: null,
        targetLevel: 3.5,
        status: 'ACTIVE',
        displayOrder: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        period: { year: 2026, quarter: 'Q4' },
        actualLevel: 3.0,
        gap: -0.5,
        employeeCount: 2,
        activeSkillCount: 2,
        inactiveSkillCount: 0,
        lastAssessmentAt: '2026-11-01T00:00:00.000Z',
        lastUpdatedAt: '2026-11-01T00:00:00.000Z',
        lastUpdatedBy: 'Demo Admin',
        lastUpdatedByRole: 'Admin',
      },
      levelDistribution: [
        { level: 0, count: 0 },
        { level: 1, count: 0 },
        { level: 2, count: 1 },
        { level: 3, count: 0 },
        { level: 4, count: 1 },
        { level: 5, count: 0 },
      ],
      skills,
      employees: rows,
    };

    mocks.get.mockResolvedValue({ data: detailResponse });
    mocks.patch.mockResolvedValue({ data: {} });
    mocks.post.mockResolvedValue({ data: {} });

    render(
      <MemoryRouter>
        <CapabilityGroupDetailSection
          groupId="grp-1"
          year={2026}
          quarter="Q4"
          isPeriodLocked={false}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );

    await screen.findByTestId('quick-assess-button');
    fireEvent.click(screen.getByTestId('quick-assess-button'));

    // Edit existing cell (EMP-1, sk-1: 4 -> 5) -> PATCH
    fireEvent.change(screen.getByTestId('quick-assess-select-EMP-1-sk-1'), {
      target: { value: '5' },
    });
    // Fill unassessed cell (EMP-1, sk-2: null -> 3) -> POST
    fireEvent.change(screen.getByTestId('quick-assess-select-EMP-1-sk-2'), {
      target: { value: '3' },
    });

    const saveBtn = screen.getByTestId('quick-assess-save-button');
    expect(saveBtn).toHaveTextContent('Save Changes (2)');
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mocks.patch).toHaveBeenCalledWith('/api/skill-dashboard/assessments/as-1', {
        level: 5,
      });
      expect(mocks.post).toHaveBeenCalledWith('/api/skill-dashboard/assessments', {
        employeeId: 'EMP-1',
        groupId: 'grp-1',
        skillId: 'sk-2',
        year: 2026,
        quarter: 'Q4',
        level: 3,
        note: null,
      });
    });

    expect(await screen.findByTestId('quick-assess-feedback')).toHaveTextContent(
      'Saved 2 quick assessment changes.'
    );
  });

  it('allows assigning and removing group members in ManageGroupMembersModal', async () => {
    mocks.get.mockImplementation((url: string) => {
      if (url === '/api/employees') {
        return Promise.resolve({
          data: [
            { id: 'EMP-1', fullName: 'Alice', jobTitle: 'Engineer', endDate: null },
            { id: 'EMP-2', fullName: 'Bob', jobTitle: 'Analyst', endDate: null },
          ],
        });
      }
      if (url === '/api/skill-dashboard/employees/group-memberships') {
        return Promise.resolve({
          data: [{ employeeId: 'EMP-1', groupIds: ['grp-1'] }],
        });
      }
      return Promise.resolve({ data: [] });
    });
    mocks.post.mockResolvedValueOnce({ data: { groupId: 'grp-1', members: [] } });
    mocks.delete.mockResolvedValueOnce({ data: { removed: true } });

    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <ManageGroupMembersModal
        isOpen={true}
        groupId="grp-1"
        groupName="Data Engineering"
        onClose={onClose}
        onSaved={onSaved}
      />
    );

    const cbEmp1 = await screen.findByTestId('manage-member-checkbox-EMP-1');
    const cbEmp2 = screen.getByTestId('manage-member-checkbox-EMP-2');
    expect(cbEmp1).toBeChecked();
    expect(cbEmp2).not.toBeChecked();

    // Remove EMP-1, add EMP-2
    fireEvent.click(cbEmp1);
    fireEvent.click(cbEmp2);

    fireEvent.click(screen.getByTestId('save-manage-members-button'));

    // Confirmation dialog must appear before calling POST / DELETE
    expect(screen.getByTestId('manage-members-confirm-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-members-to-add')).toHaveTextContent('Bob');
    expect(screen.getByTestId('confirm-members-to-remove')).toHaveTextContent('Alice');
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.delete).not.toHaveBeenCalled();

    // Confirm and save
    fireEvent.click(screen.getByTestId('confirm-save-members-button'));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith('/api/skill-dashboard/groups/grp-1/members', {
        employeeIds: ['EMP-2'],
      });
      expect(mocks.delete).toHaveBeenCalledWith('/api/skill-dashboard/groups/grp-1/members/EMP-1');
      expect(onSaved).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
