import { z } from 'zod';

export const projectWritebackModeSchema = z.object({
  mode: z.enum(['db_only', 'db_and_sheets']),
});

export type ProjectWritebackModeInput = z.infer<typeof projectWritebackModeSchema>;

export const weeklyReportRecipientSchema = z.object({
  email: z.string().trim().email(),
});

export type WeeklyReportRecipientInput = z.infer<typeof weeklyReportRecipientSchema>;
