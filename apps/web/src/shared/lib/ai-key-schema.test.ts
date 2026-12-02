import { describe, expect, it } from 'vitest'
import { aiKeySchema } from './ai-key-schema'

const value = { provider: 'openai', model: ' gpt ', apiKey: '' }
const failedFields = (stored: string | null, patch = {}) =>
  aiKeySchema(stored)
    .safeParse({ ...value, ...patch })
    .error?.issues.map((issue) => issue.path[0])

describe('aiKeySchema', () => {
  it('omits an empty key when the stored key is for the same provider', () => {
    const body = aiKeySchema('openai').parse({ ...value, apiKey: '  ' })
    expect(JSON.parse(JSON.stringify(body))).toEqual({ provider: 'openai', model: 'gpt' })
  })

  it('requires a key with nothing stored or another provider', () => {
    expect(failedFields(null)).toEqual(['apiKey'])
    expect(failedFields('anthropic')).toEqual(['apiKey'])
    expect(failedFields('anthropic', { apiKey: '12345678' })).toBeUndefined()
  })

  it('rejects a short key and reports every wrong field at once', () => {
    expect(failedFields('openai', { apiKey: 'short' })).toEqual(['apiKey'])
    expect(failedFields(null, { model: '' })).toEqual(['model', 'apiKey'])
  })
})
