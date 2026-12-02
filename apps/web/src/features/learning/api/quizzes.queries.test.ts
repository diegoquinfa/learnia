import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import { overviewQuery, progressQuery } from './courses.queries'
import { lessonQuery, noteQuery } from './lessons.queries'
import { attemptsQuery, invalidateQuizAttempt } from './quizzes.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))

it('nests attempts under the lesson and uses the encoded lesson path', async () => {
  const client = new QueryClient()
  const attempts = attemptsQuery('a/b', 'c#d')
  vi.mocked(api.get).mockResolvedValue({ attempts: [] })

  expect(attempts.queryKey).toEqual([...lessonQuery('a/b', 'c#d').queryKey, 'attempts'])
  await expect(client.fetchQuery(attempts)).resolves.toEqual({ attempts: [] })
  expect(api.get).toHaveBeenCalledWith('/courses/a%2Fb/lessons/c%23d/quiz/attempts')
})

it('invalidates attempts for the submitted quiz and its progress, not other lessons', async () => {
  const client = new QueryClient()
  const affected = [
    attemptsQuery('course', 'lesson').queryKey,
    progressQuery('course').queryKey,
    overviewQuery.queryKey,
  ]
  const unaffected = [
    attemptsQuery('course', 'other').queryKey,
    attemptsQuery('other', 'lesson').queryKey,
    noteQuery('course', 'lesson').queryKey,
    lessonQuery('course', 'lesson').queryKey,
    progressQuery('other').queryKey,
  ]
  for (const key of [...affected, ...unaffected]) client.setQueryData<unknown>(key, {})

  await invalidateQuizAttempt(client, 'course', 'lesson')

  for (const key of affected) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  for (const key of unaffected) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
})
