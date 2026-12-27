export type AiUsageGranularity = 'hour' | 'day' | 'month' | 'year'
export type AiUsageKeySource = 'instance' | 'byok'
export type AiUsageScope = 'me' | 'admin'

export interface AiUsageQueryParams {
  granularity: AiUsageGranularity
  keySource?: AiUsageKeySource
}

export const aiUsageKeys = {
  all: ['ai-usage'] as const,
  report: (scope: AiUsageScope, params: AiUsageQueryParams) =>
    [...aiUsageKeys.all, scope, params.granularity, params.keySource ?? 'all'] as const,
}
