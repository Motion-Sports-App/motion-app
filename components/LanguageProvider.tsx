'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  LANGUAGES,
  detectLanguage,
  isLanguage,
  translate,
  translateText,
  type Language,
  type Phrase,
} from '@/lib/i18n';
import { formatDate } from '@/lib/i18n/dates';
import { translateError } from '@/lib/i18n/errors';

export type Translate = (
  phrase: Phrase | (string & {}),
  values?: Record<string, string | number>
) => string;

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  /** Translate website text, e.g. t('Sign In') or t('{n} courts', { n: 3 }). */
  t: Translate;
  /** Translate a value from the database (sport, area...) if we know it. */
  tData: (text?: string | null) => string;
  /** Translate the "2 Courts" / "3 hrs" parts of a stored booking label. */
  tBooking: (text?: string | null) => string;
  /** Show a stored date such as 2026-12-21 the way people write it. */
  tDate: (date?: string | null) => string;
  /** Turn a raw error into a friendly message. Empty if there is no error. */
  tError: (error: unknown) => string;
}

const STORAGE_KEY = 'motion-language';

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // storage unavailable: fall back to the browser's language
    }
    // A language picked with the globe button always wins.
    setLanguageState(
      isLanguage(stored)
        ? stored
        : detectLanguage(navigator.languages ?? [navigator.language])
    );
  }, []);

  useEffect(() => {
    const match = LANGUAGES.find((l) => l.code === language);
    document.documentElement.lang = match?.htmlLang ?? 'en';
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage unavailable: the choice lasts until the page is reloaded
    }
  }, []);

  const value = useMemo<LanguageContextValue>(() => {
    const t: LanguageContextValue['t'] = (phrase, values) =>
      translate(language, phrase as Phrase, values);
    const tData = (text?: string | null) => {
      const value = text ?? '';
      const translated = translateText(language, value);
      if (translated !== value || !value.includes(', ')) return translated;
      // Lists such as "Badminton, Tennis"
      return value
        .split(', ')
        .map((part) => translateText(language, part))
        .join(', ');
    };
    const tBooking = (text?: string | null) => {
      const label = tData(text);
      if (language === 'en') return label;
      return label
        .replace(/\((\d+) Courts?\)/g, (_, n) => `(${t('{n} courts', { n })})`)
        .replace(/\((\d+) hrs?\)/g, (_, n) => `(${t('{n} hrs', { n })})`)
        .replace(
          /· Courts? (\d+(?:, \d+)*)/g,
          (_, n) => `· ${t('Court {n}', { n })}`
        );
    };
    const tDate = (date?: string | null) => formatDate(language, date);
    const tError = (error: unknown) => translateError(language, error);
    return { language, setLanguage, t, tData, tBooking, tDate, tError };
  }, [language, setLanguage]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider');
  return context;
}