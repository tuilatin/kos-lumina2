import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { ValidationError } from '../errors';

/**
 * Validate request body / query / params against Zod schemas.
 * Spec: specs/003-zod-validation/spec.md
 *
 * Parsed (and coerced for query/params) values are attached to `req.validated`
 * so route handlers can access typed data without re-parsing.
 */
export type ValidateOptions = {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
};

declare global {
  namespace Express {
    interface Request {
      validated?: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      };
    }
  }
}

function formatIssues(error: ZodError) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));
}

export function validate(options: ValidateOptions): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const validated: { body?: unknown; query?: unknown; params?: unknown } = {};

    if (options.body) {
      const result = options.body.safeParse(req.body);
      if (!result.success) {
        return next(new ValidationError('Invalid request body', formatIssues(result.error)));
      }
      validated.body = result.data;
      req.body = result.data;
    }

    if (options.query) {
      const result = options.query.safeParse(req.query);
      if (!result.success) {
        return next(new ValidationError('Invalid query parameters', formatIssues(result.error)));
      }
      validated.query = result.data;
      // Note: don't reassign req.query in Express 5 — it's read-only on a getter.
    }

    if (options.params) {
      const result = options.params.safeParse(req.params);
      if (!result.success) {
        return next(new ValidationError('Invalid path parameters', formatIssues(result.error)));
      }
      validated.params = result.data;
    }

    req.validated = validated;
    next();
  };
}

/**
 * Helper for handlers that want typed access without re-parsing.
 * Usage: `const body = parsedBody<typeof schema>(req)`
 */
export function parsedBody<S extends ZodTypeAny>(req: Request): z.infer<S> {
  return req.validated?.body as z.infer<S>;
}

export function parsedQuery<S extends ZodTypeAny>(req: Request): z.infer<S> {
  return req.validated?.query as z.infer<S>;
}

export function parsedParams<S extends ZodTypeAny>(req: Request): z.infer<S> {
  return req.validated?.params as z.infer<S>;
}
