import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CapabilitySummaryTable from '../components/skill-dashboard/CapabilitySummaryTable';
import type { CapabilityGroupSummary } from '../types/skillDashboard';
import {
  formatSkillLevel,
  formatSkillGap,
  getGapBadgeVariant,
  getGapBadgeClass,
} from '../utils/skillDashboardFormat';

describe('SD-22: Format Utilities (skillDashboardFormat)', () => {
  describe('formatSkillLevel', () => {
    it('returns "-" for null, undefined, or NaN', () => {
      expect(formatSkillLevel(null)).toBe('-');
      expect(formatSkillLevel(undefined)).toBe('-');
      expect(formatSkillLevel(Number.NaN)).toBe('-');
    });

    it('formats numbers rounded to at most 1 decimal place', () => {
      expect(formatSkillLevel(1.56)).toBe('1.6');
      expect(formatSkillLevel(2.84)).toBe('2.8');
      expect(formatSkillLevel(3)).toBe('3.0');
      expect(formatSkillLevel(0)).toBe('0.0');
    });
  });

  describe('formatSkillGap', () => {
    it('returns "-" for null, undefined, or NaN', () => {
      expect(formatSkillGap(null)).toBe('-');
      expect(formatSkillGap(undefined)).toBe('-');
      expect(formatSkillGap(Number.NaN)).toBe('-');
    });

    it('formats negative gap as negative decimal', () => {
      expect(formatSkillGap(-1.5)).toBe('-1.5');
      expect(formatSkillGap(-0.24)).toBe('-0.2');
    });

    it('formats positive gap with a "+" prefix', () => {
      expect(formatSkillGap(0.8)).toBe('+0.8');
      expect(formatSkillGap(1.23)).toBe('+1.2');
    });

    it('formats zero gap as 0.0', () => {
      expect(formatSkillGap(0)).toBe('0.0');
      expect(formatSkillGap(-0.01)).toBe('0.0');
    });
  });

  describe('getGapBadgeVariant & getGapBadgeClass', () => {
    it('returns negative variant and warning classes for gap < 0', () => {
      expect(getGapBadgeVariant(-1.5)).toBe('negative');
      const cls = getGapBadgeClass(-1.5);
      expect(cls).toContain('bg-red-50');
      expect(cls).toContain('text-red-600');
    });

    it('returns positive variant and positive classes for gap > 0', () => {
      expect(getGapBadgeVariant(0.5)).toBe('positive');
      const cls = getGapBadgeClass(0.5);
      expect(cls).toContain('bg-emerald-50');
      expect(cls).toContain('text-emerald-700');
    });

    it('returns neutral variant and neutral classes for 0 or missing values', () => {
      expect(getGapBadgeVariant(0)).toBe('neutral');
      expect(getGapBadgeVariant(null)).toBe('neutral');
      expect(getGapBadgeVariant(undefined)).toBe('neutral');

      const neutralCls = getGapBadgeClass(0);
      expect(neutralCls).toContain('bg-gray-50');
      expect(neutralCls).toContain('text-gray-600');
    });
  });
});

