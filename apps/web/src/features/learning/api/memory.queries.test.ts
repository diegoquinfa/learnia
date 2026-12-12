import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import {
  clearCourseMemories,
  createMemory,
  editMemory,
  effectivePreferences,
  forgetMemory,
  MEMORY_TOPICS,
  memoriesQuery,
  memoryRejection,
  memorySettingsQuery,
  NOTE_TOPIC,
  undoMemory,
  updateMemorySettings,
  type MemoryRecordResponse,
} from './memory.queries'

vi.mock('#/shared/api/client', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const seeded = () => {
  const client = new QueryClient()
  client.setQueryData(memorySettingsQuery().queryKey, {
    memoryEnabled: true,
    automaticCaptureEnabled: true,
    recallEnabled: true,
  })
  client.setQueryData(memoriesQuery({ scope: 'course', courseId: 'a/b' }).queryKey, {
    memories: [],
  })
  client.setQueryData(memoriesQuery({ scope: 'learner' }).queryKey, { memories: [] })
  return client
}

it('loads settings from the memory settings path', async () => {
  const client = new QueryClient()
  vi.mocked(api.get).mockResolvedValue({ memoryEnabled: false })
  await client.fetchQuery(memorySettingsQuery())
  expect(api.get).toHaveBeenCalledExactlyOnceWith('/memory/settings')
})

it('lists memories with encoded scope and course filters', async () => {
  const client = new QueryClient()
  vi.mocked(api.get).mockResolvedValue({ memories: [] })
  await client.fetchQuery(memoriesQuery({ scope: 'course', courseId: 'a/b' }))
  expect(api.get).toHaveBeenCalledWith('/memory?scope=course&courseId=a%2Fb')
  await client.fetchQuery(memoriesQuery({ scope: 'learner' }))
  expect(api.get).toHaveBeenLastCalledWith('/memory?scope=learner')
  await client.fetchQuery(memoriesQuery())
  expect(api.get).toHaveBeenLastCalledWith('/memory')
})

it('patches settings and invalidates memory queries', async () => {
  const client = seeded()
  vi.mocked(api.patch).mockResolvedValue({ memoryEnabled: false })
  await updateMemorySettings(client, { memoryEnabled: false })
  expect(api.patch).toHaveBeenCalledWith('/memory/settings', { memoryEnabled: false })
  expect(client.getQueryState(memorySettingsQuery().queryKey)?.isInvalidated).toBe(true)
  expect(client.getQueryState(memoriesQuery({ scope: 'learner' }).queryKey)?.isInvalidated).toBe(
    true,
  )
})

it('creates a course memory and invalidates the memory prefix', async () => {
  const client = seeded()
  vi.mocked(api.post).mockResolvedValue({ id: 'm1' })
  const input = {
    scope: 'course' as const,
    courseId: 'a/b',
    kind: 'preference' as const,
    topicKey: 'manual-football-examples',
    content: 'Use football examples.',
    captureMode: 'manual' as const,
  }
  await createMemory(client, input)
  expect(api.post).toHaveBeenCalledWith('/memory', input)
  expect(
    client.getQueryState(memoriesQuery({ scope: 'course', courseId: 'a/b' }).queryKey)
      ?.isInvalidated,
  ).toBe(true)
})

it('edits and undoes a memory with its expected revision', async () => {
  const client = seeded()
  vi.mocked(api.patch).mockResolvedValue({ id: 'm/1', revision: 3 })
  vi.mocked(api.post).mockResolvedValue({ undone: true, record: null })
  await editMemory(client, 'm/1', { content: 'Use sport examples.', expectedRevision: 2 })
  expect(api.patch).toHaveBeenCalledWith('/memory/m%2F1', {
    content: 'Use sport examples.',
    expectedRevision: 2,
  })
  await undoMemory(client, 'm/1', { expectedRevision: 3 })
  expect(api.post).toHaveBeenCalledWith('/memory/m%2F1/undo', { expectedRevision: 3 })
})

const row = (overrides: Partial<MemoryRecordResponse>): MemoryRecordResponse => ({
  id: 'm1',
  userId: 'u1',
  scope: 'learner',
  courseId: null,
  lessonId: null,
  kind: 'preference',
  topicKey: 'learning/style',
  content: 'Short answers.',
  captureMode: 'manual',
  status: 'active',
  sourceEventId: null,
  revision: 1,
  expiresAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

it('offers the learner name, six stable learning topics and one content-free note key', () => {
  expect(MEMORY_TOPICS).toEqual([
    'profile/name',
    'learning/language',
    'learning/style',
    'learning/pace',
    'learning/method',
    'learning/examples',
    'learning/goal',
  ])
  expect(NOTE_TOPIC).toBe('learning/note')
})

it('resolves a course override over the learner-wide preference and restores it once removed', () => {
  const learner = row({})
  const course = row({
    id: 'm2',
    scope: 'course',
    courseId: 'c1',
    content: 'Long worked examples.',
  })
  const other = row({ id: 'm3', scope: 'course', courseId: 'c2', content: 'Other course.' })
  const note = row({ id: 'm4', kind: 'observation', topicKey: NOTE_TOPIC, content: 'Likes maps.' })

  expect(effectivePreferences([learner, course, other, note], 'c1')).toEqual([
    {
      topicKey: 'learning/style',
      content: 'Long worked examples.',
      source: 'course',
      record: course,
    },
  ])
  expect(effectivePreferences([learner, other, note], 'c1')).toEqual([
    { topicKey: 'learning/style', content: 'Short answers.', source: 'learner', record: learner },
  ])
  const expired = row({ ...course, expiresAt: '2000-01-01T00:00:00.000Z' })
  expect(effectivePreferences([learner, expired], 'c1')[0]?.source).toBe('learner')
  expect(effectivePreferences([], 'c1')).toEqual([])
})

it('reads the server rejection reason without trusting other shapes', () => {
  expect(memoryRejection({ params: { reason: 'revision_conflict', currentRevision: 3 } })).toBe(
    'revision_conflict',
  )
  expect(memoryRejection({ params: { reason: 7 } })).toBeUndefined()
  expect(memoryRejection(new Error('boom'))).toBeUndefined()
  expect(memoryRejection(null)).toBeUndefined()
})

it('forgets one memory and clears only one course', async () => {
  const client = seeded()
  vi.mocked(api.delete).mockResolvedValue({ deleted: true })
  await forgetMemory(client, 'm/1')
  expect(api.delete).toHaveBeenCalledWith('/memory/m%2F1')
  await clearCourseMemories(client, 'a/b')
  expect(api.delete).toHaveBeenLastCalledWith('/memory/courses/a%2Fb')
  expect(client.getQueryState(memorySettingsQuery().queryKey)?.isInvalidated).toBe(true)
})
