import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import { settingsKeys } from './settings.keys'
import { aiConfigQuery } from './settings.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))

it('fetches the effective AI config under its existing cache key', async () => {
  const config = { source: 'none', provider: null, model: null }
  vi.mocked(api.get).mockResolvedValueOnce(config)
  const client = new QueryClient()
  expect(aiConfigQuery.queryKey).toEqual(settingsKeys.aiConfig)
  expect(settingsKeys.aiConfig).toEqual(['ai-config'])
  expect(await client.fetchQuery(aiConfigQuery)).toBe(config)
  expect(api.get).toHaveBeenCalledWith('/ai/config')
  expect(client.getQueryData(settingsKeys.aiConfig)).toEqual(config)
})
