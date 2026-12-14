import { describe, it, expect } from '@jest/globals';
import {
  isValidLevel,
  calculateSkillActualLevel,
  calculateGroupTargetLevel,
  calculateGroupActualLevel,
  calculateSkillGap,
  calculateLevelDistribution,
  calculateDistinctAssessedEmployees,
} from '../services/skillDashboardMetrics';

describe('Skill Dashboard Metrics Calculation Service (SD-08)', () => {
  describe('1. isValidLevel', () => {
    it('accepts valid finite numbers in the range [0, 5]', () => {
      expect(isValidLevel(0)).toBe(true);
      expect(isValidLevel(1)).toBe(true);
      expect(isValidLevel(2)).toBe(true);
      expect(isValidLevel(3)).toBe(true);
      expect(isValidLevel(4)).toBe(true);
      expect(isValidLevel(5)).toBe(true);
    });

    it('accepts valid floating-point numbers in the range [0, 5]', () => {
      expect(isValidLevel(0.001)).toBe(true);
      expect(isValidLevel(1.5)).toBe(true);
      expect(isValidLevel(2.75)).toBe(true);
      expect(isValidLevel(4.999)).toBe(true);
    });

    it('rejects boundary outliers (< 0 and > 5)', () => {
      expect(isValidLevel(-0.0001)).toBe(false);
      expect(isValidLevel(-1)).toBe(false);
      expect(isValidLevel(-5)).toBe(false);
      expect(isValidLevel(5.0001)).toBe(false);
      expect(isValidLevel(5.1)).toBe(false);
      expect(isValidLevel(6)).toBe(false);
      expect(isValidLevel(100)).toBe(false);
    });

    it('rejects null and undefined', () => {
      expect(isValidLevel(null)).toBe(false);
      expect(isValidLevel(undefined)).toBe(false);
    });

    it('rejects NaN, Infinity, and -Infinity', () => {
      expect(isValidLevel(NaN)).toBe(false);
      expect(isValidLevel(Infinity)).toBe(false);
      expect(isValidLevel(-Infinity)).toBe(false);
    });

    it('rejects non-numeric types', () => {
      expect(isValidLevel('3')).toBe(false);
      expect(isValidLevel('0')).toBe(false);
      expect(isValidLevel('')).toBe(false);
      expect(isValidLevel(true)).toBe(false);
      expect(isValidLevel(false)).toBe(false);
      expect(isValidLevel({})).toBe(false);
      expect(isValidLevel([])).toBe(false);
      expect(isValidLevel([2])).toBe(false);
    });
  });

  describe('2. calculateSkillActualLevel', () => {
    it('calculates the arithmetic mean of valid levels', () => {
      expect(calculateSkillActualLevel([1, 2, 3])).toBe(2);
      expect(calculateSkillActualLevel([2, 3])).toBe(2.5);
      expect(calculateSkillActualLevel([0, 5])).toBe(2.5);
      expect(calculateSkillActualLevel([4])).toBe(4);
    });

    it('does not round the result', () => {
      // 1 + 2 + 4 = 7 / 3 = 2.3333333333333335
      const result = calculateSkillActualLevel([1, 2, 4]);
      expect(result).toBe(7 / 3);
      expect(result).not.toBe(2.3);
      expect(result).not.toBe(2.33);

      // 1 + 2 = 3 / 2 = 1.5
      expect(calculateSkillActualLevel([1, 2])).toBe(1.5);
    });

    it('filters out invalid values, null, undefined, NaN, and Infinity', () => {
      const levels = [2, null, undefined, NaN, 6, -1, Infinity, -Infinity, 4];
      // valid levels are [2, 4], sum = 6, count = 2 -> mean = 3
      expect(calculateSkillActualLevel(levels)).toBe(3);
    });

    it('returns null when given an empty array or no valid data', () => {
      expect(calculateSkillActualLevel([])).toBeNull();
      expect(calculateSkillActualLevel([null, undefined, NaN, 6, -1])).toBeNull();
      expect(calculateSkillActualLevel(null)).toBeNull();
      expect(calculateSkillActualLevel(undefined)).toBeNull();
    });

    it('handles boundary values 0 and 5 properly', () => {
      expect(calculateSkillActualLevel([0, 0, 0])).toBe(0);
      expect(calculateSkillActualLevel([5, 5])).toBe(5);
      expect(calculateSkillActualLevel([0, 5])).toBe(2.5);
    });
  });

  describe('3. calculateGroupTargetLevel', () => {
    it('returns groupTargetLevel when it is valid', () => {
      expect(calculateGroupTargetLevel(3, [])).toBe(3);
      expect(calculateGroupTargetLevel(0, [])).toBe(0);
      expect(calculateGroupTargetLevel(5, [])).toBe(5);
      expect(calculateGroupTargetLevel(2.5, [])).toBe(2.5);

      // Even if skills exist, direct valid groupTargetLevel takes precedence
      const skills = [
        { status: 'ACTIVE', targetLevel: 1 },
        { status: 'ACTIVE', targetLevel: 2 },
      ];
      expect(calculateGroupTargetLevel(4, skills)).toBe(4);
    });

    it('falls back to average of ACTIVE skills with valid targetLevel when groupTargetLevel is null', () => {
      const skills = [
        { status: 'ACTIVE', targetLevel: 2 },
        { status: 'ACTIVE', targetLevel: 4 },
      ];
      expect(calculateGroupTargetLevel(null, skills)).toBe(3);
    });

    it('falls back to average of ACTIVE skills with valid targetLevel when groupTargetLevel is undefined', () => {
      const skills = [
        { status: 'ACTIVE', targetLevel: 3 },
        { status: 'ACTIVE', targetLevel: 4 },
      ];
      expect(calculateGroupTargetLevel(undefined, skills)).toBe(3.5);
    });

    it('ignores INACTIVE skills during fallback', () => {
      const skills = [
        { status: 'ACTIVE', targetLevel: 2 },
        { status: 'INACTIVE', targetLevel: 5 },
        { status: 'INACTIVE', targetLevel: 4 },
      ];
      // Only ACTIVE skill with targetLevel 2 is considered
      expect(calculateGroupTargetLevel(null, skills)).toBe(2);
    });

    it('ignores skills with missing or invalid targetLevel during fallback', () => {
      const skills = [
        { status: 'ACTIVE', targetLevel: 3 },
        { status: 'ACTIVE', targetLevel: null },
        { status: 'ACTIVE', targetLevel: undefined },
        { status: 'ACTIVE', targetLevel: NaN },
        { status: 'ACTIVE', targetLevel: 6 },
        { status: 'ACTIVE', targetLevel: -1 },
        { status: 'ACTIVE', targetLevel: 5 },
      ];
      // Valid active skills are 3 and 5 -> average = 4
      expect(calculateGroupTargetLevel(null, skills)).toBe(4);
    });

    it('does not round the fallback average', () => {
      const skills = [
        { status: 'ACTIVE', targetLevel: 1 },
        { status: 'ACTIVE', targetLevel: 2 },
        { status: 'ACTIVE', targetLevel: 4 },
      ];
      // 1 + 2 + 4 = 7 / 3
      const result = calculateGroupTargetLevel(null, skills);
      expect(result).toBe(7 / 3);
      expect(result).not.toBe(2.3);
    });

    it('returns null when fallback has no valid active skills or empty skills array', () => {
      expect(calculateGroupTargetLevel(null, [])).toBeNull();
      expect(calculateGroupTargetLevel(undefined, [])).toBeNull();
      expect(calculateGroupTargetLevel(null, null)).toBeNull();
      expect(calculateGroupTargetLevel(null, undefined)).toBeNull();

      const inactiveSkills = [
        { status: 'INACTIVE', targetLevel: 4 },
        { status: 'INACTIVE', targetLevel: 5 },
      ];
      expect(calculateGroupTargetLevel(null, inactiveSkills)).toBeNull();

      const invalidTargetSkills = [
        { status: 'ACTIVE', targetLevel: null },
        { status: 'ACTIVE', targetLevel: 7 },
      ];
      expect(calculateGroupTargetLevel(null, invalidTargetSkills)).toBeNull();
    });

    it('returns null when groupTargetLevel is out of range, NaN, or Infinity', () => {
      expect(calculateGroupTargetLevel(-1, [{ status: 'ACTIVE', targetLevel: 3 }])).toBeNull();
      expect(calculateGroupTargetLevel(6, [{ status: 'ACTIVE', targetLevel: 3 }])).toBeNull();
      expect(calculateGroupTargetLevel(NaN, [{ status: 'ACTIVE', targetLevel: 3 }])).toBeNull();
      expect(calculateGroupTargetLevel(Infinity, [{ status: 'ACTIVE', targetLevel: 3 }])).toBeNull();
    });
  });

  describe('4. calculateGroupActualLevel', () => {
    it('calculates average of valid actual levels', () => {
      expect(calculateGroupActualLevel([2, 3])).toBe(2.5);
      expect(calculateGroupActualLevel([0, 5])).toBe(2.5);
      expect(calculateGroupActualLevel([1, 2, 3, 4])).toBe(2.5);
    });

    it('does not include skills without valid data in denominator', () => {
      // 3 valid skills (2, 4, 3) out of 7 elements. Sum = 9, Denominator = 3 -> Average = 3.0
      // If null were included, denominator would be 7 (9/7 = 1.285)
      const skillLevels = [2, null, 4, undefined, NaN, 6, 3];
      expect(calculateGroupActualLevel(skillLevels)).toBe(3);
    });

    it('does not round the result', () => {
      const result = calculateGroupActualLevel([1, 2, 4]);
      expect(result).toBe(7 / 3);
      expect(result).not.toBe(2.3);
    });

    it('returns null when given empty array or no valid levels', () => {
      expect(calculateGroupActualLevel([])).toBeNull();
      expect(calculateGroupActualLevel([null, undefined, NaN, -1, 6, Infinity])).toBeNull();
      expect(calculateGroupActualLevel(null)).toBeNull();
      expect(calculateGroupActualLevel(undefined)).toBeNull();
    });

    it('handles boundary values 0 and 5', () => {
      expect(calculateGroupActualLevel([0, 0])).toBe(0);
      expect(calculateGroupActualLevel([5, 5])).toBe(5);
      expect(calculateGroupActualLevel([0, 5])).toBe(2.5);
    });
  });

  describe('5. calculateSkillGap', () => {
    it('calculates actualLevel - targetLevel for valid values', () => {
      expect(calculateSkillGap(1.5, 3)).toBe(-1.5);
      expect(calculateSkillGap(3, 3)).toBe(0);
      expect(calculateSkillGap(4, 2)).toBe(2);
      expect(calculateSkillGap(2.5, 3)).toBe(-0.5);
    });

    it('handles boundary values 0 and 5', () => {
      expect(calculateSkillGap(0, 5)).toBe(-5);
      expect(calculateSkillGap(5, 0)).toBe(5);
      expect(calculateSkillGap(0, 0)).toBe(0);
      expect(calculateSkillGap(5, 5)).toBe(0);
    });

    it('does not round the result', () => {
      // (7/3) - 3 = 2.3333333333333335 - 3 = -0.6666666666666665
      const actual = 7 / 3;
      const target = 3;
      const gap = calculateSkillGap(actual, target);
      expect(gap).toBe(actual - target);
      expect(gap).not.toBe(-0.7);
    });

    it('returns null if actualLevel is invalid, null, undefined, NaN, or Infinity', () => {
      expect(calculateSkillGap(null, 3)).toBeNull();
      expect(calculateSkillGap(undefined, 3)).toBeNull();
      expect(calculateSkillGap(NaN, 3)).toBeNull();
      expect(calculateSkillGap(Infinity, 3)).toBeNull();
      expect(calculateSkillGap(-1, 3)).toBeNull();
      expect(calculateSkillGap(6, 3)).toBeNull();
    });

    it('returns null if targetLevel is invalid, null, undefined, NaN, or Infinity', () => {
      expect(calculateSkillGap(3, null)).toBeNull();
      expect(calculateSkillGap(3, undefined)).toBeNull();
      expect(calculateSkillGap(3, NaN)).toBeNull();
      expect(calculateSkillGap(3, Infinity)).toBeNull();
      expect(calculateSkillGap(3, -1)).toBeNull();
      expect(calculateSkillGap(3, 6)).toBeNull();
    });

    it('returns null if both values are invalid or missing', () => {
      expect(calculateSkillGap(null, null)).toBeNull();
      expect(calculateSkillGap(undefined, undefined)).toBeNull();
      expect(calculateSkillGap(-1, 6)).toBeNull();
      expect(calculateSkillGap(NaN, NaN)).toBeNull();
    });
  });

  describe('6. calculateLevelDistribution', () => {
    it('returns exactly 6 elements for levels 0, 1, 2, 3, 4, 5', () => {
      const distribution = calculateLevelDistribution([]);
      expect(distribution).toHaveLength(6);
      expect(distribution).toEqual([
        { level: 0, count: 0 },
        { level: 1, count: 0 },
        { level: 2, count: 0 },
        { level: 3, count: 0 },
        { level: 4, count: 0 },
        { level: 5, count: 0 },
      ]);
    });

    it('correctly counts each valid integer level across all 6 score levels', () => {
      const levels = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5];
      const distribution = calculateLevelDistribution(levels);

      expect(distribution).toEqual([
        { level: 0, count: 1 },
        { level: 1, count: 2 },
        { level: 2, count: 3 },
        { level: 3, count: 4 },
        { level: 4, count: 5 },
        { level: 5, count: 1 },
      ]);
    });

    it('only counts valid integers in [0, 5], ignoring floats, negatives, and > 5', () => {
      const levels = [
        0,
        1,
        2.5, // float -> ignored
        3.14, // float -> ignored
        -1, // < 0 -> ignored
        6, // > 5 -> ignored
        7, // > 5 -> ignored
        null,
        undefined,
        NaN,
        Infinity,
        4,
        5,
      ];
      const distribution = calculateLevelDistribution(levels);

      expect(distribution).toEqual([
        { level: 0, count: 1 },
        { level: 1, count: 1 },
        { level: 2, count: 0 },
        { level: 3, count: 0 },
        { level: 4, count: 1 },
        { level: 5, count: 1 },
      ]);
    });

    it('handles null and undefined input gracefully', () => {
      expect(calculateLevelDistribution(null)).toEqual([
        { level: 0, count: 0 },
        { level: 1, count: 0 },
        { level: 2, count: 0 },
        { level: 3, count: 0 },
        { level: 4, count: 0 },
        { level: 5, count: 0 },
      ]);
      expect(calculateLevelDistribution(undefined)).toEqual([
        { level: 0, count: 0 },
        { level: 1, count: 0 },
        { level: 2, count: 0 },
        { level: 3, count: 0 },
        { level: 4, count: 0 },
        { level: 5, count: 0 },
      ]);
    });
  });

  describe('7. calculateDistinctAssessedEmployees', () => {
    it('counts unique employeeId with valid levels', () => {
      const assessments = [
        { employeeId: 'emp-1', level: 3 },
        { employeeId: 'emp-2', level: 4 },
        { employeeId: 'emp-3', level: 2 },
      ];
      expect(calculateDistinctAssessedEmployees(assessments)).toBe(3);
    });

    it('deduplicates multiple assessments for the same employeeId', () => {
      const assessments = [
        { employeeId: 'emp-1', level: 3 },
        { employeeId: 'emp-1', level: 4 },
        { employeeId: 'emp-1', level: 5 },
        { employeeId: 'emp-2', level: 2 },
      ];
      expect(calculateDistinctAssessedEmployees(assessments)).toBe(2);
    });

    it('ignores assessments with invalid or missing levels', () => {
      const assessments = [
        { employeeId: 'emp-1', level: null },
        { employeeId: 'emp-2', level: undefined },
        { employeeId: 'emp-3', level: NaN },
        { employeeId: 'emp-4', level: 6 },
        { employeeId: 'emp-5', level: -1 },
        { employeeId: 'emp-6', level: Infinity },
        { employeeId: 'emp-7', level: 2 },
      ];
      // Only emp-7 has a valid level
      expect(calculateDistinctAssessedEmployees(assessments)).toBe(1);
    });

    it('counts an employee if they have at least one valid assessment among invalid ones', () => {
      const assessments = [
        { employeeId: 'emp-1', level: null },
        { employeeId: 'emp-1', level: 3 },
        { employeeId: 'emp-2', level: 6 },
      ];
      // emp-1 has 1 valid assessment, emp-2 only has invalid
      expect(calculateDistinctAssessedEmployees(assessments)).toBe(1);
    });

    it('counts boundary levels 0 and 5 as valid assessments', () => {
      const assessments = [
        { employeeId: 'emp-1', level: 0 },
        { employeeId: 'emp-2', level: 5 },
      ];
      expect(calculateDistinctAssessedEmployees(assessments)).toBe(2);
    });

    it('ignores items with missing or empty employeeId', () => {
      const assessments = [
        { employeeId: '', level: 3 },
        { employeeId: null, level: 3 },
        { employeeId: undefined, level: 3 },
        { level: 3 },
        { employeeId: 'emp-valid', level: 3 },
      ];
      expect(calculateDistinctAssessedEmployees(assessments)).toBe(1);
    });

    it('handles numeric employeeId correctly', () => {
      const assessments = [
        { employeeId: 101, level: 3 },
        { employeeId: 102, level: 4 },
        { employeeId: 101, level: 5 },
      ];
      expect(calculateDistinctAssessedEmployees(assessments)).toBe(2);
    });

    it('returns 0 for empty array, null, or undefined', () => {
      expect(calculateDistinctAssessedEmployees([])).toBe(0);
      expect(calculateDistinctAssessedEmployees(null)).toBe(0);
      expect(calculateDistinctAssessedEmployees(undefined)).toBe(0);
    });
  });
});
