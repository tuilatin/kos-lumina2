import { useMemo, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { ChevronDown, ChevronUp, ChevronLeft, ChevronRight, ArrowUpDown } from 'lucide-react';
import type { EmployeeRef, Skill, SkillMatrixRow } from '../../types/skillDashboard';
import { formatSkillLevel } from '../../utils/skillDashboardFormat';
import { compareSortValues, nextSortConfig, type TableSortConfig } from '../../utils/tableSort';

export const MATRIX_PAGE_SIZE = 7;

export interface EmployeeSkillMatrixProps {
  skills: Skill[];
  employees: SkillMatrixRow[];
  selectedSkillId?: string | null;
  onSelectSkill: (skillId: string) => void;
  onSelectCell?: (employee: EmployeeRef, skill: Skill, currentLevel: number | null) => void;
  isQuickAssessMode?: boolean;
  draftLevels?: Record<string, number>;
  onChangeDraftLevel?: (employeeId: string, skillId: string, level: number) => void;
}

export function getQuickAssessCellKey(employeeId: string, skillId: string): string {
  return `${employeeId}::${skillId}`;
}

/**
 * Returns consistent Tailwind CSS badge classes for each proficiency level (0..5 and null).
 */
export function getSkillLevelBadgeClass(level: number | null | undefined): string {
  if (level === null || level === undefined || Number.isNaN(level)) {
    return 'bg-gray-50 text-gray-400 border-gray-200';
  }
  switch (level) {
    case 0:
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 1:
      return 'bg-red-50 text-red-700 border-red-200';
    case 2:
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 3:
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 4:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 5:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    default:
      return 'bg-gray-50 text-gray-600 border-gray-200';
  }
}

/**
 * Computes an employee's average level strictly across cells that have valid data (level !== null).
 * Returns null if the employee has no assessed skills in the group.
 */
export function calculateEmployeeRowAverage(
  row: SkillMatrixRow,
  activeSkills: Skill[]
): number | null {
  const activeSkillIds = new Set(activeSkills.map((s) => s.id));
  const relevantCells = (row.skills ?? []).filter(
    (cell) =>
      (activeSkillIds.size === 0 || activeSkillIds.has(cell.skillId)) &&
      cell.level !== null &&
      cell.level !== undefined &&
      !Number.isNaN(cell.level)
  );

  if (relevantCells.length === 0) {
    return null;
  }

  const sum = relevantCells.reduce((acc, cell) => acc + (cell.level as number), 0);
  return sum / relevantCells.length;
}

/**
 * Computes a skill column's actual average across employees who have a non-null assessment for that skill.
 */
export function calculateSkillColumnActual(
  skillId: string,
  employees: SkillMatrixRow[]
): number | null {
  const validLevels: number[] = [];
  for (const row of employees) {
    const cell = row.skills?.find((c) => c.skillId === skillId);
    if (cell && cell.level !== null && cell.level !== undefined && !Number.isNaN(cell.level)) {
      validLevels.push(cell.level);
    }
  }
  if (validLevels.length === 0) {
    return null;
  }
  const sum = validLevels.reduce((acc, val) => acc + val, 0);
  return sum / validLevels.length;
}

/**
 * Computes the overall group actual level as the average of all non-null skill column averages.
 */
export function calculateOverallGroupActual(
  skills: Skill[],
  employees: SkillMatrixRow[]
): number | null {
  const skillActuals = skills
    .map((skill) => calculateSkillColumnActual(skill.id, employees))
    .filter((val): val is number => val !== null);

  if (skillActuals.length === 0) {
    return null;
  }
  const sum = skillActuals.reduce((acc, val) => acc + val, 0);
  return sum / skillActuals.length;
}

export default function EmployeeSkillMatrix({
  skills = [],
  employees = [],
  selectedSkillId = null,
  onSelectSkill,
  onSelectCell,
  isQuickAssessMode = false,
  draftLevels,
  onChangeDraftLevel,
}: EmployeeSkillMatrixProps) {
  const inRouter = useInRouterContext();
  const effectiveSelectedSkillId = selectedSkillId || null;
  const [sortConfig, setSortConfig] = useState<TableSortConfig<string>>({
    key: null,
    direction: 'asc',
  });
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Merge draft quick-assess values into rows for live average calculation
  const effectiveEmployees = useMemo(() => {
    if (!isQuickAssessMode || !draftLevels || Object.keys(draftLevels).length === 0) {
      return employees;
    }
    return employees.map((row) => ({
      ...row,
      skills: skills.map((skill) => {
        const existing = row.skills?.find((c) => c.skillId === skill.id);
        const key = getQuickAssessCellKey(row.employee.id, skill.id);
        const draftLevel = draftLevels[key];
        return {
          skillId: skill.id,
          level: draftLevel !== undefined ? draftLevel : (existing?.level ?? null),
          assessmentId: existing?.assessmentId ?? null,
        };
      }),
    }));
  }, [employees, skills, isQuickAssessMode, draftLevels]);

  const handleSort = (key: string) => {
    setSortConfig((prev) => nextSortConfig(prev, key));
    setCurrentPage(1);
  };

  const displayedEmployees = useMemo(() => {
    if (!sortConfig.key) return effectiveEmployees;
    const key = sortConfig.key;
    return [...effectiveEmployees].sort((a, b) => {
      if (key === 'employee') {
        return compareSortValues(a.employee.fullName, b.employee.fullName, sortConfig.direction);
      }
      if (key === 'jobTitle') {
        return compareSortValues(a.employee.jobTitle, b.employee.jobTitle, sortConfig.direction);
      }
      if (key === 'average') {
        return compareSortValues(
          calculateEmployeeRowAverage(a, skills),
          calculateEmployeeRowAverage(b, skills),
          sortConfig.direction,
        );
      }
      if (key.startsWith('skill:')) {
        const skillId = key.slice(6);
        const aCell = a.skills?.find((c) => c.skillId === skillId)?.level ?? null;
        const bCell = b.skills?.find((c) => c.skillId === skillId)?.level ?? null;
        return compareSortValues(aCell, bCell, sortConfig.direction);
      }
      return 0;
    });
  }, [effectiveEmployees, skills, sortConfig]);

  const originalLevelLookup = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const row of employees) {
      for (const cell of row.skills ?? []) {
        map.set(
          getQuickAssessCellKey(row.employee.id, cell.skillId),
          cell.level !== null && cell.level !== undefined ? cell.level : null,
        );
      }
    }
    return map;
  }, [employees]);

  const overallGroupActual = useMemo(
    () => calculateOverallGroupActual(skills, effectiveEmployees),
    [skills, effectiveEmployees],
  );

  const totalPages = Math.max(1, Math.ceil(displayedEmployees.length / MATRIX_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * MATRIX_PAGE_SIZE;
  const paginatedEmployees = useMemo(
    () => displayedEmployees.slice(startIndex, startIndex + MATRIX_PAGE_SIZE),
    [displayedEmployees, startIndex],
  );

  const renderSortIcon = (key: string) => {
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
    <div className="space-y-3">
      <div
        data-testid="employee-skill-matrix"
        className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-2xs"
      >
      <table
        data-testid="employee-skill-matrix-table"
        className="min-w-full border-collapse text-left text-xs"
      >
        <thead>
          <tr className="bg-gray-50/95 border-b border-gray-200">
            {/* Sticky Column 1: NO. */}
            <th
              scope="col"
              className="sticky left-0 z-20 bg-gray-50 py-3 px-3 text-[11px] font-bold text-gray-500 uppercase tracking-wider w-12 text-center"
            >
              NO.
            </th>

            {/* Sticky Column 2: EMPLOYEE */}
            <th
              scope="col"
              onClick={() => handleSort('employee')}
              className="sticky left-12 z-20 bg-gray-50 py-3 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider min-w-[200px] cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
            >
              <div className="inline-flex items-center gap-1">
                <span>EMPLOYEE</span>
                {renderSortIcon('employee')}
              </div>
            </th>

            {/* Sticky Column 3: JOB TITLE */}
            <th
              scope="col"
              onClick={() => handleSort('jobTitle')}
              className="sticky left-[248px] z-20 bg-gray-50 py-3 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider min-w-[170px] border-r-2 border-r-gray-300 shadow-[4px_0_6px_-2px_rgba(0,0,0,0.08)] cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
            >
              <div className="inline-flex items-center gap-1">
                <span>JOB TITLE</span>
                {renderSortIcon('jobTitle')}
              </div>
            </th>

            {/* Dynamic Skill Columns */}
            {skills.map((skill) => {
              const isSelected = skill.id === effectiveSelectedSkillId;
              const skillActual = calculateSkillColumnActual(skill.id, effectiveEmployees);

              return (
                <th
                  key={skill.id}
                  scope="col"
                  tabIndex={0}
                  data-testid={`skill-column-header-${skill.id}`}
                  onClick={() => onSelectSkill(skill.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSkill(skill.id);
                    }
                  }}
                  className={`py-3 px-4 text-center min-w-[190px] cursor-pointer transition-colors select-none ${isSelected
                    ? 'bg-indigo-50/80 border-b-2 border-b-indigo-600'
                    : 'bg-gray-50 hover:bg-gray-100/80'
                    }`}
                >
                  <div
                    className={`text-[11px] uppercase tracking-wide inline-flex items-center justify-center gap-1 font-semibold ${
                      isSelected
                        ? 'text-[oklch(0.28_0.14_265)]'
                        : 'text-indigo-600 hover:text-indigo-700'
                    }`}
                  >
                    {isSelected && <span aria-hidden="true">★</span>}
                    <span>{skill.name}</span>
                    <span aria-hidden="true">↗</span>
                  </div>
                  <div
                    className={`text-[10px] mt-0.5 font-mono font-semibold inline-flex items-center justify-center gap-1.5 ${
                      isSelected ? 'text-[oklch(0.32_0.12_265)]' : 'text-gray-500'
                    }`}
                  >
                    <span>
                      TARGET {formatSkillLevel(skill.targetLevel)} • ACTUAL{' '}
                      {formatSkillLevel(skillActual)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Sort by ${skill.name}`}
                      title={`Sort by ${skill.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSort(`skill:${skill.id}`);
                      }}
                      className="inline-flex items-center justify-center rounded p-0.5 hover:bg-gray-200/70 transition-colors cursor-pointer"
                    >
                      {sortConfig.key === `skill:${skill.id}` ? (
                        sortConfig.direction === 'asc' ? (
                          <ChevronUp size={13} strokeWidth={3} className="text-blue-500" />
                        ) : (
                          <ChevronDown size={13} strokeWidth={3} className="text-blue-500" />
                        )
                      ) : (
                        <ArrowUpDown size={11} className="text-gray-400" />
                      )}
                    </button>
                  </div>
                </th>
              );
            })}

            {/* Sticky Right Column: AVERAGE */}
            <th
              scope="col"
              onClick={() => handleSort('average')}
              className="sticky right-0 z-20 bg-gray-50 py-3 px-4 text-[11px] font-bold text-gray-500 uppercase tracking-wider text-right min-w-[96px] border-l border-gray-200 cursor-pointer select-none hover:bg-gray-200/50 transition-colors"
            >
              <div className="inline-flex items-center justify-end gap-1">
                <span>AVERAGE</span>
                {renderSortIcon('average')}
              </div>
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-gray-100 bg-white">
          {displayedEmployees.length === 0 ? (
            <tr>
              <td
                colSpan={skills.length + 4}
                className="py-8 text-center text-xs text-gray-500"
              >
                No employees assessed in this capability group for the selected period.
              </td>
            </tr>
          ) : (
            paginatedEmployees.map((row, index) => {
              const computedAvg = calculateEmployeeRowAverage(row, skills);
              const assessedCount = skills.reduce((count, skill) => {
                const cell = row.skills?.find((c) => c.skillId === skill.id);
                return cell && cell.level !== null && cell.level !== undefined ? count + 1 : count;
              }, 0);

              return (
                <tr
                  key={row.employee.id}
                  data-testid={`matrix-employee-row-${row.employee.id}`}
                  className="group hover:bg-gray-50/60 transition-colors"
                >
                  {/* Sticky Column 1: NO. */}
                  <td className="sticky left-0 z-10 bg-white group-hover:bg-gray-50 py-3 px-3 text-center text-gray-500 font-mono">
                    {startIndex + index + 1}
                  </td>

                  {/* Sticky Column 2: EMPLOYEE */}
                  <td className="sticky left-12 z-10 bg-white group-hover:bg-gray-50 py-3 px-4">
                    {inRouter ? (
                      <Link
                        to={`/employees?search=${encodeURIComponent(row.employee.fullName)}`}
                        data-testid={`employee-link-${row.employee.id}`}
                        className="font-semibold text-indigo-600 hover:text-indigo-800 hover:underline inline-flex items-center gap-1"
                      >
                        <span>{row.employee.fullName}</span>
                        <span aria-hidden="true" className="text-[10px]">
                          ↗
                        </span>
                      </Link>
                    ) : (
                      <a
                        href={`/employees?search=${encodeURIComponent(row.employee.fullName)}`}
                        data-testid={`employee-link-${row.employee.id}`}
                        className="font-semibold text-indigo-600 hover:text-indigo-800 hover:underline inline-flex items-center gap-1"
                      >
                        <span>{row.employee.fullName}</span>
                        <span aria-hidden="true" className="text-[10px]">
                          ↗
                        </span>
                      </a>
                    )}
                    <div className="text-[11px] text-gray-400 font-mono mt-0.5">
                      {row.employee.id}
                    </div>
                  </td>

                  {/* Sticky Column 3: JOB TITLE */}
                  <td className="sticky left-[248px] z-10 bg-white group-hover:bg-gray-50 py-3 px-4 text-gray-600 border-r-2 border-r-gray-300 shadow-[4px_0_6px_-2px_rgba(0,0,0,0.08)]">
                    {row.employee.jobTitle || '-'}
                  </td>

                  {/* Dynamic Skill Cells */}
                  {skills.map((skill) => {
                    const isSelected = skill.id === effectiveSelectedSkillId;
                    const cell = row.skills?.find((c) => c.skillId === skill.id);
                    const level =
                      cell && cell.level !== null && cell.level !== undefined
                        ? cell.level
                        : null;
                    const cellKey = getQuickAssessCellKey(row.employee.id, skill.id);
                    const originalLevel = originalLevelLookup.get(cellKey) ?? null;
                    const isModified = isQuickAssessMode && level !== originalLevel;
                    const displayValue = level === null ? '-' : String(level);

                    return (
                      <td
                        key={skill.id}
                        className={`py-3 px-4 text-center ${isSelected ? 'bg-indigo-50/35' : ''
                          }`}
                      >
                        {isQuickAssessMode ? (
                          <select
                            data-testid={`quick-assess-select-${row.employee.id}-${skill.id}`}
                            aria-label={`Level for ${row.employee.fullName} - ${skill.name}`}
                            value={level === null ? '' : String(level)}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 5) {
                                onChangeDraftLevel?.(row.employee.id, skill.id, parsed);
                              }
                            }}
                            className={`w-14 h-7 rounded-md border text-xs font-bold font-mono text-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 ${getSkillLevelBadgeClass(
                              level
                            )} ${isModified ? 'ring-2 ring-indigo-500 border-indigo-500' : ''}`}
                          >
                            {level === null && <option value="">-</option>}
                            {[0, 1, 2, 3, 4, 5].map((lvl) => (
                              <option key={lvl} value={String(lvl)}>
                                {lvl}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            data-testid={`matrix-cell-${row.employee.id}-${skill.id}`}
                            onClick={() => {
                              if (onSelectCell) {
                                onSelectCell(row.employee, skill, level);
                              } else {
                                onSelectSkill(skill.id);
                              }
                            }}
                            className={`w-8 h-7 rounded-md border text-xs font-bold font-mono inline-flex items-center justify-center transition-transform hover:scale-105 cursor-pointer ${getSkillLevelBadgeClass(
                              level
                            )}`}
                          >
                            {displayValue}
                          </button>
                        )}
                      </td>
                    );
                  })}

                  {/* Sticky Right Column: AVERAGE */}
                  <td
                    data-testid={`employee-average-${row.employee.id}`}
                    title={
                      skills.length > 0
                        ? `${assessedCount} of ${skills.length} skills assessed`
                        : undefined
                    }
                    className="sticky right-0 z-10 bg-gray-50/90 group-hover:bg-gray-100/80 py-2.5 px-4 text-right font-bold font-mono text-gray-900 border-l border-gray-100"
                  >
                    <div>{formatSkillLevel(computedAvg)}</div>
                    {skills.length > 0 && (
                      <div
                        data-testid={`employee-assessed-ratio-${row.employee.id}`}
                        className="text-[10px] font-normal text-gray-400 leading-tight mt-0.5"
                      >
                        {assessedCount}/{skills.length}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>

        {skills.length > 0 && (
          <tfoot>
            <tr
              data-testid="skill-average-row"
              className="bg-gray-50 border-t-2 border-t-gray-200 font-bold"
            >
              <td
                colSpan={3}
                className="sticky left-0 z-20 bg-gray-50 py-3 px-4 text-xs font-bold text-gray-700 uppercase tracking-wider border-r-2 border-r-gray-300 shadow-[4px_0_6px_-2px_rgba(0,0,0,0.08)]"
              >
                Skill Average
              </td>
              {skills.map((skill) => {
                const isSelected = skill.id === effectiveSelectedSkillId;
                const colActual = calculateSkillColumnActual(skill.id, effectiveEmployees);
                return (
                  <td
                    key={skill.id}
                    data-testid={`skill-average-cell-${skill.id}`}
                    className={`py-3 px-4 text-center font-mono text-xs font-bold text-gray-800 ${
                      isSelected ? 'bg-indigo-50/60 text-indigo-700' : 'bg-gray-50'
                    }`}
                  >
                    {formatSkillLevel(colActual)}
                  </td>
                );
              })}
              <td
                data-testid="skill-average-overall"
                className="sticky right-0 z-20 bg-indigo-50/90 py-3 px-4 text-right font-mono text-xs font-bold text-indigo-700 border-l border-gray-200"
              >
                {formatSkillLevel(overallGroupActual)}
              </td>
            </tr>
          </tfoot>
        )}
      </table>
      </div>

      {displayedEmployees.length > MATRIX_PAGE_SIZE && (
        <div
          data-testid="matrix-pagination"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1 text-xs text-gray-600"
        >
          <span data-testid="matrix-pagination-summary">
            Showing <strong className="text-gray-900">{startIndex + 1}</strong>–
            <strong className="text-gray-900">
              {Math.min(startIndex + MATRIX_PAGE_SIZE, displayedEmployees.length)}
            </strong>{' '}
            of <strong className="text-gray-900">{displayedEmployees.length}</strong> members
          </span>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              data-testid="matrix-page-prev"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>

            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                data-testid={`matrix-page-${pageNum}`}
                aria-current={pageNum === safePage ? 'page' : undefined}
                onClick={() => setCurrentPage(pageNum)}
                className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  pageNum === safePage
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {pageNum}
              </button>
            ))}

            <button
              type="button"
              data-testid="matrix-page-next"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, Math.min(p, totalPages) + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
