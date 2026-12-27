import { m } from '@learnia/i18n/messages'
import { getLocale } from '#/shared/i18n/locale'
import { rowsClass } from '#/shared/ui/page'
import type { AiUsageReport } from '../api/ai-usage.queries'
import { formatTokens } from '../lib/format-usage'
import { UsageCost } from './usage-cost'

/** The total and what it is made of. Its two tones are the key to the timeline. */
export function UsageTotals({ summary }: { summary: AiUsageReport['summary'] }) {
  const locale = getLocale()
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h3 className="label-mono text-muted-foreground">{m.analytics_tokens_total()}</h3>
        <p className="type-display tabular-nums">{formatTokens(summary.totalTokens)}</p>
        <p className="max-w-prose text-sm text-muted-foreground">{m.analytics_tokens_hint()}</p>
      </div>

      <div className="flex flex-col gap-4">
        <div aria-hidden className="flex h-2 origin-left animate-fill gap-px">
          <div className="bg-faint" style={{ flexGrow: summary.promptTokens }} />
          <div className="bg-signal" style={{ flexGrow: summary.completionTokens }} />
        </div>
        <dl className="grid grid-cols-2 gap-4">
          <Part label={m.analytics_tokens_input()} swatch="bg-faint">
            {formatTokens(summary.promptTokens)}
          </Part>
          <Part label={m.analytics_tokens_output()} swatch="bg-signal">
            {formatTokens(summary.completionTokens)}
          </Part>
        </dl>
      </div>

      <dl className={rowsClass}>
        <Total label={m.analytics_conversations()}>
          {summary.conversations.toLocaleString(locale)}
        </Total>
        <Total label={m.analytics_requests()}>{summary.requests.toLocaleString(locale)}</Total>
        <Total
          label={m.analytics_cost()}
          detail={
            summary.unpricedRequests === 0
              ? null
              : summary.pricedRequests === 0
                ? m.analytics_cost_unpriced()
                : m.analytics_cost_partial({
                    unpriced: summary.unpricedRequests.toLocaleString(locale),
                  })
          }
        >
          <UsageCost usage={summary} />
        </Total>
      </dl>
    </div>
  )
}

function Part({
  label,
  swatch,
  children,
}: {
  label: string
  swatch: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="flex items-center gap-2 text-sm text-soft">
        <span aria-hidden className={`size-2 shrink-0 ${swatch}`} />
        {label}
      </dt>
      <dd className="type-heading-sm tabular-nums">{children}</dd>
    </div>
  )
}

function Total({
  label,
  detail,
  children,
}: {
  label: string
  detail?: string | null
  children: React.ReactNode
}) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-4">
      <dt className="flex flex-col gap-1 text-base text-soft">
        {label}
        {detail ? <span className="text-sm text-muted-foreground">{detail}</span> : null}
      </dt>
      <dd className="type-heading-sm tabular-nums">{children}</dd>
    </div>
  )
}
