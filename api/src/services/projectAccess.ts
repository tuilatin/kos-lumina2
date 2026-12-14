import prisma from '../db';
import { ForbiddenError } from '../errors';
import { normalizeRole } from './roles';

export async function assertPmProjectAccess(user: { sub: string; role: string }, projectId: string) {
  if (normalizeRole(user.role) !== 'PM') return;
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { pmId: true } });
  if (!project || project.pmId !== user.sub) {
    throw new ForbiddenError('PMs can only modify their own projects');
  }
}
