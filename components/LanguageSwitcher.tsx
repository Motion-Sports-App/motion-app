'use client';

import { Globe } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { LANGUAGES, type Language } from '@/lib/i18n';

export default function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <label
      className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] px-3 text-xs font-bold text-[#0B0B0C] dark:text-white transition hover:bg-black/5 dark:hover:bg-white/10 ${className}`}
    >
      <Globe size={15} className="shrink-0" aria-hidden="true" />
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value as Language)}
        aria-label={t('Language')}
        className="min-w-0 flex-1 cursor-pointer bg-transparent outline-none"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} lang={l.htmlLang}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
