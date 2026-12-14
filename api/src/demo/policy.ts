// Guard the bundled local profile and its disposable demo database.
export function assertLocalDatabase(raw: string): void {
  try {
    const url = new URL(raw);
    const allowedHosts = ['localhost', '127.0.0.1', '[::1]', 'postgres'];
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !allowedHosts.includes(url.hostname) || url.pathname !== '/kos_lumina2') throw new Error();
    for (const [key, value] of url.searchParams) {
      if (key !== 'schema' || value !== 'lumina') throw new Error();
    }
  } catch { throw new Error('Local requires a local PostgreSQL database named kos_lumina2, without connection overrides.'); }
}

export function assertLocalEnvironment(env: NodeJS.ProcessEnv): void {
  assertLocalDatabase(env.DATABASE_URL || '');
  if (env.NODE_ENV !== 'development' || env.CRON_ENABLED !== 'false' || env.RUN_SYNC_ON_START !== 'false') {
    throw new Error('Local requires NODE_ENV=development, CRON_ENABLED=false and RUN_SYNC_ON_START=false.');
  }
  const forbidden = ['GOOGLE_CLIENT_ID', 'GOOGLE_SERVICE_ACCOUNT', 'GOOGLE_SERVICE_ACCOUNT_FILE', 'GOOGLE_APPLICATION_CREDENTIALS', 'SPREADSHEET_ID', 'ERP_URL', 'ERP_USERNAME', 'ERP_PASSWORD', 'SMTP_USER', 'SMTP_PASS', 'WEB_PUSH_VAPID_PUBLIC_KEY', 'WEB_PUSH_VAPID_PRIVATE_KEY', 'WEB_PUSH_VAPID_SUBJECT'];
  for (const key of Object.keys(env)) {
    if ((forbidden.includes(key) || key.endsWith('_SHEET_ID')) && env[key]?.trim()) throw new Error(`Local forbids ${key}. Use synthetic data and local mail only.`);
  }
  if (!['localhost', '127.0.0.1', 'mailpit'].includes(env.SMTP_HOST || '') || env.SMTP_PORT !== '1025') {
    throw new Error('Local SMTP must use local Mailpit on port 1025.');
  }
}
