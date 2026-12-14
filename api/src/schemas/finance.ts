import { z } from 'zod';
import { optionalNumber, optionalString, requiredString } from './common';

export const submitBudgetSchema = z.object({
  projectId: requiredString(20),
  // Accept either string-encoded numbers (legacy frontend) or numbers
  allocMd: z.union([z.number(), z.string()]).nullable().optional(),
  note: optionalString(500),
  requestToId: requiredString(20),
});

export const approveOrRejectBudgetSchema = z.object({
  note: optionalString(500),
});

export type SubmitBudgetInput = z.infer<typeof submitBudgetSchema>;
