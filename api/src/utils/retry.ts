import { logger } from '../logger';

export type RetryOptions = {
  maxAttempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  factor?: number;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  onRetry?: (error: unknown, attempt: number) => void;
  label?: string;
};

/**
 * Retry an async operation with exponential backoff + jitter.
 *
 * Default: 3 attempts, starting at 500ms, capped at 30s, factor 2.
 * Caller can override `shouldRetry` to bail early for non-retryable errors
 * (e.g. auth failures, validation errors).
 */
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const {
    maxAttempts = 3,
    initialDelayMs = 500,
    maxDelayMs = 30_000,
    factor = 2,
    shouldRetry = () => true,
    onRetry,
    label = 'operation',
  } = options;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const isLast = attempt === maxAttempts;
      const retryable = shouldRetry(error, attempt);

      if (isLast || !retryable) {
        logger.warn(
          { err: error, attempt, maxAttempts, label, retryable },
          `[retry] giving up on ${label}`,
        );
        throw error;
      }

      const baseDelay = Math.min(initialDelayMs * Math.pow(factor, attempt - 1), maxDelayMs);
      const jitter = Math.floor(Math.random() * (baseDelay * 0.3)); // 0-30% jitter
      const delayMs = baseDelay + jitter;

      logger.info(
        { err: error, attempt, nextAttempt: attempt + 1, delayMs, label },
        `[retry] retrying ${label} after error`,
      );
      onRetry?.(error, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  // Unreachable, but TS needs it.
  throw lastError;
}
