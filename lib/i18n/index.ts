import th from './th';
import zh from './zh';

// To add a language:
//   1. Copy zh.ts to a new file (e.g. ja.ts) and translate the right-hand side.
//   2. Add it to LANGUAGES and `dictionaries` below.
// TypeScript reports an error if a phrase is missing.

export type Phrase = keyof typeof th;
export type Translations = Record<Phrase, string>;

export const LANGUAGES = [
  { code: 'en', label: 'English', short: 'EN', htmlLang: 'en' },
  { code: 'th', label: 'ไทย', short: 'TH', htmlLang: 'th' },
  { code: 'zh', label: '中文', short: '中文', htmlLang: 'zh-Hans' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

// English needs no dictionary: the phrases themselves are the English text.
const dictionaries: Record<Exclude<Language, 'en'>, Translations> = { th, zh };

/** First language the visitor's browser prefers that we support, else English. */
export function detectLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const code = tag.toLowerCase().split('-')[0];
    if (isLanguage(code)) return code;
  }
  return 'en';
}

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((l) => l.code === value);
}

/** Translate text that may not be in the dictionary; unknown text is returned unchanged. */
export function translateText(language: Language, text: string): string {
  if (language === 'en') return text;
  const dictionary = dictionaries[language];
  return Object.hasOwn(dictionary, text) ? dictionary[text as Phrase] : text;
}

/** Translate a known phrase, filling in placeholders such as {n}. */
export function translate(
  language: Language,
  phrase: Phrase,
  values: Record<string, string | number> = {}
): string {
  return translateText(language, phrase).replace(/\{(\w+)\}/g, (match, name) =>
    name in values ? String(values[name]) : match
  );
}
