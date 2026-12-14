import { assertLocalEnvironment } from './demo/policy';
import prisma from './db';
import { config } from './config';
import { logger } from './logger';
import { bootstrapDatabase } from './services/bootstrapDatabase';

assertLocalEnvironment(process.env);

bootstrapDatabase(prisma, config.bootstrapAdminEmail, config.auth.allowedLoginDomain)
  .then(result => logger.info(result, 'Lumina database bootstrap completed'))
  .catch(error => {
    logger.error({ err: error }, 'Lumina database bootstrap failed');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
