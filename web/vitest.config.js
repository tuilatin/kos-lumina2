import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Vitest config for kos-lumina web.
 * Spec: lumina-plan.md task #16
 *
 * Tests in `src/**\/*.test.{js,jsx,ts,tsx}` (and `*.spec.*` if needed).
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'],
    css: false,
  },
});
