import { z } from 'zod';
import { optionalString, requiredString } from './common';

export const skillDashboardQuarterSchema = z.enum(['Q1', 'Q2', 'Q3', 'Q4']);
export const skillDashboardStatusSchema = z.enum(['ACTIVE', 'INACTIVE']);

const yearSchema = z.coerce.number().int().min(2000).max(2100);
const levelSchema = z.number().int().min(0).max(5);
const idSchema = z.string().min(1).max(50);
const codeSchema = z.string().trim().min(1).max(50);
const nameSchema = z.string().trim().min(1).max(150);
const descriptionSchema = optionalString(2000);
const targetLevelSchema = levelSchema.nullable().optional();

export const skillDashboardAuditEntityTypeSchema = z.enum([
  'FRAMEWORK',
  'GROUP',
  'SKILL',
  'ASSESSMENT',
  'PERIOD_LOCK',
]);

export const skillDashboardAuditQuerySchema = z.object({
  entityType: skillDashboardAuditEntityTypeSchema.optional(),
  entityId: idSchema.optional(),
  year: yearSchema.optional(),
  quarter: skillDashboardQuarterSchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const skillDashboardPeriodQuerySchema = z.object({
  year: yearSchema,
  quarter: skillDashboardQuarterSchema,
});

export const skillDashboardDashboardQuerySchema = z
  .object({
    year: yearSchema.optional(),
    quarter: skillDashboardQuarterSchema.optional(),
  })
  .refine(
    (value) => (value.year === undefined) === (value.quarter === undefined),
    {
      message: 'Both year and quarter must be provided together',
      path: ['year'],
    },
  );
export const skillDashboardAssessmentListQuerySchema = skillDashboardPeriodQuerySchema.extend({
  employeeId: idSchema.optional(),
});

export const skillDashboardResourceParamsSchema = z.object({
  id: idSchema,
});

export const skillDashboardFrameworkParamsSchema = z.object({
  frameworkId: idSchema,
});

export const skillDashboardGroupParamsSchema = z.object({
  groupId: idSchema,
});

export const skillDashboardGroupMemberParamsSchema = z.object({
  groupId: idSchema,
  employeeId: idSchema,
});

export const assignGroupMembersSchema = z.object({
  employeeIds: z.array(idSchema).min(1, 'At least one employeeId is required').max(200),
});

export const skillDashboardSkillParamsSchema = z.object({
  skillId: idSchema,
});

export const skillDashboardAssessmentParamsSchema = z.object({
  assessmentId: idSchema,
});

export const skillDashboardPeriodParamsSchema = z.object({
  year: yearSchema,
  quarter: skillDashboardQuarterSchema,
});

export const createCapabilityFrameworkSchema = z.object({
  code: codeSchema,
  name: nameSchema,
  description: descriptionSchema,
  version: optionalString(30),
  status: skillDashboardStatusSchema.default('ACTIVE'),
});

export const updateCapabilityFrameworkSchema = createCapabilityFrameworkSchema
  .partial()
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one framework field must be provided',
  });

export const createCapabilityGroupSchema = z.object({
  frameworkId: idSchema,
  code: codeSchema,
  name: nameSchema,
  description: descriptionSchema,
  targetLevel: targetLevelSchema,
  status: skillDashboardStatusSchema.default('ACTIVE'),
  displayOrder: z.number().int().min(0).default(0),
});

export const updateCapabilityGroupSchema = createCapabilityGroupSchema
  .omit({ frameworkId: true })
  .partial()
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one group field must be provided',
  });

export const createSkillSchema = z.object({
  groupId: idSchema,
  code: codeSchema,
  name: nameSchema,
  description: descriptionSchema,
  targetLevel: targetLevelSchema,
  status: skillDashboardStatusSchema.default('ACTIVE'),
  displayOrder: z.number().int().min(0).default(0),
});

export const updateSkillSchema = createSkillSchema
  .omit({ groupId: true })
  .partial()
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one skill field must be provided',
  });

export const createSkillAssessmentSchema = z.object({
  employeeId: idSchema,
  groupId: idSchema,
  skillId: idSchema,
  year: yearSchema,
  quarter: skillDashboardQuarterSchema,
  level: levelSchema,
  note: z.string().max(2000).nullable().optional(),
});

export const updateSkillAssessmentSchema = z
  .object({
    level: levelSchema.optional(),
    note: z.string().max(2000).nullable().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'At least one assessment field must be provided',
  });

export type SkillDashboardPeriodQuery = z.infer<typeof skillDashboardPeriodQuerySchema>;
export type SkillDashboardAuditQuery = z.infer<typeof skillDashboardAuditQuerySchema>;
export type CreateCapabilityFrameworkInput = z.infer<typeof createCapabilityFrameworkSchema>;
export type UpdateCapabilityFrameworkInput = z.infer<typeof updateCapabilityFrameworkSchema>;
export type CreateCapabilityGroupInput = z.infer<typeof createCapabilityGroupSchema>;
export type UpdateCapabilityGroupInput = z.infer<typeof updateCapabilityGroupSchema>;
export type CreateSkillInput = z.infer<typeof createSkillSchema>;
export type UpdateSkillInput = z.infer<typeof updateSkillSchema>;
export type CreateSkillAssessmentInput = z.infer<typeof createSkillAssessmentSchema>;
export type UpdateSkillAssessmentInput = z.infer<typeof updateSkillAssessmentSchema>;
