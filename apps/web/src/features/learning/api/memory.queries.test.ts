import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import {
  clearCourseMemories,
  createMemory,
  editMemory,
  forgetMemory,
  memoriesQuery,
  memorySettingsQuery,
  undoMemory,
  updateMemorySettings,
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

it('forgets one memory and clears only one course', async () => {
  const client = seeded()
  vi.mocked(api.delete).mockResolvedValue({ deleted: true })
  await forgetMemory(client, 'm/1')
  expect(api.delete).toHaveBeenCalledWith('/memory/m%2F1')
  await clearCourseMemories(client, 'a/b')
  expect(api.delete).toHaveBeenLastCalledWith('/memory/courses/a%2Fb')
  expect(client.getQueryState(memorySettingsQuery().queryKey)?.isInvalidated).toBe(true)
})
