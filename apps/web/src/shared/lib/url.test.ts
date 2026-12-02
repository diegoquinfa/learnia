import { describe, expect, it } from 'vitest'
import { safeRedirect } from './safe-redirect'
import { parseSearch, stringifySearch } from './search-params'

describe('safeRedirect', () => {
  it('keeps same-origin paths', () => {
    expect(safeRedirect('/courses/1?tab=a#b')).toBe('/courses/1?tab=a#b')
  })

  it.each([
    'https://evil.test',
    '//evil.test',
    '/\\evil.test',
    '/\t/evil.test',
    '/.//evil.test',
    'javascript:alert(1)',
    undefined,
  ])('falls back to / for %s', (target) => {
    expect(safeRedirect(target)).toBe('/')
  })
})

describe('search params', () => {
  it('round-trips a signed OAuth query without changing any pair', () => {
    const query =
      '?client_id=007&exp=1790000000&scope=openid+profile&ba_param=exp&ba_param=scope&sig=a%2Bb%2F%3D'
    expect(stringifySearch(parseSearch(query))).toBe(query)
  })
})
