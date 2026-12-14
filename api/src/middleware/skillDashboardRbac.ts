import { Request, Response, NextFunction } from 'express';
import { UnauthorizedError, ForbiddenError } from '../errors';
import { normalizeRole } from '../services/roles';

export function requireSkillDashboardRole(req: Request, _res: Response, next: NextFunction) {
  const user = (req as any).user;
  if (!user) {
    return next(new UnauthorizedError('Unauthorized'));
  }
  const normalized = normalizeRole(user.role);
  if (!['Admin', 'PMO'].includes(normalized)) {
    return next(new ForbiddenError('Access denied. Skill Dashboard requires Admin or PMO role.'));
  }
  next();
}

export function requireSkillDashboardAdmin(req: Request, _res: Response, next: NextFunction) {
  const user = (req as any).user;
  if (!user) {
    return next(new UnauthorizedError('Unauthorized'));
  }
  if (normalizeRole(user.role) !== 'Admin') {
    return next(new ForbiddenError('Only Admins can unlock assessment periods.'));
  }
  next();
}

export function requireSkillDashboardPmo(req: Request, _res: Response, next: NextFunction) {
  const user = (req as any).user;
  if (!user) {
    return next(new UnauthorizedError('Unauthorized'));
  }
  if (normalizeRole(user.role) !== 'PMO') {
    return next(new ForbiddenError('Only PMOs can request assessment period unlocks.'));
  }
  next();
}
