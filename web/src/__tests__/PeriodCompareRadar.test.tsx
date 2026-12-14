import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import SkillDashboard from '../pages/SkillDashboard';
import { CompareTooltip } from '../components/skill-dashboard/PeriodCompareRadarModal';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../lib/api', () => ({ default: { get: mocks.get } }));

const response = (quarter: string, level: number | null) => ({ data: {
  period: { year: 2026, quarter }, periodLock: { isLocked: false },
  groups: [{ id: 'g1', frameworkId: 'fw1', code: 'AI', name: 'Agentic AI & FDE', description: null, targetLevel: 3, status: 'ACTIVE', displayOrder: 1, createdAt: '', updatedAt: '', period: { year: 2026, quarter }, actualLevel: level, gap: null, employeeCount: 2, lastAssessmentAt: null }],
  radar: [{ groupId: 'g1', groupName: 'Agentic AI & FDE', targetLevel: 3, actualLevel: level, gap: null }], updatedAt: null,
} });

describe('period comparison radar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockImplementation((_url: string, config: { params?: { quarter?: string } }) => Promise.resolve(response(config.params?.quarter ?? 'Q1', config.params?.quarter === 'Q2' ? null : 2)));
  });

  it('keeps Compare disabled for fewer than two quarters and enables it for two', async () => {
    render(<SkillDashboard />);
    await screen.findByTestId('skill-overview-grid');
    fireEvent.click(screen.getByRole('button', { name: 'Compare Periods' }));
    const compareButton = screen.getByRole('button', { name: 'Compare (0)' });
    expect(compareButton).toBeDisabled();
    fireEvent.click(screen.getByTestId('skill-quarter-Q1'));
    expect(screen.getByRole('button', { name: 'Compare (1)' })).toBeDisabled();
    fireEvent.click(screen.getByTestId('skill-quarter-Q2'));
    expect(screen.getByRole('button', { name: 'Compare (2)' })).toBeEnabled();
  });

  it('fetches each selected quarter and displays the ordered legends and missing value marker', async () => {
    render(<SkillDashboard />);
    await screen.findByTestId('skill-overview-grid');
    fireEvent.click(screen.getByRole('button', { name: 'Compare Periods' }));
    fireEvent.click(screen.getByTestId('skill-quarter-Q2'));
    fireEvent.click(screen.getByTestId('skill-quarter-Q1'));
    fireEvent.click(screen.getByRole('button', { name: 'Compare (2)' }));

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard', { params: { year: 2026, quarter: 'Q1' } });
      expect(mocks.get).toHaveBeenCalledWith('/api/skill-dashboard', { params: { year: 2026, quarter: 'Q2' } });
    });
    expect(within(dialog).getByText('Q1', { selector: 'span' })).toBeInTheDocument();
    expect(within(dialog).getByText('Q2', { selector: 'span' })).toBeInTheDocument();
    expect(within(dialog).getByText(': 2.0')).toBeInTheDocument();
    expect(within(dialog).getByText(': -')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Actual Level:/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Target Level/i)).not.toBeInTheDocument();
    expect(within(dialog).getByTestId('period-compare-chart')).toBeInTheDocument();
  });

  it('shows a dash for a quarter with no raw level in the comparison tooltip', () => {
    const { getAllByText } = render(<CompareTooltip active quarters={['Q1', 'Q2']} payload={[{
      payload: { groupId: 'g1', groupName: 'Agentic AI & FDE', Q1: 2, Q1Raw: 2, Q2: 0, Q2Raw: null },
    }]} />);
    expect(getAllByText('-')).toHaveLength(2);
  });
});
