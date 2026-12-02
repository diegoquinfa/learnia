import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'

export type AiConfig = {
  source: 'user' | 'instance' | 'none'
  provider: string | null
  model: string | null
}

export const aiConfigQuery = queryOptions({
  queryKey: ['ai-config'],
  queryFn: () => api.get<AiConfig>('/ai/config'),
})
