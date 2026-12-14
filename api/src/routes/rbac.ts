import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../db';
import { requireAuth, requireRole } from '../middleware/auth';
import { ForbiddenError, ValidationError } from '../errors';
import { validate } from '../middleware/validate';
import { setRoleSchema } from '../schemas/rbac';
import { displayRole, MANAGED_ROLES } from '../services/roles';

const router = Router();
router.use(requireAuth);
router.use(requireRole('Admin'));

// ─── GET /api/rbac/roles — List all employees and their roles ────────────────
router.get('/roles', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const employees = await prisma.employee.findMany({
      where: {
        OR: [
          { typeName: null },
          { NOT: { typeName: { contains: 'resignation', mode: 'insensitive' } } },
        ]
      },
      select: { id: true, fullName: true, email: true, jobTitle: true, role: true, squad: { select: { name: true } } },
      orderBy: { fullName: 'asc' }
    });
    res.json(employees.map(employee => ({ ...employee, role: displayRole(employee.role) })));
  } catch (error) {
    next(error);
  }
});

// ─── PATCH /api/rbac/roles/:employeeId — Update employee role ────────────────
router.patch('/roles/:employeeId', validate({ body: setRoleSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { employeeId } = req.params;
    const { role } = req.body;
    const canonicalRole = displayRole(role);
    if (employeeId === 'DEMO-ADMIN' && canonicalRole !== 'Admin') throw new ForbiddenError('The demo administrator must retain the Admin role for recovery.');
    if (!MANAGED_ROLES.includes(canonicalRole)) {
      throw new ValidationError(`Invalid role. Must be one of: ${MANAGED_ROLES.join(', ')}`);
    }
    const emp = await prisma.employee.update({ where: { id: employeeId as string }, data: { role: canonicalRole } });
    res.json({ success: true, employee: emp });
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/rbac/permissions — Get permissions matrix ──────────────────────
router.get('/permissions', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const permissions = await prisma.webPermission.findMany({ orderBy: [{ role: 'asc' }, { resource: 'asc' }] });
    res.json(permissions.map(permission => ({ ...permission, role: displayRole(permission.role) })));
  } catch (error) {
    next(error);
  }
});

export default router;
