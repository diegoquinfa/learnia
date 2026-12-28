import { m } from '@learnia/i18n/messages'
import type { Attribution } from '../api/courses.queries'

/** The credits an imported course came with. */
export function AttributionLine({ attribution }: { attribution: Attribution | null }) {
  if (!attribution) return null
  const { credit, license, homepage } = attribution
  if (!credit && !license && !homepage) return null
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm wrap-anywhere text-muted-foreground">
      {credit ? (
        <span>
          {m.packages_credit()}: {credit}
        </span>
      ) : null}
      {license ? (
        <span>
          {m.packages_license()}: {license}
        </span>
      ) : null}
      {homepage ? (
        <a
          href={homepage}
          target="_blank"
          rel="noreferrer noopener"
          className="underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
        >
          {new URL(homepage).host}
        </a>
      ) : null}
    </p>
  )
}
