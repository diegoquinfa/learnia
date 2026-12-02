import { expect, it } from 'vitest'

const sources = import.meta.glob<string>('/apps/web/src/**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
})

// Before hydration the browser submits the form itself; without `method` the secret lands in the URL.
it('posts every form in a file with a password field', () => {
  const secret = Object.entries(sources).filter(([, code]) => /type="password"/.test(code))
  expect(secret.length).toBeGreaterThan(0)
  const unsafe = secret
    // `method` goes first, so the arrow functions in later props need no parsing.
    .filter(([, code]) => /<form(?=[\s>])(?!\s+method="post")/.test(code))
    .map(([path]) => path)
  expect(unsafe).toEqual([])
})
