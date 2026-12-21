import type { Language } from './index';

// Thai defaults to the Buddhist year (2569); keep 2026 to match the date pickers.
const LOCALES: Record<Language, string> = {
  en: 'en-GB',
  th: 'th-TH-u-ca-gregory',
  zh: 'zh-CN',
};

/**
 * Display a stored "2026-12-21" as "21 Dec", or "2026-12" as "Dec 2026".
 * The year is added when it is not the current one. Other text is unchanged.
 */
export function formatDate(language: Language, value?: string | null): string {
  const text = value ?? '';
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(text);
  if (!match) return text;

  const [, year, month, day] = match;
  const showYear = !day || Number(year) !== new Date().getFullYear();
  // UTC in and out, so the day never shifts with the visitor's time zone.
  return new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: 'UTC',
    month: 'short',
    ...(day ? { day: 'numeric' } : {}),
    ...(showYear ? { year: 'numeric' } : {}),
  }).format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day ?? 1))));
}
