import type { Request, Response, NextFunction, ErrorRequestHandler, RequestHandler } from 'express';
import {
  PrismaClientInitializationError,
  PrismaClientKnownRequestError,
  PrismaClientValidationError,
} from '@prisma/client/runtime/library';
import { ZodError } from 'zod';
import {
  AppError,
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../errors';
import { config } from '../config';
import { logger } from '../logger';

const IS_PROD = config.nodeEnv === 'production';

function zodIssuesToDetails(error: ZodError) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));
}

function mapToAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    return new ValidationError('Invalid request body', zodIssuesToDetails(err));
  }

  // Prisma — runtime errors with documented codes
  if (err instanceof PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = err.meta?.target as string[] | string | undefined;
      const fields = Array.isArray(target) ? target.join(', ') : target;
      return new ConflictError(
        fields ? `A record with this ${fields} already exists` : 'Resource already exists',
      );
    }
    if (err.code === 'P2025') {
      return new NotFoundError('Resource not found');
    }
    // Other known Prisma errors → 400 with generic message, log details server-side
    return new AppError('DATABASE_ERROR', 400, 'Database request rejected', {
      expose: true,
      cause: err,
    });
  }

  if (err instanceof PrismaClientInitializationError) {
    return new ServiceUnavailableError('Database is not reachable');
  }

  if (err instanceof PrismaClientValidationError) {
    return new AppError('DATABASE_VALIDATION', 400, 'Invalid database request', {
      expose: false,
      cause: err,
    });
  }

  // Fallback — unknown error becomes opaque 500
  const message = err instanceof Error ? err.message : String(err);
  return new AppError('INTERNAL_ERROR', 500, message, { expose: false, cause: err });
}

function logError(req: Request, error: AppError, original: unknown) {
  const payload = {
    method: req.method,
    path: req.originalUrl,
    statusCode: error.statusCode,
    code: error.code,
    cause: original instanceof Error ? { name: original.name, message: original.message } : undefined,
    err: original,
  };
  const log = (req as Request & { log?: typeof logger }).log ?? logger;
  if (error.statusCode >= 500) {
    log.error(payload, error.message);
  } else {
    log.warn(payload, error.message);
  }
}

export const errorHandler: ErrorRequestHandler = (
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  // If response already started streaming, hand off to Express default handler
  // which will close the connection — calling res.json() now would throw.
  if (res.headersSent) {
    return next(err);
  }

  const appError = mapToAppError(err);
  logError(req, appError, err);

  const body: { error: { code: string; message: string; details?: unknown; stack?: string } } = {
    error: {
      code: appError.code,
      message: appError.expose ? appError.message : genericMessageFor(appError.statusCode),
    },
  };

  if (appError.details !== undefined) {
    body.error.details = appError.details;
  }

  if (!IS_PROD && appError.statusCode >= 500 && appError.stack) {
    body.error.stack = appError.stack;
  }

  res.status(appError.statusCode).json(body);
};

function genericMessageFor(statusCode: number): string {
  if (statusCode >= 500) return 'An unexpected error occurred. Please try again later.';
  if (statusCode === 503) return 'Service is temporarily unavailable.';
  return 'Request could not be processed.';
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
};
