import { runLocalMigrations } from '../src/demo/migrationCommand';
const safe = { NODE_ENV: 'development', DATABASE_URL: 'postgresql://demo:demo@localhost:55439/kos_lumina2', CRON_ENABLED: 'false', RUN_SYNC_ON_START: 'false', SMTP_HOST: '127.0.0.1', SMTP_PORT: '1025' };
test('refuses an inherited external database before starting Prisma', () => {
  const run = jest.fn();
  expect(() => runLocalMigrations({ ...safe, DATABASE_URL: 'postgresql://demo:demo@production.invalid/production' }, run as any)).toThrow(/local/i);
  expect(run).not.toHaveBeenCalled();
});
test('passes the validated effective environment to the Prisma CLI', () => {
  const run = jest.fn().mockReturnValue({ status: 0 });
  runLocalMigrations(safe, run as any);
  expect(run).toHaveBeenCalledWith(process.execPath, expect.arrayContaining(['migrate', 'deploy']), expect.objectContaining({ env: safe, stdio: 'inherit' }));
});
