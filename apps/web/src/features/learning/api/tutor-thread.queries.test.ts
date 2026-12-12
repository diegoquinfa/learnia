import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import {
  appendTutorThreadMessages,
  deleteTutorHistory,
  fetchTutorThread,
  resetTutorThread,
  tutorThreadQuery,
} from './tutor-thread.queries'

vi.mock('#/shared/api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

const seeded = (client = new QueryClient()) => {
  client.setQueryData(tutorThreadQuery('a/b', 'c?d').queryKey, { thread: null })
  return client
}

it('loads the thread from the encoded lesson thread path', async () => {
  const client = new QueryClient()
  vi.mocked(api.get).mockResolvedValue({ thread: null })
  await client.fetchQuery(tutorThreadQuery('a/b', 'c?d'))
  expect(api.get).toHaveBeenCalledExactlyOnceWith('/courses/a%2Fb/lessons/c%3Fd/tutor/thread')
})

it('appends completed turns and invalidates only that thread', async () => {
  const client = seeded()
  vi.mocked(api.post).mockResolvedValue({ thread: { id: 't1' } })
  const input = {
    messages: [
      {
        role: 'user' as const,
        content: 'Why not are?',
        style: 'socratic',
        activityMode: 'chat' as const,
      },
      { role: 'assistant' as const, content: 'She takes "is".' },
    ],
  }
  await appendTutorThreadMessages(client, 'a/b', 'c?d', input)
  expect(api.post).toHaveBeenCalledWith('/courses/a%2Fb/lessons/c%3Fd/tutor/thread/messages', input)
  expect(client.getQueryState(tutorThreadQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(true)
  expect(client.getQueryState(tutorThreadQuery('a/b', 'other').queryKey)).toBeUndefined()
})

it('resets the thread by archiving it and invalidating that thread', async () => {
  const client = seeded()
  vi.mocked(api.post).mockResolvedValue({ archived: true, thread: null })
  await resetTutorThread(client, 'a/b', 'c?d')
  expect(api.post).toHaveBeenCalledWith('/courses/a%2Fb/lessons/c%3Fd/tutor/thread/reset')
  expect(client.getQueryState(tutorThreadQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(true)
})

it('retires the local conversation id on reset', async () => {
  vi.mocked(api.post).mockResolvedValue({ archived: true, thread: null })
  await resetTutorThread(seeded(), 'a/b', 'c?d', 'conv 1')
  expect(api.post).toHaveBeenCalledWith(
    '/courses/a%2Fb/lessons/c%3Fd/tutor/thread/reset?threadId=conv%201',
  )
})

it('pages earlier messages before a position', async () => {
  vi.mocked(api.get).mockResolvedValue({ thread: null })
  await fetchTutorThread('a/b', 'c?d', 40)
  expect(api.get).toHaveBeenCalledExactlyOnceWith(
    '/courses/a%2Fb/lessons/c%3Fd/tutor/thread?before=40',
  )
})

it('deletes the lesson history and invalidates that thread', async () => {
  const client = seeded()
  vi.mocked(api.delete).mockResolvedValue({ deleted: 2 })
  await deleteTutorHistory(client, 'a/b', 'c?d', 'conv-1')
  expect(api.delete).toHaveBeenCalledExactlyOnceWith(
    '/courses/a%2Fb/lessons/c%3Fd/tutor/thread/history?threadId=conv-1',
  )
  expect(client.getQueryState(tutorThreadQuery('a/b', 'c?d').queryKey)?.isInvalidated).toBe(true)
})
