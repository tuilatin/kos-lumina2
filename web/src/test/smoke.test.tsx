import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * Smoke test verifying Vitest + RTL + jsdom wiring works.
 * Spec: lumina-plan.md task #16
 */
describe('Vitest smoke', () => {
  it('renders a basic component', () => {
    render(<div data-testid="hello">Hello Lumina</div>);
    expect(screen.getByTestId('hello')).toHaveTextContent('Hello Lumina');
  });
});
