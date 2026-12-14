import { z } from 'zod';
import { optionalIsoDate, optionalString, requiredString } from './common';

export const createMilestoneSchema = z.object({
  projectId: requiredString(20),
  deliverableName: requiredString(255),
  startDate: optionalIsoDate,
  endDate: optionalIsoDate,
  deliveryStatus: optionalString(50),
  paymentStatus: optionalString(50),
  paymentMilestone: optionalString(100),
  acceptanceCriteria: optionalString(2000),
});

export const updateMilestoneSchema = z
  .object({
    deliverableName: requiredString(255).optional(),
    startDate: optionalIsoDate,
    endDate: optionalIsoDate,
    deliveryStatus: optionalString(50),
    paymentStatus: optionalString(50),
    paymentMilestone: optionalString(100),
    acceptanceCriteria: optionalString(2000),
  })
  .partial();

export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>;
export type UpdateMilestoneInput = z.infer<typeof updateMilestoneSchema>;
