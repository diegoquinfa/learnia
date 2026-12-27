import { describe, expect, it } from 'vitest'
import {
  estimateCostMicroUsd,
  extractUsageFromChunks,
  resolveAnalyticsWindow,
  toUtcHourBucket,
} from './ai-usage.policy'

describe('ai-usage.policy', () => {
  it('truncates timestamps to ISO UTC hour buckets', () => {
    expect(toUtcHourBucket(new Date('2026-12-27T14:45:32.910Z'))).toBe('2026-12-27T14:00:00Z')
    expect(toUtcHourBucket(new Date('2026-01-05T03:00:00.000Z'))).toBe('2026-01-05T03:00:00Z')
  })

  it('estimates cost in micro-USD for known models and snapshot suffixes', () => {
    // gpt-4o-mini: $0.15 / 1M input, $0.60 / 1M output -> 1M + 1M = $0.75 = 750_000 micro-USD
    expect(
      estimateCostMicroUsd('openai', 'gpt-4o-mini', {
        promptTokens: 1_000_000,
        completionTokens: 1_000_000,
      }),
    ).toBe(750_000)

    // Dated snapshot matches base prefix
    expect(
      estimateCostMicroUsd('openai', 'gpt-4o-mini-2024-07-18', {
        promptTokens: 100_000,
        completionTokens: 50_000,
      }),
    ).toBe(45_000)

    // Anthropic & Gemini models
    expect(
      estimateCostMicroUsd('anthropic', 'claude-sonnet-4-5-20250929', {
        promptTokens: 1_000_000,
        completionTokens: 0,
      }),
    ).toBe(3_000_000)

    expect(
      estimateCostMicroUsd('gemini', 'gemini-2.5-flash', {
        promptTokens: 1_000_000,
        completionTokens: 1_000_000,
      }),
    ).toBe(2_800_000)
  })

  it('returns null cost for unknown or custom models', () => {
    expect(
      estimateCostMicroUsd('openai', 'local-llama-3', {
        promptTokens: 500,
        completionTokens: 200,
      }),
    ).toBeNull()
  })

  it('extracts and sums token usage from RUN_FINISHED chunks', () => {
    const usage = extractUsageFromChunks([
      { type: 'TEXT_MESSAGE_CONTENT' },
      {
        type: 'RUN_FINISHED',
        usage: { promptTokens: 120, completionTokens: 40, totalTokens: 160 },
      },
      {
        type: 'RUN_FINISHED',
        usage: { promptTokens: 80, completionTokens: 20, totalTokens: 100 },
      },
    ])
    expect(usage).toEqual({ promptTokens: 200, completionTokens: 60, totalTokens: 260 })
  })

  it('computes default time windows per granularity', () => {
    const now = new Date('2026-12-27T15:30:00Z')
    expect(resolveAnalyticsWindow('hour', undefined, undefined, now)).toEqual({
      from: '2026-12-26T16:00:00Z',
      to: '2026-12-27T15:00:00Z',
    })
    expect(resolveAnalyticsWindow('day', undefined, undefined, now)).toEqual({
      from: '2026-11-28T00:00:00Z',
      to: '2026-12-27T23:00:00Z',
    })
    expect(resolveAnalyticsWindow('month', undefined, undefined, now)).toEqual({
      from: '2026-01-01T00:00:00Z',
      to: '2026-12-31T23:00:00Z',
    })
    expect(resolveAnalyticsWindow('year', undefined, undefined, now)).toEqual({
      from: '2022-01-01T00:00:00Z',
      to: '2026-12-31T23:00:00Z',
    })
  })
})
