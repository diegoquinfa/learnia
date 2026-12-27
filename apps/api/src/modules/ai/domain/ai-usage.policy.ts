export const AI_USAGE_GRANULARITIES = ['hour', 'day', 'month', 'year'] as const
export type AiUsageGranularity = (typeof AI_USAGE_GRANULARITIES)[number]

export interface TokenUsageCounts {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

interface ModelPriceRate {
  prefix: string
  /** USD per 1M input tokens (numerically equal to micro-USD per token). */
  input: number
  /** USD per 1M output tokens (numerically equal to micro-USD per token). */
  output: number
}

// shortcut: static reference pricing per 1M tokens; upgrade to admin-editable table if custom tariffs are needed.
const MODEL_PRICING: Record<string, readonly ModelPriceRate[]> = {
  openai: [
    { prefix: 'gpt-4o-mini', input: 0.15, output: 0.6 },
    { prefix: 'gpt-4o', input: 2.5, output: 10 },
    { prefix: 'gpt-4.1-nano', input: 0.1, output: 0.4 },
    { prefix: 'gpt-4.1-mini', input: 0.4, output: 1.6 },
    { prefix: 'gpt-4.1', input: 2, output: 8 },
    { prefix: 'gpt-5-nano', input: 0.05, output: 0.4 },
    { prefix: 'gpt-5-mini', input: 0.25, output: 2 },
    { prefix: 'gpt-5', input: 1.25, output: 10 },
    { prefix: 'o4-mini', input: 1.1, output: 4.4 },
    { prefix: 'o3-mini', input: 1.1, output: 4.4 },
    { prefix: 'o3', input: 2, output: 8 },
  ],
  anthropic: [
    { prefix: 'claude-opus-4', input: 15, output: 75 },
    { prefix: 'claude-sonnet-4', input: 3, output: 15 },
    { prefix: 'claude-haiku-4', input: 0.8, output: 4 },
    { prefix: 'claude-3-5-sonnet', input: 3, output: 15 },
    { prefix: 'claude-3-5-haiku', input: 0.8, output: 4 },
    { prefix: 'claude-3-opus', input: 15, output: 75 },
  ],
  gemini: [
    { prefix: 'gemini-2.5-pro', input: 1.25, output: 10 },
    { prefix: 'gemini-2.5-flash-lite', input: 0.1, output: 0.4 },
    { prefix: 'gemini-2.5-flash', input: 0.3, output: 2.5 },
    { prefix: 'gemini-2.0-flash-lite', input: 0.075, output: 0.3 },
    { prefix: 'gemini-2.0-flash', input: 0.1, output: 0.4 },
    { prefix: 'gemini-1.5-pro', input: 1.25, output: 5 },
    { prefix: 'gemini-1.5-flash', input: 0.075, output: 0.3 },
  ],
}

/** Truncates a Date to its ISO-8601 UTC hour bucket (`YYYY-MM-DDTHH:00:00Z`). */
export function toUtcHourBucket(date: Date = new Date()): string {
  return `${date.toISOString().slice(0, 13)}:00:00Z`
}

/**
 * Estimates cost in micro-USD (1 USD = 1_000_000 micro-USD) for known provider/model pairs.
 * Returns `null` when the model is unknown or custom so callers can distinguish unpriced calls.
 */
export function estimateCostMicroUsd(
  provider: string,
  model: string,
  usage: Pick<TokenUsageCounts, 'promptTokens' | 'completionTokens'>,
): number | null {
  const rates = MODEL_PRICING[provider.toLowerCase()]
  if (!rates) return null
  const normalized = model.trim().toLowerCase()
  const match = rates.find(
    (rate) => normalized === rate.prefix || normalized.startsWith(`${rate.prefix}-`),
  )
  if (!match) return null
  return Math.round(usage.promptTokens * match.input + usage.completionTokens * match.output)
}

/** Reads token usage from a single TanStack AI chunk if present. */
export function extractUsageFromChunk(chunk: unknown): TokenUsageCounts | null {
  if (!chunk || typeof chunk !== 'object') return null
  const record = chunk as { type?: unknown; usage?: unknown }
  if (record.type !== 'RUN_FINISHED' && record.type !== 'RUN_ERROR') return null
  if (!record.usage || typeof record.usage !== 'object') return null
  const usage = record.usage as Record<string, unknown>
  const promptTokens = typeof usage.promptTokens === 'number' ? Math.max(0, usage.promptTokens) : 0
  const completionTokens =
    typeof usage.completionTokens === 'number' ? Math.max(0, usage.completionTokens) : 0
  const totalTokens =
    typeof usage.totalTokens === 'number'
      ? Math.max(0, usage.totalTokens)
      : promptTokens + completionTokens
  if (promptTokens === 0 && completionTokens === 0 && totalTokens === 0) return null
  return { promptTokens, completionTokens, totalTokens }
}

/** Sums token usage across all terminal chunks emitted by a TanStack AI call. */
export function extractUsageFromChunks(chunks: Iterable<unknown>): TokenUsageCounts {
  let promptTokens = 0
  let completionTokens = 0
  let totalTokens = 0
  for (const chunk of chunks) {
    const usage = extractUsageFromChunk(chunk)
    if (!usage) continue
    promptTokens += usage.promptTokens
    completionTokens += usage.completionTokens
    totalTokens += usage.totalTokens
  }
  return { promptTokens, completionTokens, totalTokens }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function normalizeBound(value: string, edge: 'from' | 'to'): string {
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:00:00Z$/.test(trimmed)) return trimmed
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return edge === 'from' ? `${trimmed}T00:00:00Z` : `${trimmed}T23:00:00Z`
  }
  const parsed = new Date(trimmed)
  if (!Number.isNaN(parsed.getTime())) return toUtcHourBucket(parsed)
  return toUtcHourBucket(new Date())
}

