import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { settingsKeys } from './settings.keys'

export type AiConfig = {
  source: 'user' | 'instance' | 'none'
  provider: string | null
  baseUrl: string | null
  model: string | null
}

export const aiConfigQuery = queryOptions({
  queryKey: settingsKeys.aiConfig,
  queryFn: () => api.get<AiConfig>('/ai/config'),
})
