import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import {
  courseQuery,
  invalidateOverview,
  invalidateProgress,
  overviewQuery,
  progressQuery,
} from './courses.queries'
import { lessonQuery, noteQuery } from './lessons.queries'
import { attemptsQuery } from './quizzes.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))

it('nests notes under the lesson and encodes each path segment', async () => {
  const client = new QueryClient()
  const courseId = 'a/b'
  const lessonId = 'c?d'
  const lesson = lessonQuery(courseId, lessonId)
  const note = noteQuery(courseId, lessonId)
  vi.mocked(api.get).mockResolvedValue({})

  expect(lesson.queryKey).toEqual([...courseQuery(courseId).queryKey, 'lesson', lessonId])
  expect(note.queryKey).toEqual([...lesson.queryKey, 'note'])
  await client.fetchQuery(lesson)
  await client.fetchQuery(note)
  expect(api.get).toHaveBeenNthCalledWith(1, '/courses/a%2Fb/lessons/c%3Fd')
  expect(api.get).toHaveBeenNthCalledWith(2, '/courses/a%2Fb/lessons/c%3Fd/note')
})

it('refreshes only the overview after the saved note is put into the cache', async () => {
  const client = new QueryClient()
  const note = noteQuery('course', 'lesson').queryKey
  const saved = { contentMarkdown: 'Saved note', updatedAt: '2026-01-01T00:00:00Z' }
  client.setQueryData(note, saved)
  client.setQueryData(overviewQuery.queryKey, { courses: [], activity: [], review: [] })

  await invalidateOverview(client)

  expect(client.getQueryState(overviewQuery.queryKey)?.isInvalidated).toBe(true)
  expect(client.getQueryState(note)?.isInvalidated).toBe(false)
  expect(client.getQueryData(note)).toEqual(saved)
})

it('invalidates only the overview and course progress after a completion change', async () => {
  const client = new QueryClient()
  const affected = [overviewQuery.queryKey, progressQuery('course').queryKey]
  const unaffected = [
    courseQuery('course').queryKey,
    progressQuery('other').queryKey,
    lessonQuery('course', 'lesson').queryKey,
    noteQuery('course', 'lesson').queryKey,
    attemptsQuery('course', 'lesson').queryKey,
  ]
  for (const key of [...affected, ...unaffected]) client.setQueryData<unknown>(key, {})

  await invalidateProgress(client, 'course')

  for (const key of affected) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  for (const key of unaffected) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
})