/** Computes inclusive UTC hour bucket bounds `[from, to]` for an analytics query. */
export function resolveAnalyticsWindow(
  granularity: AiUsageGranularity,
  from?: string,
  to?: string,
  now: Date = new Date(),
): { from: string; to: string } {
  if (from && to) {
    return {
      from: normalizeBound(from, 'from'),
      to: normalizeBound(to, 'to'),
    }
  }

  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const d = now.getUTCDate()

  if (granularity === 'hour') {
    const end = new Date(Date.UTC(y, m, d, now.getUTCHours()))
    const start = new Date(end.getTime() - 23 * 3_600_000)
    return {
      from: from ? normalizeBound(from, 'from') : toUtcHourBucket(start),
      to: to ? normalizeBound(to, 'to') : toUtcHourBucket(end),
    }
  }

  if (granularity === 'day') {
    const endDay = new Date(Date.UTC(y, m, d))
    const startDay = new Date(Date.UTC(y, m, d - 29))
    return {
      from: from
        ? normalizeBound(from, 'from')
        : `${startDay.toISOString().slice(0, 10)}T00:00:00Z`,
      to: to ? normalizeBound(to, 'to') : `${endDay.toISOString().slice(0, 10)}T23:00:00Z`,
    }
  }

  if (granularity === 'month') {
    const startMonth = new Date(Date.UTC(y, m - 11, 1))
    const endOfMonth = new Date(Date.UTC(y, m + 1, 0))
    return {
      from: from
        ? normalizeBound(from, 'from')
        : `${startMonth.getUTCFullYear()}-${pad2(startMonth.getUTCMonth() + 1)}-01T00:00:00Z`,
      to: to
        ? normalizeBound(to, 'to')
        : `${endOfMonth.getUTCFullYear()}-${pad2(endOfMonth.getUTCMonth() + 1)}-${pad2(endOfMonth.getUTCDate())}T23:00:00Z`,
    }
  }

  return {
    from: from ? normalizeBound(from, 'from') : `${y - 4}-01-01T00:00:00Z`,
    to: to ? normalizeBound(to, 'to') : `${y}-12-31T23:00:00Z`,
  }
}

/** SQL substring length on `bucket_hour` (`YYYY-MM-DDTHH:00:00Z`) for each granularity. */
export function bucketPrefixLength(granularity: AiUsageGranularity): number {
  switch (granularity) {
    case 'hour':
      return 13 // YYYY-MM-DDTHH
    case 'day':
      return 10 // YYYY-MM-DD
    case 'month':
      return 7 // YYYY-MM
    case 'year':
      return 4 // YYYY
  }
}
