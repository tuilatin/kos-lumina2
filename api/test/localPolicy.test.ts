import { assertLocalDatabase, assertLocalEnvironment } from '../src/demo/policy';

const safe = { NODE_ENV: 'development', DATABASE_URL: 'postgresql://demo:demo@postgres:5432/kos_lumina2', SMTP_HOST: 'mailpit', SMTP_PORT: '1025', CRON_ENABLED: 'false', RUN_SYNC_ON_START: 'false' };

test('accepts only the dedicated local database', () => {
  expect(() => assertLocalDatabase(safe.DATABASE_URL)).not.toThrow();
  expect(() => assertLocalDatabase('postgresql://demo:demo@localhost:55439/kos_lumina2')).not.toThrow();
  for (const url of ['postgresql://x:x@production.invalid/kos_lumina2', 'postgresql://x:x@localhost/lumina', 'postgresql://x:x@localhost/kos_lumina2?host=production.invalid', 'file:demo.db']) {
    expect(() => assertLocalDatabase(url)).toThrow(/local/i);
  }
});

test('refuses production, scheduled jobs and credentials for real integrations', () => {
  expect(() => assertLocalEnvironment(safe)).not.toThrow();
  const overrides = [
    { NODE_ENV: 'production' }, { CRON_ENABLED: 'true' }, { RUN_SYNC_ON_START: 'true' },
    { GOOGLE_SERVICE_ACCOUNT: '{}' }, { GOOGLE_SERVICE_ACCOUNT_FILE: 'key.json' },
    { SPREADSHEET_ID: 'real-sheet' }, { CRM_SHEET_ID: 'real-crm' }, { GOOGLE_CLIENT_ID: 'real-oauth' },
    { ERP_URL: 'https://erp.invalid' }, { SMTP_HOST: 'smtp.invalid' }, { SMTP_PORT: '587' },
    { SMTP_USER: 'real-user' }, { SMTP_PASS: 'real-password' }, { WEB_PUSH_VAPID_PRIVATE_KEY: 'key' },
  ];
  for (const override of overrides) expect(() => assertLocalEnvironment({ ...safe, ...override })).toThrow(/local/i);
});
