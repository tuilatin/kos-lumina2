
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import Combobox from './Combobox';
import SideDrawer from './SideDrawer';

Element.prototype.scrollIntoView = vi.fn();

function TestDrawer() {
  const [isOpen, setIsOpen] = useState(true);
  const [value, setValue] = useState<string | number | null>(null);

  return (
    <>
      <button onClick={() => setIsOpen(true)}>Open drawer</button>
      <SideDrawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Test drawer"
      >
        <Combobox
          options={[
            { value: 'A', label: 'Option A' },
            { value: 'B', label: 'Option B' },
          ]}
          value={value}
          onChange={setValue}
          placeholder="Choose option"
        />
      </SideDrawer>
    </>
  );
}

describe('Combobox Escape behavior inside SideDrawer', () => {
  it('closes only the Combobox on first Escape, then closes the Drawer on second Escape', () => {
    render(<TestDrawer />);

    fireEvent.focus(screen.getByPlaceholderText('Choose option'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    // Get the current input after React re-renders it.
    let input = screen.getByPlaceholderText('Choose option');
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Open Combobox again.
    fireEvent.focus(screen.getByPlaceholderText('Choose option'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    input = screen.getByPlaceholderText('Choose option');
    fireEvent.keyDown(input, { key: 'Escape' });

    // Drawer remains open.
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Escape outside the Combobox closes the Drawer.
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('supports ArrowDown, ArrowUp and Enter selection', () => {
    const onChange = vi.fn();

    render(
      <Combobox
        options={[
          { value: 'A', label: 'Option A' },
          { value: 'B', label: 'Option B' },
        ]}
        value={null}
        onChange={onChange}
        placeholder="Choose option"
      />,
    );

    fireEvent.focus(screen.getByPlaceholderText('Choose option'));

    const input = screen.getByPlaceholderText('Choose option');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('A');
  });
});
