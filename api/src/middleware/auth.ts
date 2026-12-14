import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../db';
import { config } from '../config';
import { UnauthorizedError, ForbiddenError } from '../errors';
import { logger } from '../logger';
import { normalizeRole } from '../services/roles';
import { isEmploymentEnded } from '../services/employment';

const JWT_SECRET: string = config.auth.jwtSecret;

export { JWT_SECRET };

// ─── Auth Middleware: Verify JWT from cookie ─────────────────────────────────
async function sessionUser(token: string) {
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    throw new UnauthorizedError('Invalid session');
  }
  if (typeof decoded === 'string' || typeof decoded.sub !== 'string') {
    throw new UnauthorizedError('Invalid session');
  }
  const employee = await prisma.employee.findUnique({ where: { id: decoded.sub }, select: { id: true, role: true, endDate: true } });
  if (!employee) throw new UnauthorizedError('Invalid session user');
  if (isEmploymentEnded(employee)) throw new ForbiddenError('Employment has ended');
  return { sub: employee.id, role: normalizeRole(employee.role) };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[config.auth.sessionCookieName];
  if (!token) return next(new UnauthorizedError('Unauthorized'));
  try {
    (req as any).user = await sessionUser(token);
    next();
  } catch (error) {
    if (error instanceof ForbiddenError) return next(new UnauthorizedError('Employment has ended'));
    return next(error);
  }
}

/**
 * Attaches a valid Lumina session when present without rejecting requests that
 * may authenticate through a separate integration session (for example ERP).
 */
export async function attachSessionIfPresent(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[config.auth.sessionCookieName];
  if (!token) return next();
  try {
    (req as any).user = await sessionUser(token);
  } catch (error) {
    // A known former employee must not fall back to the ERP integration path.
    if (error instanceof ForbiddenError) return next(new UnauthorizedError('Employment has ended'));
    // The caller may still authenticate through an integration-specific path.
    if (!(error instanceof UnauthorizedError)) return next(error);
  }
  next();
}

// ─── Role Guard: Check user role ─────────────────────────────────────────────
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user;
    if (!user) return next(new UnauthorizedError('Unauthorized'));
    if (user.role === 'Admin') return next(); // Admin bypasses all role checks
    if (!roles.map(normalizeRole).includes(normalizeRole(user.role))) {
      return next(new ForbiddenError(`Access denied. Required roles: ${roles.join(', ')}`));
    }
    next();
  };
}

// ─── PM Scope Helpers: Row-Level Security ────────────────────────────────────
// Direct filter: { pmId: userId } for tables with pmId column
export const getPmScope = (req: any) =>
  normalizeRole(req.user?.role) === 'PM' ? { pmId: req.user.sub } : {};

// Relation filter: { project: { pmId: userId } } for child tables
export const getRelationPmScope = (req: any) =>
  normalizeRole(req.user?.role) === 'PM' ? { project: { pmId: req.user.sub } } : {};

// Get list of project IDs owned by PM
export const getPmProjectIds = async (req: any): Promise<string[] | null> => {
  if (normalizeRole(req.user?.role) !== 'PM') return null;
  const projects = await prisma.project.findMany({
    where: { pmId: req.user.sub },
    select: { id: true }
  });
  return projects.map((p: { id: string }) => p.id);
};

// ─── Audit Logger: Simple console log for write operations ───────────────────
export function auditLog(action: string, resource: string, resourceId: string, userId: string, details?: any) {
  const timestamp = new Date().toISOString();
  logger.info(
    { audit: true, action, resource, resourceId, userId, details },
    `[AUDIT] ${timestamp} | ${action} | ${resource}/${resourceId} | by ${userId}`
  );
}
