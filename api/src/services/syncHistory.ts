import { randomUUID } from 'crypto';
import prisma from '../db';
import { logger } from '../logger';

/**
 * Persistence helpers for sync_history audit trail.
 * Fail-soft: if the table doesn't exist yet (migration not applied) we log and skip.
 * Spec: lumina-plan.md task #27
 */
type StartArgs = {
  sheetId: string;
  triggeredBy?: string | undefined;
  attempt?: number | undefined;
};

type FinishArgs = {
  id: string;
  status: 'success' | 'failed' | 'rejected';
  totalRows?: number | undefined;
  syncedCount?: number | undefined;
  skippedCount?: number | undefined;
  deletedCount?: number | undefined;
  error?: string | undefined;
  startedAt: number;
  metadata?: any;
};

async function safeWrite<T>(label: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    // Most likely: table doesn't exist yet (migration not run). Don't fail the sync.
    logger.warn({ err, label }, '[syncHistory] persistence skipped');
    return null;
  }
}

export async function startSyncRecord({ sheetId, triggeredBy, attempt = 1 }: StartArgs): Promise<string> {
  const id = randomUUID();
  await safeWrite('start', () =>
    prisma.syncHistory.create({
      data: {
        id,
        sheetId,
        status: 'pending',
        attempt,
        triggeredBy: triggeredBy ?? null,
        startedAt: new Date(),
      },
    }),
  );
  return id;
}

export async function finishSyncRecord({
  id,
  status,
  totalRows,
  syncedCount,
  skippedCount,
  deletedCount,
  error,
  startedAt,
  metadata,
}: FinishArgs): Promise<void> {
  const finishedAt = new Date();
  const durationMs = finishedAt.getTime() - startedAt;
  await safeWrite('finish', () =>
    prisma.syncHistory.update({
      where: { id },
      data: {
        status,
        finishedAt,
        durationMs,
        totalRows: totalRows ?? null,
        syncedCount: syncedCount ?? null,
        skippedCount: skippedCount ?? null,
        deletedCount: deletedCount ?? null,
        error: error ?? null,
        metadata: metadata ?? null,
      },
    }),
  );
}
