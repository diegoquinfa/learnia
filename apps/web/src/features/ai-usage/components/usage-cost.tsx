import { m } from '@learnia/i18n/messages'
import { formatCost } from '../lib/format-usage'

export function UsageCost({
  usage,
}: {
  usage: { totalTokens: number; estimatedCostMicroUsd: number }
}) {
  return (
    formatCost(usage) ?? (
      <>
        <span aria-hidden>-</span>
        <span className="sr-only">{m.analytics_cost_unpriced()}</span>
      </>
    )
  )
}
