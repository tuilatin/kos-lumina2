import { z } from 'zod';
import { isoDateString, optionalNumber, optionalString, requiredString } from './common';

export const logworkQuerySchema = z.object({
  employeeId: z.string().max(20).optional(),
  projectId: z.string().max(20).optional(),
  dateFrom: isoDateString.optional(),
  dateTo: isoDateString.optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});

export type LogworkQuery = z.infer<typeof logworkQuerySchema>;

export const createLogworkSchema = z.object({
  employeeId: requiredString(20),
  projectId: requiredString(20),
  date: isoDateString,
  effort: z.number().min(0).max(2),
  note: optionalString(500),
  seniority: optionalNumber,
});

export const updateLogworkSchema = z
  .object({
    employeeId: requiredString(20).optional(),
    projectId: requiredString(20).optional(),
    date: isoDateString.optional(),
    effort: z.number().min(0).max(2).optional(),
    note: optionalString(500),
    seniority: optionalNumber,
  })
  .partial();

export type CreateLogworkInput = z.infer<typeof createLogworkSchema>;
export type UpdateLogworkInput = z.infer<typeof updateLogworkSchema>;
