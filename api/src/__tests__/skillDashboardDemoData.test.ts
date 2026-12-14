import { describe, it, expect } from '@jest/globals';
import { buildDemoData } from '../demo/demoData';

describe('SD-06: Skill Dashboard Synthetic Demo Data', () => {
  const fixedDate = new Date('2026-11-26T10:00:00Z');
  const data = buildDemoData(fixedDate);

  it('uses only synthetic @example.test identities with IDs <= 20 chars', () => {
    expect(data.employees.length).toBeGreaterThanOrEqual(7);
    for (const emp of data.employees) {
      expect(emp.id.length).toBeLessThanOrEqual(20);
      expect(emp.email).toMatch(/@example\.test$/);
      expect(emp.typeName).toBe('Full-time');
    }
  });

  it('seeds active/inactive frameworks, groups (including fallback target and unassessed group), and skills', () => {
    expect(data.capabilityFrameworks.some((fw) => fw.status === 'ACTIVE')).toBe(true);
    expect(data.capabilityFrameworks.some((fw) => fw.status === 'INACTIVE')).toBe(true);

    // Group with null targetLevel to verify Target Fallback calculation
    const fallbackGroup = data.capabilityGroups.find((g) => g.targetLevel === null);
    expect(fallbackGroup).toBeDefined();

    // Group with zero assessments (MVP Delivery)
    const mvpGroup = data.capabilityGroups.find((g) => g.code === 'GRP-MVP');
    expect(mvpGroup).toBeDefined();
    const mvpSkillIds = new Set(data.skills.filter((s) => s.groupId === mvpGroup!.id).map((s) => s.id));
    const mvpAssessments = data.skillAssessments.filter((a) => mvpSkillIds.has(a.skillId));
    expect(mvpAssessments).toHaveLength(0);

    // Inactive skill that still has historical assessments
    const inactiveSkill = data.skills.find((s) => s.status === 'INACTIVE');
    expect(inactiveSkill).toBeDefined();
    const inactiveHistory = data.skillAssessments.filter((a) => a.skillId === inactiveSkill!.id);
    expect(inactiveHistory.length).toBeGreaterThan(0);
  });

  it('satisfies all database integrity constraints (integer levels 0..5, unique keys, valid FKs, multi-quarter)', () => {
    const employeeIds = new Set(data.employees.map((e) => e.id));
    const frameworkIds = new Set(data.capabilityFrameworks.map((f) => f.id));
    const groupIds = new Set(data.capabilityGroups.map((g) => g.id));
    const skillIds = new Set(data.skills.map((s) => s.id));

    for (const group of data.capabilityGroups) {
      expect(frameworkIds.has(group.frameworkId)).toBe(true);
      if (group.targetLevel !== null && group.targetLevel !== undefined) {
        expect(Number.isInteger(group.targetLevel)).toBe(true);
        expect(group.targetLevel).toBeGreaterThanOrEqual(0);
        expect(group.targetLevel).toBeLessThanOrEqual(5);
      }
    }

    const frameworkSkillCodes = new Set<string>();
    for (const skill of data.skills) {
      expect(frameworkIds.has(skill.frameworkId)).toBe(true);
      expect(groupIds.has(skill.groupId)).toBe(true);
      const codeKey = `${skill.frameworkId}:${skill.code}`;
      expect(frameworkSkillCodes.has(codeKey)).toBe(false);
      frameworkSkillCodes.add(codeKey);
      if (skill.targetLevel !== null && skill.targetLevel !== undefined) {
        expect(Number.isInteger(skill.targetLevel)).toBe(true);
        expect(skill.targetLevel).toBeGreaterThanOrEqual(0);
        expect(skill.targetLevel).toBeLessThanOrEqual(5);
      }
    }

    const assessmentUniqueKeys = new Set<string>();
    const periods = new Set<string>();
    for (const assessment of data.skillAssessments) {
      expect(employeeIds.has(assessment.employeeId)).toBe(true);
      expect(employeeIds.has(assessment.assessedBy)).toBe(true);
      expect(skillIds.has(assessment.skillId)).toBe(true);
      expect(Number.isInteger(assessment.level)).toBe(true);
      expect(assessment.level).toBeGreaterThanOrEqual(0);
      expect(assessment.level).toBeLessThanOrEqual(5);

      const uniqueKey = `${assessment.employeeId}:${assessment.skillId}:${assessment.year}:${assessment.quarter}`;
      expect(assessmentUniqueKeys.has(uniqueKey)).toBe(false);
      assessmentUniqueKeys.add(uniqueKey);
      periods.add(`${assessment.year}-${assessment.quarter}`);
    }

    // Must cover multiple quarters
    expect(periods.size).toBeGreaterThanOrEqual(3);

    // Period locks cover both locked and open quarters
    expect(data.skillPeriodLocks.some((p) => p.isLocked === true)).toBe(true);
    expect(data.skillPeriodLocks.some((p) => p.isLocked === false)).toBe(true);

    // Audit logs reference valid actors
    expect(data.skillAuditLogs.length).toBeGreaterThanOrEqual(3);
    for (const log of data.skillAuditLogs) {
      expect(employeeIds.has(log.changedBy)).toBe(true);
    }

    // EmployeeCapabilityGroup memberships reference valid employees & groups, are unique, and include unassessed members
    expect(data.employeeCapabilityGroups.length).toBeGreaterThanOrEqual(10);
    const membershipKeys = new Set<string>();
    for (const m of data.employeeCapabilityGroups) {
      expect(employeeIds.has(m.employeeId)).toBe(true);
      expect(groupIds.has(m.groupId)).toBe(true);
      if (m.assignedBy) expect(employeeIds.has(m.assignedBy)).toBe(true);
      const key = `${m.employeeId}:${m.groupId}`;
      expect(membershipKeys.has(key)).toBe(false);
      membershipKeys.add(key);
    }
    // MVP Delivery has assigned members even though it has 0 assessments
    expect(data.employeeCapabilityGroups.some((m) => m.groupId === 'DEMO-GRP-MVP')).toBe(true);
  });
});
