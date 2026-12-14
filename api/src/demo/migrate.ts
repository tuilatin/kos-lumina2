// Load the same effective .env/.env.local configuration as the API before Prisma.
import '../config';
import { assertLocalEnvironment } from './policy';
import { runLocalMigrations } from './migrationCommand';

assertLocalEnvironment(process.env);
if (process.argv.includes('--check')) {
  console.log('Local database target validated. No migrations executed.');
} else {
  const result = runLocalMigrations(process.env);
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
