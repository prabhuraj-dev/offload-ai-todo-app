export const FALLBACK_LANGUAGE = 'en-US';

/** The language the phone is set to, as a locale such as "en-GB". */
export function deviceLanguage(): string {
  try {
    return (Intl.DateTimeFormat().resolvedOptions().locale || FALLBACK_LANGUAGE).replace('_', '-');
  } catch {
    return FALLBACK_LANGUAGE;
  }
}

/**
 * Picks the recognizer language closest to the one wanted. The recognizer only
 * knows exact locales, so a phone set to English in Germany ("en-DE") has to
 * settle for another English.
 */
export function pickLanguage(wanted: string, supported: string[]): string {
  if (supported.length === 0 || supported.includes(wanted)) return wanted;
  const language = wanted.split('-')[0].toLowerCase();
  const sameLanguage = supported.filter((locale) => locale.split('-')[0].toLowerCase() === language);
  const home = language === 'en' ? FALLBACK_LANGUAGE : `${language}-${language.toUpperCase()}`;
  return sameLanguage.find((locale) => locale === home) ?? sameLanguage[0] ?? FALLBACK_LANGUAGE;
}