describe('SD-22: CapabilitySummaryTable Component', () => {
  const mockGroups: CapabilityGroupSummary[] = [
    {
      id: 'grp-eng',
      frameworkId: 'fw-1',
      code: 'ENG',
      name: 'Backend Engineering',
      description: 'Core backend development skills',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      period: { year: 2026, quarter: 'Q1' },
      actualLevel: 2.84,
      gap: -0.16,
      employeeCount: 8,
      lastAssessmentAt: '2026-03-01T00:00:00.000Z',
    },
    {
      id: 'grp-fe',
      frameworkId: 'fw-1',
      code: 'FE',
      name: 'Frontend Engineering',
      description: 'React and UI performance',
      targetLevel: 3,
      status: 'ACTIVE',
      displayOrder: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      period: { year: 2026, quarter: 'Q1' },
      actualLevel: 1.56,
      gap: -1.44,
      employeeCount: 4,
      lastAssessmentAt: '2026-03-01T00:00:00.000Z',
    },
    {
      id: 'grp-qa',
      frameworkId: 'fw-1',
      code: 'QA',
      name: 'Quality Assurance',
      description: 'Testing and automation',
      targetLevel: 2,
      status: 'ACTIVE',
      displayOrder: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      period: { year: 2026, quarter: 'Q1' },
      actualLevel: null,
      gap: null,
      employeeCount: 0,
      lastAssessmentAt: null,
    },
  ];

  it('renders exactly 6 English column headers and forbids Status column', () => {
    const handleSelect = vi.fn();
    render(
      <CapabilitySummaryTable
        groups={mockGroups}
        selectedGroupId={null}
        onSelectGroup={handleSelect}
      />
    );

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(6);
    expect(headers[0]).toHaveTextContent('No.');
    expect(headers[1]).toHaveTextContent('Capability Group');
    expect(headers[2]).toHaveTextContent('Target Level');
    expect(headers[3]).toHaveTextContent('Actual Level');
    expect(headers[4]).toHaveTextContent('Gap');
    expect(headers[5]).toHaveTextContent('Employees');

    // SRS 13.1 criterion: "Không hiển thị cột Trạng thái"
    const thead = headers[0].closest('thead');
    expect(thead).not.toBeNull();
    expect(screen.queryByText(/status|trạng thái/i)).not.toBeInTheDocument();
  });

  it('renders "-" when data is missing (actualLevel: null, gap: null) without converting to "0"', () => {
    const handleSelect = vi.fn();
    render(
      <CapabilitySummaryTable
        groups={mockGroups}
        selectedGroupId={null}
        onSelectGroup={handleSelect}
      />
    );

    const qaRow = screen.getByTestId('capability-group-row-grp-qa');
    expect(qaRow).toBeInTheDocument();

    const cells = qaRow.querySelectorAll('td');
    // cells: [No, Capability Group, Target Level, Actual Level, Gap, Employees]
    expect(cells[2]).toHaveTextContent('2.0'); // target level
    expect(cells[3]).toHaveTextContent('-'); // actual level is null -> '-'
    expect(cells[4]).toHaveTextContent('-'); // gap is null -> '-'
    expect(cells[4]).not.toHaveTextContent('0');
  });

  it('rounds Actual Level and Gap to at most 1 decimal place (1.56 -> "1.6", gap -> "-1.4")', () => {
    const handleSelect = vi.fn();
    render(
      <CapabilitySummaryTable
        groups={mockGroups}
        selectedGroupId={null}
        onSelectGroup={handleSelect}
      />
    );

    const feRow = screen.getByTestId('capability-group-row-grp-fe');
    const cells = feRow.querySelectorAll('td');
    expect(cells[3]).toHaveTextContent('1.6'); // 1.56 rounded to 1.6
    expect(cells[4]).toHaveTextContent('-1.4'); // -1.44 rounded to -1.4
  });

  it('highlights negative Gap with warning red styling (bg-red-50, text-red-600)', () => {
    const handleSelect = vi.fn();
    render(
      <CapabilitySummaryTable
        groups={mockGroups}
        selectedGroupId={null}
        onSelectGroup={handleSelect}
      />
    );

    const gapBadge = screen.getByTestId('gap-badge-grp-fe');
    expect(gapBadge).toHaveClass('text-red-600');
    expect(gapBadge).toHaveClass('bg-red-50');
  });

  it('calls onSelectGroup when a row is clicked or activated by keyboard', () => {
    const handleSelect = vi.fn();
    render(
      <CapabilitySummaryTable
        groups={mockGroups}
        selectedGroupId="grp-eng"
        onSelectGroup={handleSelect}
      />
    );

    // Row selection styling
    const engRow = screen.getByTestId('capability-group-row-grp-eng');
    expect(engRow).toHaveAttribute('aria-selected', 'true');
    expect(engRow).toHaveClass('bg-indigo-50/80');

    const feRow = screen.getByTestId('capability-group-row-grp-fe');
    expect(feRow).toHaveAttribute('aria-selected', 'false');

    // Click row
    fireEvent.click(feRow);
    expect(handleSelect).toHaveBeenCalledWith('grp-fe');

    // Keyboard navigation: Enter
    fireEvent.keyDown(feRow, { key: 'Enter' });
    expect(handleSelect).toHaveBeenCalledWith('grp-fe');

    // Keyboard navigation: Space
    fireEvent.keyDown(feRow, { key: ' ' });
    expect(handleSelect).toHaveBeenCalledWith('grp-fe');
  });

  it('renders table container with responsive overflow and sticky thead', () => {
    const handleSelect = vi.fn();
    render(
      <CapabilitySummaryTable
        groups={mockGroups}
        selectedGroupId={null}
        onSelectGroup={handleSelect}
      />
    );

    const table = screen.getByTestId('capability-summary-table-content');
    const scrollContainer = table.parentElement;
    expect(scrollContainer).toHaveClass('overflow-x-auto');

    const thead = table.querySelector('thead');
    expect(thead).toHaveClass('sticky');
    expect(thead).toHaveClass('top-0');
  });

  it('renders empty table row when groups is empty', () => {
    const handleSelect = vi.fn();
    render(
      <CapabilitySummaryTable
        groups={[]}
        selectedGroupId={null}
        onSelectGroup={handleSelect}
      />
    );

    expect(screen.getByText('No capability groups found')).toBeInTheDocument();
  });
});
