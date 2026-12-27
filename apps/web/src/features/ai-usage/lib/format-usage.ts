import type { AiUsageGranularity } from '../api/ai-usage.keys'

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

export function formatBucketLabel(bucket: string, granularity: AiUsageGranularity): string {
  if (granularity === 'hour' && bucket.includes('T')) {
    const [datePart, hourPart] = bucket.split('T')
    return `${datePart?.slice(5) ?? bucket} ${hourPart ?? '00'}:00`
  }
  return bucket
}
