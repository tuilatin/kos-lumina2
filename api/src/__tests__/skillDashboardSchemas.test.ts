
import {
  createCapabilityFrameworkSchema,
  createCapabilityGroupSchema,
  createSkillSchema,
  createSkillAssessmentSchema,
  skillDashboardDashboardQuerySchema,
  updateSkillAssessmentSchema,
} from '../schemas/skillDashboard';

describe('skill dashboard request schemas', () => {
  it('trims code and name, rejects empty or whitespace-only values, and enforces max lengths', () => {
    const validFramework = {
      code: ' FRAMEWORK ',
      name: ' Data Engineering ',
    };

    const validGroup = {
      frameworkId: 'framework-1',
      code: ' DATA ',
      name: ' Data Engineering ',
    };

    const validSkill = {
      groupId: 'group-1',
      code: ' SQL ',
      name: ' SQL Database ',
    };

    // Trim khoảng trắng đầu/cuối.
    expect(createCapabilityFrameworkSchema.parse(validFramework)).toMatchObject({
      code: 'FRAMEWORK',
      name: 'Data Engineering',
    });

    expect(createCapabilityGroupSchema.parse(validGroup)).toMatchObject({
      code: 'DATA',
      name: 'Data Engineering',
    });

    expect(createSkillSchema.parse(validSkill)).toMatchObject({
      code: 'SQL',
      name: 'SQL Database',
    });

    // Từ chối chuỗi rỗng và chỉ chứa khoảng trắng.
    for (const schema of [
      createCapabilityFrameworkSchema,
      createCapabilityGroupSchema,
      createSkillSchema,
    ]) {
      expect(schema.safeParse({
        ...validGroup,
        code: '',
      }).success).toBe(false);

      expect(schema.safeParse({
        ...validGroup,
        code: '   ',
      }).success).toBe(false);

      expect(schema.safeParse({
        ...validGroup,
        name: '',
      }).success).toBe(false);

      expect(schema.safeParse({
        ...validGroup,
        name: '   ',
      }).success).toBe(false);
    }

    // Kiểm tra giới hạn độ dài.
    expect(createCapabilityGroupSchema.safeParse({
      ...validGroup,
      code: 'A'.repeat(50),
      name: 'N'.repeat(150),
    }).success).toBe(true);

    expect(createCapabilityGroupSchema.safeParse({
      ...validGroup,
      code: 'A'.repeat(51),
    }).success).toBe(false);

    expect(createCapabilityGroupSchema.safeParse({
      ...validGroup,
      name: 'N'.repeat(151),
    }).success).toBe(false);
  });

  it('coerces valid dashboard query values and rejects invalid periods', () => {
    expect(skillDashboardDashboardQuerySchema.parse({
      year: '2026',
      quarter: 'Q1',
    })).toEqual({
      year: 2026,
      quarter: 'Q1',
    });

    expect(skillDashboardDashboardQuerySchema.safeParse({
      year: '2026',
      quarter: 'Q5',
    }).success).toBe(false);

    expect(skillDashboardDashboardQuerySchema.safeParse({
      year: 'not-a-year',
      quarter: 'Q1',
    }).success).toBe(false);

    expect(skillDashboardDashboardQuerySchema.safeParse({
      year: '1999',
      quarter: 'Q1',
    }).success).toBe(false);

    expect(skillDashboardDashboardQuerySchema.safeParse({
      year: '2101',
      quarter: 'Q1',
    }).success).toBe(false);
  });

  it('rejects invalid group target levels and negative display order', () => {
    const validGroup = {
      frameworkId: 'framework-1',
      code: 'DATA',
      name: 'Data Engineering',
    };

    expect(createCapabilityGroupSchema.safeParse({
      ...validGroup,
      targetLevel: 6,
    }).success).toBe(false);

    expect(createCapabilityGroupSchema.safeParse({
      ...validGroup,
      displayOrder: -1,
    }).success).toBe(false);

    expect(createCapabilityGroupSchema.safeParse({
      ...validGroup,
      targetLevel: 0,
    }).success).toBe(true);

    expect(createCapabilityGroupSchema.parse(validGroup)).toMatchObject({
      status: 'ACTIVE',
      displayOrder: 0,
    });
  });

  it('requires an integer assessment level from zero to five', () => {
    const assessment = {
      employeeId: 'employee-1',
      groupId: 'group-1',
      skillId: 'skill-1',
      year: 2026,
      quarter: 'Q1',
    };

    expect(createSkillAssessmentSchema.safeParse({
      ...assessment,
      level: 0,
    }).success).toBe(true);

    expect(createSkillAssessmentSchema.safeParse({
      ...assessment,
      level: 5,
    }).success).toBe(true);

    expect(createSkillAssessmentSchema.safeParse({
      ...assessment,
      level: 6,
    }).success).toBe(false);

    expect(createSkillAssessmentSchema.safeParse({
      ...assessment,
      level: 2.5,
    }).success).toBe(false);

    expect(createSkillAssessmentSchema.safeParse({
      ...assessment,
      year: 1999,
      level: 3,
    }).success).toBe(false);
  });

  it('rejects empty assessment updates and overlong notes', () => {
    expect(updateSkillAssessmentSchema.safeParse({}).success).toBe(false);

    expect(updateSkillAssessmentSchema.safeParse({
      note: 'x'.repeat(2001),
    }).success).toBe(false);
  });
});
