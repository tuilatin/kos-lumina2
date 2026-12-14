import type { Config } from 'jest';

/**
 * Jest config for kos-lumina API.
 * Spec: lumina-plan.md task #15
 *
 * Test files live in `test/**\/*.test.ts`. ts-jest transforms TS on the fly so we
 * don't need a separate build step.
 *
 * To run: `npm test` (from api/). Add `--watch` for TDD.
 */
const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/test/**/*.test.ts', '<rootDir>/src/**/__tests__/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  setupFiles: ['<rootDir>/test/setup.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/index.ts',
    '!src/openapi.ts',
  ],
  coverageDirectory: 'coverage',
  testTimeout: 15000,
  clearMocks: true,
};

export default config;
