import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../../', import.meta.url));
test('fresh setup generates matching local credentials and preserves existing env', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'lumina2-setup-'));
  try {
    for (const file of ['scripts/setup.mjs', 'api/.env.local.example', 'web/.env.local.example']) {
      mkdirSync(dirname(join(fixture, file)), { recursive: true });
      copyFileSync(join(root, file), join(fixture, file));
    }
    const setup = () => execFileSync(process.execPath, [join(fixture, 'scripts/setup.mjs')], { cwd: tmpdir() });
    setup();
    const raw = readFileSync(join(fixture, '.env'), 'utf8');
    const env = Object.fromEntries(raw.trim().split('\n').map(line => line.split('=')));
    const apiRaw = readFileSync(join(fixture, 'api/.env.local'), 'utf8');
    const api = Object.fromEntries(apiRaw.trim().split(/\r?\n/).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    const db = new URL(api.DATABASE_URL);
    assert.equal(db.username, 'lumina2');
    assert.equal(db.pathname, '/kos_lumina2');
    assert.equal(db.password, env.POSTGRES_PASSWORD);
    assert.match(env.POSTGRES_PASSWORD, /^[a-f0-9]{48}$/);
    assert.match(env.JWT_SECRET, /^[a-f0-9]{64}$/);
    assert.equal(api.JWT_SECRET, env.JWT_SECRET);
    setup();
    assert.equal(readFileSync(join(fixture, '.env'), 'utf8'), raw);
    assert.equal(readFileSync(join(fixture, 'api/.env.local'), 'utf8'), apiRaw);
  } finally {
    assert.equal(dirname(resolve(fixture)), resolve(tmpdir()));
    assert.ok(basename(fixture).startsWith('lumina2-setup-'));
    rmSync(fixture, { recursive: true, force: true });
  }
});
