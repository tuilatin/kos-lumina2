import { z } from 'zod';

export const googleAuthSchema = z.object({
  token: z.string().min(1, 'Google ID token is required'),
});

export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
