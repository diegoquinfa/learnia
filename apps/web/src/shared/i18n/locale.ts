import { baseLocale, resolveLocaleFromHeader, type Locale } from '@learnia/i18n'
import {
  cookieName,
  overwriteGetLocale,
  toLocale,
} from '@learnia/i18n/runtime'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie, getRequestHeader } from '@tanstack/react-start/server'

// The server decides per request; the browser reuses the `lang` it rendered, so hydration matches.
const resolveLocale = createIsomorphicFn()
  .server(
    (): Locale =>
      toLocale(getCookie(cookieName)) ??
      resolveLocaleFromHeader(getRequestHeader('accept-language')),
  )
  .client((): Locale => toLocale(document.documentElement.lang) ?? baseLocale)

overwriteGetLocale(resolveLocale)

export { getLocale, setLocale } from '@learnia/i18n/runtime'
