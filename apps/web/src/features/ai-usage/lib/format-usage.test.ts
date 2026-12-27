import { describe, expect, it } from 'vitest'
import { formatBucketLabel, formatMicroUsd, formatTokens } from './format-usage'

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

  it('formats bucket labels per granularity', () => {
    expect(formatBucketLabel('2026-12-27T14', 'hour')).toBe('12-27 14:00')
    expect(formatBucketLabel('2026-12-27', 'day')).toBe('2026-12-27')
    expect(formatBucketLabel('2026-12', 'month')).toBe('2026-12')
    expect(formatBucketLabel('2026', 'year')).toBe('2026')
  })
})
