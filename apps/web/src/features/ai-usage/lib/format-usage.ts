import type { AiUsageGranularity } from '../api/ai-usage.keys'
import type { AiUsageReport } from '../api/ai-usage.queries'

export function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M`
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`
  return String(count)
}

export function formatMicroUsd(microUsd: number): string {
  const usd = microUsd / 1_000_000
  if (usd === 0) return '$0.00'
  if (usd < 0.01) return `$${usd.toFixed(4)}`
  return `$${usd.toFixed(2)}`
}

/** `null` when tokens were used but none had a known price: that is not free. */
export function formatCost(usage: {
  totalTokens: number
  estimatedCostMicroUsd: number
}): string | null {
  if (usage.estimatedCostMicroUsd === 0 && usage.totalTokens > 0) return null
  return formatMicroUsd(usage.estimatedCostMicroUsd)
}

const LABEL_FORMAT: Record<AiUsageGranularity, Intl.DateTimeFormatOptions> = {
  hour: { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  day: { day: 'numeric', month: 'short' },
  month: { month: 'short', year: 'numeric' },
  year: { year: 'numeric' },
}

/** Buckets are UTC, so the label is too. */
export function formatBucketLabel(
  bucket: string,
  granularity: AiUsageGranularity,
  locale: string,
): string {
  const date = new Date(granularity === 'hour' ? `${bucket}:00:00Z` : bucket)
  const label = new Intl.DateTimeFormat(locale, {
    ...LABEL_FORMAT[granularity],
    timeZone: 'UTC',
  }).format(date)
  return granularity === 'hour' ? `${label} UTC` : label
}

const BUCKET_LENGTH: Record<AiUsageGranularity, number> = { hour: 13, day: 10, month: 7, year: 4 }

/** The API returns only periods with usage; the chart needs the empty ones too. */
export function fillTimeline({
  granularity,
  from,
  to,
  timeline,
}: Pick<AiUsageReport, 'granularity' | 'from' | 'to' | 'timeline'>): AiUsageReport['timeline'] {
  const used = new Map(timeline.map((point) => [point.bucket, point]))
  const filled: AiUsageReport['timeline'] = []
  const end = Date.parse(to)
  for (const date = new Date(from); date.getTime() <= end;) {
    const bucket = date.toISOString().slice(0, BUCKET_LENGTH[granularity])
    filled.push(
      used.get(bucket) ?? {
        bucket,
        requests: 0,
        conversations: 0,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        estimatedCostMicroUsd: 0,
      },
    )
    if (granularity === 'hour') date.setUTCHours(date.getUTCHours() + 1)
    else if (granularity === 'day') date.setUTCDate(date.getUTCDate() + 1)
    else if (granularity === 'month') date.setUTCMonth(date.getUTCMonth() + 1)
    else date.setUTCFullYear(date.getUTCFullYear() + 1)
  }
  return filled
}
