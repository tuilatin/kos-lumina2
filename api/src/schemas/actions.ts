import { z } from 'zod';
import { optionalString, requiredString } from './common';

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
const STATUSES = ['Open', 'In Progress', 'Done', 'Cancelled'] as const;

export const createActionSchema = z.object({
  projectId: requiredString(20),
  title: requiredString(255),
  description: optionalString(2000),
  picId: optionalString(20),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(STATUSES).optional(),
  actionType: optionalString(50),
});

export const updateActionSchema = z
  .object({
    title: requiredString(255).optional(),
    description: optionalString(2000),
    picId: optionalString(20),
    priority: z.enum(PRIORITIES).optional(),
    status: z.enum(STATUSES).optional(),
    actionType: optionalString(50),
  })
  .partial();

export type CreateActionInput = z.infer<typeof createActionSchema>;
export type UpdateActionInput = z.infer<typeof updateActionSchema>;
