/**
 * AppError hierarchy — every operational error throw from a route handler should
 * extend one of these classes so the errorHandler middleware can map it to the
 * correct HTTP status and sanitized response. Spec: specs/002-error-handler/spec.md
 */

export type AppErrorPayload = {
  code: string;
  statusCode: number;
  message: string;
  details?: unknown;
};

export class AppError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: unknown;
  readonly expose: boolean;

  constructor(
    code: string,
    statusCode: number,
    message: string,
    options: { details?: unknown; expose?: boolean; cause?: unknown } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = options.details;
    // expose=true means message can be shown to client as-is.
    // For 5xx errors default expose=false to avoid leaking internals.
    this.expose = options.expose ?? statusCode < 500;
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid request', details?: unknown) {
    super('VALIDATION_ERROR', 400, message, { details, expose: true });
    this.name = 'ValidationError';
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super('UNAUTHORIZED', 401, message, { expose: true });
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super('FORBIDDEN', 403, message, { expose: true });
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super('NOT_FOUND', 404, message, { expose: true });
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict with existing resource', details?: unknown) {
    super('CONFLICT', 409, message, { details, expose: true });
    this.name = 'ConflictError';
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service is temporarily unavailable') {
    super('SERVICE_UNAVAILABLE', 503, message, { expose: true });
    this.name = 'ServiceUnavailableError';
  }
}

export class ConfigError extends AppError {
  constructor(message = 'Server configuration error', details?: unknown) {
    super('CONFIG_ERROR', 500, message, { details, expose: true });
    this.name = 'ConfigError';
  }
}

export class WipeGuardRejectedError extends AppError {
  constructor(message = 'Wipe guard rejected sync due to suspiciously low row count', details?: unknown) {
    super('WIPE_GUARD_REJECTED', 400, message, { details, expose: true });
    this.name = 'WipeGuardRejectedError';
  }
}

