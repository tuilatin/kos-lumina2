/**
 * Skill Dashboard Metrics Calculation Service (SD-08)
 *
 * Provides pure calculation and validation functions for capability metrics:
 * - Level validity checks
 * - Skill actual levels
 * - Group target levels (with fallback to active skills)
 * - Group actual levels
 * - Skill gaps (actual - target)
 * - Level distribution across discrete levels [0..5]
 * - Distinct assessed employee counts
 *
 * Rules:
 * - Only finite numbers in [0, 5] are valid levels.
 * - Missing/invalid data is excluded from averages and never converted to 0.
 * - No rounding at calculation layer.
 * - Database-independent.
 */

export interface GroupSkillItem {
  status?: string | null | undefined;
  targetLevel?: number | null | undefined;
}

export interface AssessmentItem {
  employeeId?: string | number | null | undefined;
  level?: unknown;
}

export interface LevelDistributionItem {
  level: number;
  count: number;
}

/**
 * Validates whether a value is a finite number in the range [0, 5].
 * Rejects null, undefined, NaN, Infinity, -Infinity, strings, and values out of range.
 */
export function isValidLevel(level: unknown): level is number {
  return typeof level === 'number' && Number.isFinite(level) && level >= 0 && level <= 5;
}

/**
 * Calculates the arithmetic mean of valid skill assessment levels.
 * Returns null if there are no valid levels.
 * Does not round the result.
 */
export function calculateSkillActualLevel(
  levels: Array<number | null | undefined> | null | undefined
): number | null {
  if (!Array.isArray(levels) || levels.length === 0) {
    return null;
  }

  const validLevels = levels.filter(isValidLevel);
  if (validLevels.length === 0) {
    return null;
  }

  const sum = validLevels.reduce((acc, curr) => acc + curr, 0);
  return sum / validLevels.length;
}

/**
 * Determines the target level of a capability group.
 * - If groupTargetLevel is valid, returns that exact value.
 * - If groupTargetLevel is null or undefined, calculates the arithmetic mean of targetLevel
 *   from skills with status === 'ACTIVE' and valid targetLevel.
 * - Returns null if there is no valid data.
 * - Does not round the result.
 */
export function calculateGroupTargetLevel(
  groupTargetLevel: number | null | undefined,
  skills?: Array<GroupSkillItem> | null | undefined
): number | null {
  if (isValidLevel(groupTargetLevel)) {
    return groupTargetLevel;
  }

  if (groupTargetLevel === null || groupTargetLevel === undefined) {
    if (!Array.isArray(skills) || skills.length === 0) {
      return null;
    }

    const validActiveTargets = skills
      .filter(
        (s): s is GroupSkillItem & { targetLevel: number } =>
          Boolean(s) && s.status === 'ACTIVE' && isValidLevel(s.targetLevel)
      )
      .map((s) => s.targetLevel);

    if (validActiveTargets.length === 0) {
      return null;
    }

    const sum = validActiveTargets.reduce((acc, curr) => acc + curr, 0);
    return sum / validActiveTargets.length;
  }

  return null;
}

/**
 * Calculates the group actual level as the arithmetic mean of valid skill actual levels.
 * Skills with missing or invalid actual levels are not included in the denominator.
 * Returns null if no valid data exists.
 * Does not round the result.
 */
export function calculateGroupActualLevel(
  skillActualLevels: Array<number | null | undefined> | null | undefined
): number | null {
  if (!Array.isArray(skillActualLevels) || skillActualLevels.length === 0) {
    return null;
  }

  const validLevels = skillActualLevels.filter(isValidLevel);
  if (validLevels.length === 0) {
    return null;
  }

  const sum = validLevels.reduce((acc, curr) => acc + curr, 0);
  return sum / validLevels.length;
}

/**
 * Calculates the skill gap (actualLevel - targetLevel).
 * Returns null if either actualLevel or targetLevel is invalid/missing.
 * Does not round the result.
 */
export function calculateSkillGap(
  actualLevel: number | null | undefined,
  targetLevel: number | null | undefined
): number | null {
  if (!isValidLevel(actualLevel) || !isValidLevel(targetLevel)) {
    return null;
  }

  return actualLevel - targetLevel;
}

/**
 * Calculates the distribution of assessed levels across discrete integer levels 0, 1, 2, 3, 4, 5.
 * Only valid integers in [0, 5] are counted.
 * Returns an array with exactly 6 elements for levels 0 through 5.
 */
export function calculateLevelDistribution(
  levels: Array<number | null | undefined> | null | undefined
): LevelDistributionItem[] {
  const counts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  if (Array.isArray(levels)) {
    for (const lvl of levels) {
      if (typeof lvl === 'number' && Number.isInteger(lvl) && lvl >= 0 && lvl <= 5) {
        counts[lvl] = (counts[lvl] ?? 0) + 1;
      }
    }
  }

  return [0, 1, 2, 3, 4, 5].map((level) => ({
    level,
    count: counts[level] ?? 0,
  }));
}

/**
 * Counts the number of distinct employees who have at least one valid assessed level in [0, 5].
 * Duplicate employee IDs are counted only once.
 * Assessments with invalid levels or missing employee IDs are ignored.
 */
export function calculateDistinctAssessedEmployees(
  assessments: Array<AssessmentItem> | null | undefined
): number {
  if (!Array.isArray(assessments) || assessments.length === 0) {
    return 0;
  }

  const distinctEmployees = new Set<string | number>();

  for (const item of assessments) {
    if (
      item &&
      item.employeeId !== null &&
      item.employeeId !== undefined &&
      item.employeeId !== '' &&
      isValidLevel(item.level)
    ) {
      distinctEmployees.add(item.employeeId);
    }
  }

  return distinctEmployees.size;
}
