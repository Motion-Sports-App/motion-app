'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { LANGUAGES } from '@/lib/i18n';

export default function LanguageSwitcher({
  className = '',
  onOpen,
}: {
  className?: string;
  onOpen?: () => void;
}) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const current = LANGUAGES.find((l) => l.code === language) ?? LANGUAGES[0];

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
        aria-expanded={open}
        aria-label={`${t('Language')}: ${current.label}`}
        title={t('Language')}
        className="flex h-9 min-w-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] sm:px-2.5 text-[11px] font-extrabold text-[#0B0B0C] dark:text-white transition hover:bg-black/5 dark:hover:bg-white/10"
      >
        <Globe size={16} className="shrink-0 text-[#FF5A36]" />
        <span className="hidden sm:inline">{current.short}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-3 w-36 sm:w-44 rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-2 shadow-xl animate-modal-panel">
          {LANGUAGES.map((l) => {
            const active = l.code === language;
            return (
              <button
                key={l.code}
                type="button"
                lang={l.htmlLang}
                aria-pressed={active}
                onClick={() => {
                  setLanguage(l.code);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                  active
                    ? 'bg-[#FFF2EF] dark:bg-[#FF5A36]/15 text-[#FF5A36]'
                    : 'text-[#0B0B0C] dark:text-white hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                {l.label}
                {active && <Check size={14} strokeWidth={3} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
