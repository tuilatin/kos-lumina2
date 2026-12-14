import { Prisma, type SkillQuarter } from '@prisma/client';
import type prisma from '../db';

export type SkillAuditEntityType =
  | 'FRAMEWORK'
  | 'GROUP'
  | 'SKILL'
  | 'ASSESSMENT'
  | 'PERIOD_LOCK';

export type SkillAuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'ACTIVATE'
  | 'DEACTIVATE'
  | 'LOCK'
  | 'UNLOCK';

export type SkillAuditDbClient = Prisma.TransactionClient | typeof prisma;

export interface RecordSkillAuditLogParams {
  entityType: SkillAuditEntityType;
  entityId: string;
  action: SkillAuditAction;
  year?: number | null;
  quarter?: SkillQuarter | null;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  changedBy: string;
}

function toPrismaJsonValue(
  value: Record<string, unknown> | null,
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  if (value === null) return Prisma.DbNull;
  return value as Prisma.InputJsonValue;
}

/**
 * Records an audit log entry inside the supplied Prisma client or active transaction.
 * Throwing inside a transaction guarantees the parent write rolls back.
 */
export async function recordSkillAuditLog(
  db: SkillAuditDbClient,
  params: RecordSkillAuditLogParams,
) {
  return db.skillAuditLog.create({
    data: {
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      year: params.year ?? null,
      quarter: params.quarter ?? null,
      ...(params.beforeData !== undefined
        ? { beforeData: toPrismaJsonValue(params.beforeData) }
        : {}),
      ...(params.afterData !== undefined
        ? { afterData: toPrismaJsonValue(params.afterData) }
        : {}),
      changedBy: params.changedBy,
    },
  });
}
