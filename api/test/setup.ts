/**
 * Jest setup — sets safe defaults so tests don't need a real DB or real config.
 * Spec: lumina-plan.md task #15
 *
 * Tests that need a real DB should override these with their own beforeAll.
 */

// Set env BEFORE any module that touches `config.ts` is imported.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret-not-for-prod';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://test:test@localhost:5432/lumina_test?schema=lumina';
process.env.ALLOWED_LOGIN_DOMAIN = process.env.ALLOWED_LOGIN_DOMAIN ?? 'example.test';
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? 'silent';
