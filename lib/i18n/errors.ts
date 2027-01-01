import { translate, translateText, type Language, type Phrase } from './index';

// Turns raw messages from Supabase, the browser or the network into friendly
// text. The first matching rule wins, so keep specific rules above general ones.
const RULES: [RegExp, Phrase][] = [
  [/failed to fetch|networkerror|network request failed|load failed|timed? ?out/i, 'Could not connect. Check your internet and try again.'],
  [/invalid login credentials/i, 'Invalid login credentials'],
  [/email address.*not authorized|error sending.*email/i, "We couldn't send the email. Please try another way to sign in."],
  [/email link is invalid|otp.*expired|token has expired/i, 'This link has expired. Please request a new one.'],
  [/email not confirmed/i, 'Email not confirmed'],
  [/user already registered|email.*already.*registered/i, 'User already registered'],
  [/should be different from the old password/i, 'This is already your password. Please choose a different one.'],
  [/reauthentication/i, 'For your security, sign out and sign in again, then set your password.'],
  [/password should|weak.?password/i, 'Please choose a longer or stronger password.'],
  [/rate limit|too many requests|for security purposes/i, 'Too many attempts. Please wait a moment and try again.'],
  [/email.*invalid|validate email/i, 'Please enter a valid email address.'],
  [/jwt|refresh token|session.*(missing|expired|not found)|not authenticated/i, 'Your session has expired. Please sign in again.'],
  [/exclusion constraint|(slot|court|time).*(already|unavailable|not available|no longer available|fully booked)|already (been )?(booked|reserved|taken)|not enough courts/i, 'That time is no longer available. Please choose another.'],
  [/row-level security|permission denied|not authorized|unauthorized|forbidden/i, 'You do not have permission to do this.'],
  [/maximum allowed size|payload too large/i, 'This file is too large.'],
  [/mime type/i, 'This file type is not supported.'],
  [/duplicate key|already exists/i, 'This has already been saved.'],
  [/violates|constraint|relation|column|schema|syntax|null value|function|database|pgrst|unexpected token|cannot read|undefined/i, 'Something went wrong. Please try again.'],
];

export function translateError(language: Language, error: unknown): string {
  const raw = (
    typeof error === 'string'
      ? error
      : String((error as { message?: unknown } | null)?.message ?? '')
  ).trim();
  if (!raw) return '';

  const known = translateText(language, raw);
  // Already translated, either just now or before it was thrown.
  if (known !== raw || /[\u0E00-\u0E7F\u4E00-\u9FFF]/.test(raw)) return known;

  const rule = RULES.find(([pattern]) => pattern.test(raw));
  if (rule) return translate(language, rule[1]);

  // Unrecognised: keep the original so no useful detail is lost.
  return language === 'en'
    ? raw
    : `${translate(language, 'Something went wrong. Please try again.')} (${raw})`;
}
