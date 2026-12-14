import { spawnSync } from 'child_process';

function loadConfig(overrides: Record<string, string> = {}, script = "require('./src/config')") {
  return spawnSync(process.execPath, ['-r', 'ts-node/register/transpile-only', '-e', script], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: 'production', DATABASE_URL: 'postgresql://test:test@localhost/test', JWT_SECRET: 'test-secret-that-is-over-32-characters',
      GOOGLE_CLIENT_ID: 'lumina.apps.googleusercontent.com', VITE_APP_URL: 'https://lumina.test', CORS_ORIGIN: 'https://lumina.test', DASHBOARD_URL: 'https://lumina.test',
      GOOGLE_SERVICE_ACCOUNT: '', GOOGLE_SERVICE_ACCOUNT_FILE: '', CRON_TIMEZONE: 'Asia/Ho_Chi_Minh',
      WEB_PUSH_VAPID_PUBLIC_KEY: '', WEB_PUSH_VAPID_PRIVATE_KEY: '', WEB_PUSH_VAPID_SUBJECT: '',
      ...overrides,
    },
  });
}

it('accepts a configured HTTPS production environment', () => {
  const result = loadConfig();
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
});

it.each([
  ['GOOGLE_CLIENT_ID', ''], ['JWT_SECRET', 'short-secret'], ['VITE_APP_URL', 'http://lumina.test'],
  ['CORS_ORIGIN', '*'], ['CRON_TIMEZONE', 'invalid/timezone'],
])('fails at startup with a named error for invalid %s', (name, value) => {
  const result = loadConfig({ [name]: value });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(name);
});

it('rejects partially configured push rather than enabling a broken sender', () => {
  const result = loadConfig({ WEB_PUSH_VAPID_PUBLIC_KEY: 'bad-key' });
  expect(result.status).toBe(1); expect(result.stderr).toContain('WEB_PUSH_VAPID_PRIVATE_KEY');
});

it('accepts a fresh, complete VAPID configuration', () => {
  const keys = require('web-push').generateVAPIDKeys();
  const result = loadConfig({ WEB_PUSH_VAPID_PUBLIC_KEY: keys.publicKey, WEB_PUSH_VAPID_PRIVATE_KEY: keys.privateKey, WEB_PUSH_VAPID_SUBJECT: 'mailto:lumina@example.test' });
  expect(result.status).toBe(0);
});

it.each(['true', 'false'])('parses CRON_ENABLED=%s as a boolean', value => {
  const result = loadConfig({ CRON_ENABLED: value }, "console.log('cronEnabled=' + require('./src/config').config.cronEnabled)");
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(`cronEnabled=${value}`);
});

it('preserves scheduled jobs by default when CRON_ENABLED is absent', () => {
  const result = loadConfig({}, "delete process.env.CRON_ENABLED; globalThis[Symbol.for('kos.lumina.api.env.loaded')] = true; console.log('cronEnabled=' + require('./src/config').config.cronEnabled)");
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('cronEnabled=true');
});

it('rejects misspelled CRON_ENABLED values at startup', () => {
  const result = loadConfig({ CRON_ENABLED: 'flase' });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('CRON_ENABLED');
});
