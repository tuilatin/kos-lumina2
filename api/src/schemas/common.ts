import { z } from 'zod';

/**
 * Shared Zod helpers for request validation.
 * Spec: specs/003-zod-validation/spec.md
 */

// ISO date string OR a date-only string ("2026-05-14"). Schemas accept null
// because frontend often sends explicit null to clear a field.
export const isoDateString = z
  .string()
  .min(1)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'must be a valid ISO date string');

export const optionalIsoDate = isoDateString.nullable().optional();

export const optionalString = (max = 255) => z.string().max(max).nullable().optional();

export const optionalNumber = z.number().finite().nullable().optional();

export const requiredString = (max = 255) => z.string().min(1).max(max);

// Common path params (resource ids are VarChar(20) in schema.prisma)
export const idParam = z.object({
  id: z.string().min(1).max(50),
});
