import type { AdaptivePlan } from '@learnia/domain'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { coursePath } from './courses.queries'
import { learningKeys } from './learning.keys'

export type SkipAdaptInput = {
  concept: string
  lessonId?: string
  durationHours?: number
}

export type RestoreAdaptInput = {
  concept: string
  lessonId?: string
}

export const adaptPlanPath = (courseId: string) => `${coursePath(courseId)}/adapt/plan` as const

export const adaptSkipPath = (courseId: string) => `${coursePath(courseId)}/adapt/skip` as const

/** Local by construction: a plain GET of scored evidence, never an inference call. */
export const adaptPlanQuery = (courseId: string, lessonId: string) =>
  queryOptions({
    queryKey: learningKeys.adaptPlan(courseId, lessonId),
    queryFn: () =>
      api.get<AdaptivePlan>(`${adaptPlanPath(courseId)}?lessonId=${encodeURIComponent(lessonId)}`),
  })

export function invalidateAdaptPlan(
  queryClient: QueryClient,
  courseId: string,
  lessonId?: string,
) {
  return queryClient.invalidateQueries({
    queryKey: lessonId ? learningKeys.adaptPlan(courseId, lessonId) : learningKeys.adaptPlans(courseId),
  })
}

async function applyPlanUpdate(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string | undefined,
  result: AdaptivePlan,
) {
  const activeKey = learningKeys.adaptPlan(courseId, lessonId)
  await queryClient.invalidateQueries({
    queryKey: learningKeys.adaptPlans(courseId),
    predicate: (query) => JSON.stringify(query.queryKey) !== JSON.stringify(activeKey),
  })
  queryClient.setQueryData(activeKey, result)
}

/** Skipping hides the concept for now; the scored evidence behind it stays untouched. */
export async function skipAdaptConcept(
  queryClient: QueryClient,
  courseId: string,
  input: SkipAdaptInput,
) {
  const result = await api.post<AdaptivePlan>(adaptSkipPath(courseId), input)
  await applyPlanUpdate(queryClient, courseId, input.lessonId, result)
  return result
}

export async function restoreAdaptConcept(
  queryClient: QueryClient,
  courseId: string,
  input: RestoreAdaptInput,
) {
  const params = new URLSearchParams({ concept: input.concept })
  if (input.lessonId) params.set('lessonId', input.lessonId)
  const result = await api.delete<AdaptivePlan>(`${adaptSkipPath(courseId)}?${params}`)
  await applyPlanUpdate(queryClient, courseId, input.lessonId, result)
  return result
}
