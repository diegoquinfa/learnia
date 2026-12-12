import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import type { AdaptivePlan } from '@learnia/domain'
import { api } from '#/shared/api/client'
import {
  adaptPlanQuery,
  restoreAdaptConcept,
  skipAdaptConcept,
} from './adapt.queries'
import { recordPracticeEvidence } from './practice.queries'

vi.mock('#/shared/api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

const plan: AdaptivePlan = {
  nextRecommendation: null,
  dueItems: [],
  skippedItems: [],
  hasSufficientEvidence: true,
}

const seeded = () => {
  const client = new QueryClient()
  client.setQueryData(adaptPlanQuery('a/b', 'c?d').queryKey, plan)
  return client
}

it('loads the adaptive plan for the lesson and encodes each segment', async () => {
  const client = new QueryClient()
  vi.mocked(api.get).mockResolvedValue(plan)
  await client.fetchQuery(adaptPlanQuery('a/b', 'c?d'))
  expect(api.get).toHaveBeenCalledExactlyOnceWith(
    '/courses/a%2Fb/adapt/plan?lessonId=c%3Fd',
  )
})

it('skips a concept against the course skip path and refreshes the plan', async () => {
  const client = seeded()
  vi.mocked(api.post).mockResolvedValue(plan)
  const input = { concept: 'third person agreement', lessonId: 'c?d', durationHours: 24 }
  await skipAdaptConcept(client, 'a/b', input)
  expect(api.post).toHaveBeenCalledWith('/courses/a%2Fb/adapt/skip', input)
  expect(client.getQueryState(adaptPlanQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(true)
})

it('restores a skipped concept with concept and lesson query params', async () => {
  const client = seeded()
  vi.mocked(api.delete).mockResolvedValue(plan)
  await restoreAdaptConcept(client, 'a/b', { concept: 'third person agreement', lessonId: 'c?d' })
  expect(api.delete).toHaveBeenCalledWith(
    '/courses/a%2Fb/adapt/skip?concept=third+person+agreement&lessonId=c%3Fd',
  )
  expect(client.getQueryState(adaptPlanQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(true)
})

it('refreshes the adaptive plan when practice evidence is recorded', async () => {
  const client = seeded()
  vi.mocked(api.post).mockResolvedValue({ evidence: {}, deduplicated: false })
  await recordPracticeEvidence(client, 'a/b', 'c?d', {
    concept: 'agreement',
    sourceEventId: 'a1:0',
    activityMode: 'practice',
    exerciseType: 'multiple_choice',
    outcome: 'correct',
    hintUsed: false,
    scored: true,
  })
  expect(client.getQueryState(adaptPlanQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(true)
})
