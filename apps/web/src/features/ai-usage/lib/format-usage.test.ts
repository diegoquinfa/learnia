import { describe, expect, it } from 'vitest'
import {
  fillTimeline,
  formatBucketLabel,
  formatCost,
  formatMicroUsd,
  formatTokens,
} from './format-usage'

const point = (bucket: string, totalTokens: number) => ({
  bucket,
  requests: 1,
  conversations: 1,
  promptTokens: totalTokens,
  completionTokens: 0,
  totalTokens,
  estimatedCostMicroUsd: 0,
})

describe('format-usage', () => {
  it('formats token counts compactly', () => {
    expect(formatTokens(0)).toBe('0')
    expect(formatTokens(850)).toBe('850')
    expect(formatTokens(1_500)).toBe('1.5K')
    expect(formatTokens(2_450_000)).toBe('2.45M')
  })

  it('formats micro-USD values accurately', () => {
    expect(formatMicroUsd(0)).toBe('$0.00')
    expect(formatMicroUsd(4_200)).toBe('$0.0042')
    expect(formatMicroUsd(1_250_000)).toBe('$1.25')
  })

  it('never shows usage without a known price as free', () => {
    expect(formatCost({ totalTokens: 2_700, estimatedCostMicroUsd: 0 })).toBeNull()
    expect(formatCost({ totalTokens: 0, estimatedCostMicroUsd: 0 })).toBe('$0.00')
    expect(formatCost({ totalTokens: 2_700, estimatedCostMicroUsd: 4_200 })).toBe('$0.0042')
  })

  it('formats bucket labels in the locale, without shifting the UTC bucket', () => {
    expect(formatBucketLabel('2026-12-27T14', 'hour', 'en')).toBe('Dec 27, 14:00 UTC')
    expect(formatBucketLabel('2026-12-01', 'day', 'en')).toBe('Dec 1')
    expect(formatBucketLabel('2026-12-01', 'day', 'es')).toBe('1 dic')
    expect(formatBucketLabel('2026-12', 'month', 'en')).toBe('Dec 2026')
    expect(formatBucketLabel('2026', 'year', 'en')).toBe('2026')
  })
})

describe('fillTimeline', () => {
  it('adds the days without usage and keeps the ones with it', () => {
    const filled = fillTimeline({
      granularity: 'day',
      from: '2026-12-30T00:00:00Z',
      to: '2027-01-02T23:00:00Z',
      timeline: [point('2027-01-01', 40)],
    })
    expect(filled.map((p) => [p.bucket, p.totalTokens])).toEqual([
      ['2026-12-30', 0],
      ['2026-12-31', 0],
      ['2027-01-01', 40],
      ['2027-01-02', 0],
    ])
  })

  it.each([
    ['hour', '2026-12-26T15:00:00Z', '2026-12-27T14:00:00Z', 24, '2026-12-27T14'],
    ['month', '2026-01-01T00:00:00Z', '2026-12-31T23:00:00Z', 12, '2026-12'],
    ['year', '2022-01-01T00:00:00Z', '2026-12-31T23:00:00Z', 5, '2026'],
  ] as const)('covers the whole %s window', (granularity, from, to, length, last) => {
    const filled = fillTimeline({ granularity, from, to, timeline: [point(last, 7)] })
    expect(filled).toHaveLength(length)
    expect(filled.at(-1)).toMatchObject({ bucket: last, totalTokens: 7 })
  })
})
