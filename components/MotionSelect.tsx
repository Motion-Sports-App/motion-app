'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

interface MotionSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
}

export default function MotionSelect({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  className = '',
  buttonClassName = '',
  menuClassName = '',
  disabled = false,
  fullWidth = false,
  size = 'sm',
}: MotionSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const sizeClasses =
    size === 'md'
      ? 'rounded-xl px-3.5 py-2.5 text-xs'
      : 'rounded-full px-3.5 py-1.5 text-xs';

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block'} ${className}`}
    >
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center justify-between gap-2 border border-black/15 dark:border-white/15 bg-[#f7f8f4] dark:bg-[#0B0B0C] font-bold outline-none transition hover:border-black/30 dark:hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses} ${
          open ? 'border-[#81971d] dark:border-[#d8ff3e] ring-2 ring-[#d8ff3e]/30' : ''
        } ${fullWidth ? 'w-full' : ''} ${
          selectedOption && selectedOption.value !== ''
            ? 'text-[#101310] dark:text-[#F7F8F4]'
            : 'text-black/50 dark:text-[#F7F8F4]/55'
        } ${buttonClassName}`}
      >
        <span className="truncate">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          size={14}
          className={`shrink-0 text-black/50 dark:text-[#F7F8F4]/50 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#81971d] dark:text-[#d8ff3e]' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className={`absolute left-0 z-[70] mt-1.5 max-h-60 min-w-[180px] overflow-y-auto rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#16171A] p-1.5 shadow-xl ring-1 ring-black/5 dark:ring-white/5 ${
            fullWidth ? 'w-full' : ''
          } ${menuClassName}`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value || '__empty__'} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                    isSelected
                      ? 'bg-[#eef7cf] dark:bg-[#d8ff3e]/15 text-[#5d7112] dark:text-[#d8ff3e]'
                      : 'text-[#101310] dark:text-[#F7F8F4] hover:bg-[#f7f8f4] dark:hover:bg-white/5'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && (
                    <Check
                      size={13}
                      strokeWidth={2.75}
                      className="shrink-0 text-[#5d7112] dark:text-[#d8ff3e]"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}