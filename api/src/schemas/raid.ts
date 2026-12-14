import { z } from 'zod';
import { optionalString, requiredString } from './common';

const RAID_TYPES = ['Risk', 'Assumption', 'Issue', 'Dependency'] as const;
const IMPACT_LEVELS = ['Low', 'Medium', 'High', 'Critical'] as const;
const STATUSES = ['OPEN', 'IN_PROGRESS', 'CLOSED', 'MITIGATED', 'ACCEPTED'] as const;

// Query filter for GET /api/raid — all fields optional; comma-separated values are split by the route handler
export const raidQuerySchema = z.object({
  projectId: z.string().max(20).optional(),
  status: z.string().optional(),   // comma-separated e.g. "OPEN,IN_PROGRESS"
  impact: z.string().optional(),   // comma-separated e.g. "High,Critical"
  raidType: z.string().optional(), // comma-separated e.g. "Risk,Issue"
});

export type RaidQuery = z.infer<typeof raidQuerySchema>;

export const createRaidSchema = z.object({
  projectId: requiredString(20),
  raidType: z.enum(RAID_TYPES),
  description: requiredString(2000),
  impact: z.enum(IMPACT_LEVELS).nullable().optional(),
  status: z.enum(STATUSES).nullable().optional(),
  ownerId: optionalString(20),
  mitigation: optionalString(2000),
  category: optionalString(100),
});

export const updateRaidSchema = z
  .object({
    raidType: z.enum(RAID_TYPES).optional(),
    description: requiredString(2000).optional(),
    impact: z.enum(IMPACT_LEVELS).nullable().optional(),
    status: z.enum(STATUSES).nullable().optional(),
    ownerId: optionalString(20),
    mitigation: optionalString(2000),
    category: optionalString(100),
  })
  .partial();

export type CreateRaidInput = z.infer<typeof createRaidSchema>;
export type UpdateRaidInput = z.infer<typeof updateRaidSchema>;
