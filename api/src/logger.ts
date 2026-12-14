import pino from 'pino';
import { config } from './config';

/**
 * Single Pino logger instance shared across the app.
 * - In development, output is pretty-printed for readability.
 * - In production, output is line-delimited JSON for log aggregators.
 *
 * Spec: lumina-plan.md task #22
 */
const isDev = config.nodeEnv !== 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),
  ...(isDev
    ? {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'HH:MM:ss.l',
            ignore: 'pid,hostname',
          },
        },
      }
    : {}),
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.token',
      '*.jwtSecret',
    ],
    censor: '[REDACTED]',
  },
});

export default logger;
