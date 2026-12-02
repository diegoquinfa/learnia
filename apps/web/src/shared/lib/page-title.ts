import { m } from '@learnia/i18n/messages'

/** Route `head` with the document title: "Page - Learnia". */
export function pageTitle(page: string) {
  return { meta: [{ title: `${page} - ${m.common_app_name()}` }] }
}
