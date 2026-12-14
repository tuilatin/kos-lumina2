import { z } from 'zod';
import { optionalString } from './common';

export const triggerSummarySchema = z.object({
  targetEmail: optionalString(255),
  targetSquadName: optionalString(100),
});

export type TriggerSummaryInput = z.infer<typeof triggerSummarySchema>;
