// Global test setup — extends Vitest's `expect` with jest-dom matchers
// like `toBeInTheDocument`, `toHaveTextContent`, etc.
// Spec: lumina-plan.md task #16
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});
