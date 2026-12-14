import rateLimit from 'express-rate-limit';
import { config } from '../config';

/**
 * Rate limiting middleware tiers.
 * Spec: lumina-plan.md task #10
 *
 * - `authLimiter`: strict, counts only POST /api/auth/google login attempts.
 * - `apiLimiter`: relaxed, applied globally to all /api/* routes.
 * - `cronLimiter`: very strict for manual cron triggers (POST /api/cron/*).
 *
 * Disabled automatically when NODE_ENV=test to avoid flaky test runs.
 */
const isTest = config.nodeEnv === 'test';

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isTest ? 0 : 20, // 20 login attempts per 15 min per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: { code: 'TOO_MANY_REQUESTS', message: 'Too many auth attempts. Please try again later.' },
  },
  // Session probes and logout must not exhaust the login budget. Express also
  // matches case-insensitive paths and a trailing slash for the login route.
  skip: req => isTest || req.method !== 'POST' || !/^\/google\/?$/i.test(req.path),
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: isTest ? 0 : 300, // 300 requests per minute per IP — generous for SPA usage
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: { code: 'TOO_MANY_REQUESTS', message: 'Rate limit exceeded. Slow down.' },
  },
  skip: () => isTest,
});

export const cronLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: isTest ? 0 : 12, // 12 manual cron triggers per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: { code: 'TOO_MANY_REQUESTS', message: 'Too many cron triggers. Please slow down.' },
  },
  skip: () => isTest,
});
