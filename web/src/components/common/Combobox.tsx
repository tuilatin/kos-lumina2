import { useState, useRef, useEffect, useMemo, ReactNode, KeyboardEvent, MouseEvent } from 'react';
import { Search, ChevronDown, Check, X } from 'lucide-react';

export interface ComboboxOption {
  value: string | number;
  label: string;
  subtitle?: string;
  [key: string]: unknown;
}

export interface RenderOptionContext {
  isSelected: boolean;
  isHighlighted: boolean;
}

export type ComboboxRenderOption = (option: ComboboxOption, ctx: RenderOptionContext) => ReactNode;

export interface ComboboxProps {
  options?: ComboboxOption[];
  value: string | number | null;
  onChange: (value: string | number | null) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: boolean;
  className?: string;
  clearable?: boolean;
  renderOption?: ComboboxRenderOption | null;
  searchKeys?: string[];
}

export default function Combobox({
  options = [],
  value,
  onChange,
  placeholder = 'Select an option...',
  disabled = false,
  error = false,
  className = '',
  clearable = false,
  renderOption = null,
  searchKeys = ['label'],
}: ComboboxProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find(o => o.value === value) ?? null,
    [options, value]
  );

  const selectedLabel = selectedOption?.label ?? '';

  const filteredOptions = useMemo(() => {
    if (!query || (selectedOption && query === selectedOption.label && !isOpen)) return options;
    const lowerQuery = query.toLowerCase();
    return options.filter(opt => {
      return searchKeys.some(key => {
        const val = opt[key];
        return val != null && String(val).toLowerCase().includes(lowerQuery);
      });
    });
  }, [options, query, searchKeys, isOpen, selectedOption]);

  useEffect(() => {
    const handleClickOutside = (event: globalThis.MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      else setHighlightedIndex(prev => (prev < filteredOptions.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex(prev => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen && filteredOptions[highlightedIndex]) {
        selectOption(filteredOptions[highlightedIndex]);
      } else {
        setIsOpen(true);
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.stopPropagation();
        setIsOpen(false);
        inputRef.current?.blur();
      }
    }
  };

  const selectOption = (opt: ComboboxOption) => {
    onChange(opt.value);
    setQuery(opt.label);
    setIsOpen(false);
    setHighlightedIndex(0);
  };

  const clearSelection = (event?: MouseEvent) => {
    event?.stopPropagation();
    onChange(null);
    setQuery('');
    setIsOpen(false);
    setHighlightedIndex(0);
    inputRef.current?.focus();
  };

  const listboxRef = useRef<HTMLUListElement | null>(null);
  useEffect(() => {
    if (isOpen && listboxRef.current) {
      const activeEl = listboxRef.current.children[highlightedIndex] as HTMLElement | undefined;
      if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, isOpen]);

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div
        className={`relative flex items-center w-full transition-all duration-200 cursor-text rounded-md border
          ${error ? 'border-red-400 focus-within:ring-red-200' : 'border-gray-300 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100'}
          ${disabled ? 'bg-gray-50 opacity-70 cursor-not-allowed' : 'bg-white hover:border-gray-400'}
        `}
        onClick={() => {
          if (!disabled) {
            setIsOpen(true);
            inputRef.current?.focus();
            if (selectedOption && query === selectedOption.label) {
              inputRef.current?.select();
            }
          }
        }}
      >
        <Search className="absolute left-3 text-gray-400" size={16} />
        <input
          key={isOpen ? 'open' : `closed:${selectedLabel}`}
          ref={inputRef}
          type="text"
          className="w-full bg-transparent outline-none pl-9 pr-8 py-2 text-sm text-gray-900 placeholder-gray-400 disabled:cursor-not-allowed"
          placeholder={placeholder}
          value={isOpen ? query : selectedLabel}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setHighlightedIndex(0);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
        />
        <div className="absolute right-3 flex items-center gap-1 text-gray-400">
          {clearable && selectedOption && !disabled && (
            <button
              type="button"
              className="rounded-sm p-0.5 hover:bg-gray-100 hover:text-gray-600"
              onClick={clearSelection}
              aria-label="Clear selection"
            >
              <X size={14} />
            </button>
          )}
          <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className="absolute z-[100] w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <ul ref={listboxRef} className="max-h-64 overflow-y-auto py-1 custom-scrollbar" role="listbox">
            {filteredOptions.length === 0 ? (
              <li className="px-4 py-3 text-sm text-gray-500 text-center italic">
                No matching results found
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = value === opt.value;
                const isHighlighted = idx === highlightedIndex;

                return (
                  <li
                    key={String(opt.value)}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectOption(opt)}
                    className={`
                      px-4 py-2 cursor-pointer transition-colors flex items-center justify-between
                      ${isSelected ? 'bg-indigo-50/50' : ''}
                      ${isHighlighted ? 'bg-indigo-50 border-l-2 border-indigo-500 px-[14px]' : 'border-l-2 border-transparent'}
                    `}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                  >
                    {renderOption ? (
                      renderOption(opt, { isSelected, isHighlighted })
                    ) : (
                      <div className="flex flex-col">
                        <span className={`text-sm ${isSelected ? 'font-semibold text-indigo-900' : 'font-medium text-gray-900'}`}>
                          {opt.label}
                        </span>
                        {opt.subtitle && <span className="text-xs text-gray-500">{opt.subtitle}</span>}
                      </div>
                    )}

                    {isSelected && <Check size={16} className="text-indigo-600 shrink-0 ml-3" />}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
