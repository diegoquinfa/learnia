import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import {
  aiUsageKeys,
  type AiUsageGranularity,
  type AiUsageKeySource,
  type AiUsageQueryParams,
  type AiUsageScope,
} from './ai-usage.keys'

export type AiUsageFeature = 'tutor' | 'author' | 'summary' | 'course_writing'

export interface AiUsageReport {
  granularity: AiUsageGranularity
  from: string
  to: string
  summary: {
    requests: number
    conversations: number
    promptTokens: number
    completionTokens: number
    totalTokens: number
    estimatedCostMicroUsd: number
    pricedRequests: number
    unpricedRequests: number
  }
  timeline: Array<{
    bucket: string
    requests: number
    conversations: number
    promptTokens: number
    completionTokens: number
    totalTokens: number
    estimatedCostMicroUsd: number
  }>
  byProviderModel: Array<{
    keySource: AiUsageKeySource
    provider: string
    model: string
    requests: number
    conversations: number
    promptTokens: number
    completionTokens: number
    totalTokens: number
    estimatedCostMicroUsd: number
  }>
  byFeature: Array<{
    feature: AiUsageFeature
    requests: number
    totalTokens: number
    estimatedCostMicroUsd: number
  }>
  byCourse: Array<{
    courseId: string
    courseTitle: string | null
    requests: number
    conversations: number
    totalTokens: number
    estimatedCostMicroUsd: number
  }>
  byLesson: Array<{
    courseId: string
    courseTitle: string | null
    lessonId: string
    lessonTitle: string | null
    requests: number
    conversations: number
    totalTokens: number
    estimatedCostMicroUsd: number
  }>
  byUser?: Array<{
    userId: string
    userName: string | null
    userEmail: string | null
    requests: number
    conversations: number
    totalTokens: number
    estimatedCostMicroUsd: number
  }>
}

function buildUsagePath(scope: AiUsageScope, params: AiUsageQueryParams): `/${string}` {
  const search = new URLSearchParams({ granularity: params.granularity })
  if (params.keySource) search.set('keySource', params.keySource)
  const base = scope === 'admin' ? '/admin/ai-usage' : '/ai/usage'
  return `${base}?${search.toString()}`
}

export function aiUsageReportQuery(scope: AiUsageScope, params: AiUsageQueryParams) {
  return queryOptions({
    queryKey: aiUsageKeys.report(scope, params),
    queryFn: () => api.get<AiUsageReport>(buildUsagePath(scope, params)),
  })
}
