// api/src/middleware/cronSecret.ts
import { Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'crypto';
import { config } from '../config';
import { UnauthorizedError } from '../errors';
import { logger } from '../logger';

// config.cronSecret defaults to '' when CRON_SECRET env var is absent (config.ts:222).
// The guard below relies on this: falsy string = missing secret = fail closed.
// If the config default ever changes to a non-empty string, this guard will silently pass.
if (config.nodeEnv !== 'test' && !config.cronSecret) {
  throw new Error('[cronSecret] CRON_SECRET must be set in non-test environments');
}

export function requireCronSecret(req: Request, _res: Response, next: NextFunction) {
  if (config.nodeEnv === 'test') return next();

  const authHeader = req.headers.authorization ?? '';
  // Compare the full header value (not stripped) to avoid adding a conditional branch
  // that could leak token length information via timing.
  const expected = `Bearer ${config.cronSecret}`;

  let match = false;
  try {
    match = timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected));
  } catch {
    // timingSafeEqual throws when buffers have different byte lengths — treat as mismatch
  }

  if (!match) {
    logger.warn({ ip: req.ip }, '[cronSecret] rejected request with invalid secret');
    return next(new UnauthorizedError('Invalid cron secret'));
  }
  next();
}
