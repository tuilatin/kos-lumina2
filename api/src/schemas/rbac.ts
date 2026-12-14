import { z } from 'zod';
import { requiredString } from './common';

export const setRoleSchema = z.object({
  role: requiredString(50),
});

export type SetRoleInput = z.infer<typeof setRoleSchema>;
