import { baseLocale, locales, type Locale } from './paraglide/runtime.js'

export { baseLocale, locales, type Locale }

export function resolveLocaleFromHeader(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return baseLocale

  const candidates = acceptLanguage
    .split(',')
    .map((part) => part.split(';')[0]?.trim().toLowerCase() ?? '')
    .filter(Boolean)

  for (const candidate of candidates) {
    const exact = locales.find((locale) => locale.toLowerCase() === candidate)
    if (exact) return exact

    const primary = candidate.split('-')[0]
    const matched = locales.find((locale) => locale.toLowerCase() === primary)
    if (matched) return matched
  }

  return baseLocale
}
