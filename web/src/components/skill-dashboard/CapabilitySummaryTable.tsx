import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { CapabilityGroupSummary } from '../../types/skillDashboard';
import { formatSkillLevel, formatSkillGap, getGapBadgeClass } from '../../utils/skillDashboardFormat';
import { compareSortValues, nextSortConfig, type TableSortConfig } from '../../utils/tableSort';

type SummarySortKey = 'name' | 'targetLevel' | 'actualLevel' | 'gap' | 'employeeCount';

export interface CapabilitySummaryTableProps {
  groups: CapabilityGroupSummary[];
  selectedGroupId: string | null;
  onSelectGroup: (groupId: string) => void;
  updatedAt?: string | null;
}

export default function CapabilitySummaryTable({
  groups = [],
  selectedGroupId,
  onSelectGroup,
}: CapabilitySummaryTableProps) {
  const [sortConfig, setSortConfig] = useState<TableSortConfig<SummarySortKey>>({
    key: null,
    direction: 'asc',
  });

  const handleSort = (key: SummarySortKey) => {
    setSortConfig((prev) => nextSortConfig(prev, key));
  };

  const displayedGroups = useMemo(() => {
    if (!sortConfig.key) return groups;
    const key = sortConfig.key;
    return [...groups].sort((a, b) => compareSortValues(a[key], b[key], sortConfig.direction));
  }, [groups, sortConfig]);

  const renderSortIcon = (key: SummarySortKey) => {
    if (sortConfig.key !== key) return null;
    return (
      <span className="text-blue-500 shrink-0 inline-flex items-center">
        {sortConfig.direction === 'asc' ? (
          <ChevronUp size={14} strokeWidth={3} />
        ) : (
          <ChevronDown size={14} strokeWidth={3} />
        )}
      </span>
    );
  };
  return (
    <div data-testid="capability-summary-table" className="flex flex-col h-full">
      {/* Header section */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Capability Group Summary</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Click a capability group to inspect its skill matrix
          </p>
        </div>
        <div className="flex items-center gap-2">
          {groups.length > 0 && (
            <span
              data-testid="capability-group-count-badge"
              className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700"
            >
              {groups.length} {groups.length === 1 ? 'group' : 'groups'}
            </span>
          )}
        </div>
      </div>

      {/* Table container with responsive horizontal scroll and sticky header */}
      <div className="overflow-x-auto rounded-md border border-gray-200">
        <table
          data-testid="capability-summary-table-content"
          className="min-w-full divide-y divide-gray-200 text-left text-sm"
        >
          <thead className="sticky top-0 z-10 bg-gray-50">
            <tr>
              <th
                scope="col"
                className="py-2.5 px-3 text-xs font-semibold text-gray-600 uppercase tracking-wider w-12 text-center"
              >
                No.
              </th>
              <th
                scope="col"
                onClick={() => handleSort('name')}
                className="py-2.5 px-4 text-xs font-semibold text-gray-600 uppercase tracking-wider cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
              >
                <div className="inline-flex items-center gap-1">
                  <span>Capability Group</span>
                  {renderSortIcon('name')}
                </div>
              </th>
              <th
                scope="col"
                onClick={() => handleSort('targetLevel')}
                className="py-2.5 px-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
              >
                <div className="inline-flex items-center justify-end gap-1">
                  <span>Target Level</span>
                  {renderSortIcon('targetLevel')}
                </div>
              </th>
              <th
                scope="col"
                onClick={() => handleSort('actualLevel')}
                className="py-2.5 px-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
              >
                <div className="inline-flex items-center justify-end gap-1">
                  <span>Actual Level</span>
                  {renderSortIcon('actualLevel')}
                </div>
              </th>
              <th
                scope="col"
                onClick={() => handleSort('gap')}
                className="py-2.5 px-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-center cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
              >
                <div className="inline-flex items-center justify-center gap-1">
                  <span>Gap</span>
                  {renderSortIcon('gap')}
                </div>
              </th>
              <th
                scope="col"
                onClick={() => handleSort('employeeCount')}
                className="py-2.5 px-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
              >
                <div className="inline-flex items-center justify-end gap-1">
                  <span>Employees</span>
                  {renderSortIcon('employeeCount')}
                </div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {displayedGroups.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-xs text-gray-500">
                  No capability groups found
                </td>
              </tr>
            ) : (
              displayedGroups.map((group, index) => {
                const isSelected = group.id === selectedGroupId;
                return (
                  <tr
                    key={group.id}
                    data-testid={`capability-group-row-${group.id}`}
                    role="button"
                    tabIndex={0}
                    aria-selected={isSelected}
                    onClick={() => onSelectGroup(group.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectGroup(group.id);
                      }
                    }}
                    className={`cursor-pointer transition-colors border-l-4 ${
                      isSelected
                        ? 'bg-indigo-50/80 border-l-indigo-600 text-indigo-950 font-medium'
                        : 'border-l-transparent hover:bg-gray-50/80 text-gray-800'
                    }`}
                  >
                    <td className="py-2.5 px-3 text-xs text-center text-gray-500 font-mono">
                      {index + 1}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <div className="font-semibold text-gray-900">{group.name}</div>
                      {group.description && (
                        <div className="text-[11px] text-gray-500 line-clamp-1 mt-0.5">
                          {group.description}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-right font-mono text-gray-700">
                      {formatSkillLevel(group.targetLevel)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-right font-mono text-gray-700">
                      {formatSkillLevel(group.actualLevel)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-center font-mono">
                      <span
                        data-testid={`gap-badge-${group.id}`}
                        className={`inline-flex items-center justify-center min-w-[48px] px-2 py-0.5 rounded text-xs font-semibold border ${getGapBadgeClass(
                          group.gap
                        )}`}
                      >
                        {formatSkillGap(group.gap)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-right font-mono text-gray-700">
                      {group.employeeCount}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
