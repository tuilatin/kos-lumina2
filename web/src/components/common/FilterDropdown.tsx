import { useState, useRef, useEffect, ReactNode, MouseEvent as ReactMouseEvent } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export type FilterDropdownOption = string | { value: string; label: string; subLabel?: string };

export interface FilterDropdownProps {
  label: string;
  options: FilterDropdownOption[];
  selectedValues: string[];
  onToggle: (value: string) => void;
}

function normaliseOption(opt: FilterDropdownOption, idx: number): { key: string; value: string; label: string; subLabel: string | null } {
  if (typeof opt === 'string') {
    return { key: `s-${idx}-${opt}`, value: opt, label: opt, subLabel: null };
  }
  return { key: `o-${idx}-${opt.value}`, value: opt.value, label: opt.label, subLabel: opt.subLabel ?? null };
}

export default function FilterDropdown({ label, options, selectedValues, onToggle }: FilterDropdownProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleClickOutside(event: globalThis.MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const hasSelection = selectedValues.length > 0;

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md transition-colors border ${
          hasSelection
            ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
            : 'text-gray-700 bg-white border-gray-200 hover:bg-gray-50'
        }`}
      >
        <span className="font-medium">{label}</span>
        {hasSelection && (
          <span className="flex items-center justify-center w-5 h-5 ml-1 text-xs font-bold text-white bg-blue-600 rounded-full">
            {selectedValues.length}
          </span>
        )}
        <ChevronDown size={14} className={hasSelection ? 'text-blue-600' : 'text-gray-400'} />
      </button>

      {isOpen && (
        <div className="absolute left-0 z-50 mt-1 max-w-xs min-w-[200px] bg-white rounded-md shadow-lg border border-gray-200">
          <div className="p-2 border-b border-gray-100 flex justify-between items-center">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</span>
            {hasSelection && (
              <button
                onClick={() => {
                  onToggle('__CLEAR__');
                  setIsOpen(false);
                }}
                className="text-xs text-blue-600 hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            {options.map((opt, i) => {
              const n = normaliseOption(opt, i);
              const isSelected = selectedValues.includes(n.value);
              return (
                <button
                  key={n.key}
                  onClick={(_e: ReactMouseEvent) => onToggle(n.value)}
                  className="w-full text-left flex items-center gap-2 px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 rounded"
                >
                  <div className={`flex flex-shrink-0 items-center justify-center w-4 h-4 border rounded ${isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'border-gray-300'}`}>
                    {isSelected && <Check size={12} strokeWidth={3} />}
                  </div>
                  <div className="flex flex-col overflow-hidden">
                    <span className="truncate">{n.label || 'Blank'}</span>
                    {n.subLabel && <span className="text-xs text-gray-400 truncate">{n.subLabel}</span>}
                  </div>
                </button>
              );
            })}

            {options.length === 0 && (
              <div className="px-2 py-3 text-sm text-gray-500 text-center">No options available</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
