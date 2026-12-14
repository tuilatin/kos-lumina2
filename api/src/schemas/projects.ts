import { z } from 'zod';
import { optionalIsoDate, optionalString, requiredString } from './common';

export const createProjectSchema = z.object({
  id: requiredString(20),
  name: requiredString(255),
  clientId: optionalString(20),
  squadId: optionalString(20),
  pmId: optionalString(20),
  amId: optionalString(20),
  dmId: optionalString(20),
  status: optionalString(50),
  type: optionalString(50),
  subType: optionalString(50),
  reportType: optionalString(50),
  startDate: optionalIsoDate,
  endDate: optionalIsoDate,
});

export const updateProjectSchema = createProjectSchema
  .omit({ id: true })
  .partial()
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: 'No editable project fields were provided',
  });

export const submitWeeklyReportSchema = z.object({
  weekReport: requiredString(20),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
