import type { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { DEFAULT_PERMISSIONS } from './defaultPermissions';

const PERMISSIONS_INITIALIZED = 'rbac_defaults_initialized';

export async function bootstrapDatabase(db: PrismaClient, adminEmail: string, domain: string) {
  return db.$transaction(async tx => {
    const admin = await tx.employee.findFirst({ where: { role: 'Admin' }, select: { id: true } });
    if (!admin) {
      const email = adminEmail.trim().toLowerCase();
      if (!z.string().email().safeParse(email).success || !email.endsWith(`@${domain.toLowerCase()}`)) {
        throw new Error(`BOOTSTRAP_ADMIN_EMAIL must be a valid @${domain} address when there is no Admin in the database.`);
      }
      await tx.employee.upsert({
        where: { email },
        update: { role: 'Admin' },
        create: { id: `ADM-${randomUUID().replace(/-/g, '').slice(0, 16)}`, email, fullName: email.split('@')[0]!, role: 'Admin' },
      });
    }
    const existing = await tx.webPermission.findMany({ select: { role: true } });
    const initialized = await tx.config.findUnique({ where: { key: PERMISSIONS_INITIALIZED } });
    // Preserve the entire existing matrix, including completely revoked roles.
    // A durable marker also preserves a deliberately emptied matrix on redeploy.
    const missing = !initialized && existing.length === 0 ? DEFAULT_PERMISSIONS : [];
    if (missing.length) await tx.webPermission.createMany({ data: missing });
    await tx.config.upsert({
      where: { key: PERMISSIONS_INITIALIZED },
      create: { key: PERMISSIONS_INITIALIZED, value: true },
      update: { value: true },
    });
    return { adminCreated: !admin, permissionsCreated: missing.length };
  }, { isolationLevel: 'Serializable' });
}
