import { Router } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../db';
import { config } from '../config';
import { DEMO_IDENTITIES } from '../demo/identities';
import { roleAliases, displayRole } from '../services/roles';
import { isEmploymentEnded } from '../services/employment';
import { ForbiddenError, ValidationError } from '../errors';

const router = Router();
router.post('/demo', async (req, res, next) => {
  try {
    const identity = req.body?.identity;
    if (typeof identity !== 'string' || !Object.hasOwn(DEMO_IDENTITIES, identity)) throw new ValidationError('Choose a demo identity.');
    const demo = DEMO_IDENTITIES[identity as keyof typeof DEMO_IDENTITIES];
    const employee = await prisma.employee.findUnique({ where: { id: demo.id } });
    if (!employee || employee.email !== demo.email || isEmploymentEnded(employee)) {
      throw new ForbiddenError('Run the demo seed first. Demo identity is missing, has a different email or is inactive.');
    }
    const permissions = await prisma.webPermission.findMany({ where: { role: { in: roleAliases(employee.role) } } });
    const token = jwt.sign({ sub: employee.id, role: employee.role }, config.auth.jwtSecret, { expiresIn: '8h' });
    res.cookie(config.auth.sessionCookieName, token, { httpOnly: true, secure: false, sameSite: 'strict', maxAge: 8 * 60 * 60 * 1000 });
    res.json({ user: { ...employee, role: displayRole(employee.role) }, permissions });
  } catch (error) { next(error); }
});
export default router;
