import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import { noteQuery } from './lessons.queries'
import {
  appendLessonNote,
  createFlashcard,
  deleteFlashcard,
  practiceSummaryQuery,
  recordPracticeEvidence,
} from './practice.queries'

vi.mock('#/shared/api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

const seeded = () => {
  const client = new QueryClient()
  client.setQueryData(practiceSummaryQuery('a/b', 'c?d').queryKey, {
    courseId: 'a/b',
    lessonId: 'c?d',
    evidence: [],
    reviewStates: [],
    flashcards: [],
  })
  client.setQueryData(noteQuery('a/b', 'c?d').queryKey, {
    contentMarkdown: 'Old',
    updatedAt: null,
  })
  return client
}

it('nests the summary under the lesson and encodes each path segment', async () => {
  const client = new QueryClient()
  vi.mocked(api.get).mockResolvedValue({ evidence: [], reviewStates: [], flashcards: [] })
  await client.fetchQuery(practiceSummaryQuery('a/b', 'c?d'))
  expect(api.get).toHaveBeenCalledExactlyOnceWith('/courses/a%2Fb/lessons/c%3Fd/practice/summary')
})

it('records evidence and invalidates only the practice summary', async () => {
  const client = seeded()
  vi.mocked(api.post).mockResolvedValue({ evidence: {}, deduplicated: false })
  const input = {
    concept: 'agreement',
    sourceEventId: 'a1:0',
    activityMode: 'practice' as const,
    exerciseType: 'multiple_choice' as const,
    outcome: 'correct' as const,
    hintUsed: false,
    scored: true,
  }
  await recordPracticeEvidence(client, 'a/b', 'c?d', input)
  expect(api.post).toHaveBeenCalledWith('/courses/a%2Fb/lessons/c%3Fd/practice/evidence', input)
  const summaryKey = practiceSummaryQuery('a/b', 'c?d').queryKey
  expect(client.getQueryState(summaryKey)?.isInvalidated).toBe(true)
  expect(client.getQueryState(noteQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(false)
})

it('creates and deletes flashcards against the lesson flashcard paths', async () => {
  const client = seeded()
  vi.mocked(api.post).mockResolvedValue({ flashcard: {}, deduplicated: false })
  vi.mocked(api.delete).mockResolvedValue({ cardId: 'x/y', deleted: true })
  await createFlashcard(client, 'a/b', 'c?d', {
    sourceEventId: 'a1:0',
    front: 'She ___ a doctor.',
    back: 'is',
    concept: 'agreement',
  })
  expect(api.post).toHaveBeenCalledWith('/courses/a%2Fb/lessons/c%3Fd/flashcards', {
    sourceEventId: 'a1:0',
    front: 'She ___ a doctor.',
    back: 'is',
    concept: 'agreement',
  })
  await deleteFlashcard(client, 'a/b', 'c?d', 'x/y')
  expect(api.delete).toHaveBeenCalledWith('/courses/a%2Fb/lessons/c%3Fd/flashcards/x%2Fy')
  expect(client.getQueryState(practiceSummaryQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(
    true,
  )
})

it('appends to the lesson note and invalidates the note query', async () => {
  const client = seeded()
  vi.mocked(api.post).mockResolvedValue({ contentMarkdown: 'Old\n\nNew', deduplicated: false })
  await appendLessonNote(client, 'a/b', 'c?d', {
    contentMarkdown: 'New',
    sourceEventId: 'a1:note',
  })
  expect(api.post).toHaveBeenCalledWith('/courses/a%2Fb/lessons/c%3Fd/notes/append', {
    contentMarkdown: 'New',
    sourceEventId: 'a1:note',
  })
  expect(client.getQueryState(noteQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(true)
})
