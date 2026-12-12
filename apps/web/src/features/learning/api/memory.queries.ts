import {
  resolveEffectivePreferences,
  type MemoryCaptureMode,
  type MemoryKind,
  type MemoryScope,
  type MemoryStatus,
} from '@learnia/domain'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { learningKeys } from './learning.keys'

export type MemorySettingsResponse = {
  memoryEnabled: boolean
  automaticCaptureEnabled: boolean
  recallEnabled: boolean
}

export type UpdateMemorySettingsInput = Partial<MemorySettingsResponse>

export type MemoryRecordResponse = {
  id: string
  userId: string
  scope: MemoryScope
  courseId: string | null
  lessonId: string | null
  kind: MemoryKind
  topicKey: string
  content: string
  captureMode: MemoryCaptureMode
  status: MemoryStatus
  sourceEventId: string | null
  revision: number
  expiresAt: string | null
  createdAt: string
  updatedAt: string
}

export type ListMemoriesInput = { scope?: MemoryScope; courseId?: string }

export type CreateMemoryInput = {
  scope: MemoryScope
  courseId?: string | null
  lessonId?: string | null
  kind?: MemoryKind
  topicKey: string
  content: string
  captureMode?: MemoryCaptureMode
  sourceEventId?: string | null
  expectedRevision?: number
  expiresAt?: string | null
}

/** Stable keys: one active preference per topic and scope, so a new value replaces the old one. */
export const MEMORY_TOPICS = [
  'profile/name',
  'learning/language',
  'learning/style',
  'learning/pace',
  'learning/method',
  'learning/examples',
  'learning/goal',
] as const
export type MemoryTopic = (typeof MEMORY_TOPICS)[number]

/** Free notes share one key so their content never becomes an identifier; observations never replace each other. */
export const NOTE_TOPIC = 'learning/note'

export type EffectiveMemoryPreference = {
  topicKey: string
  content: string
  source: 'course' | 'learner'
  record: MemoryRecordResponse
}

/** The preferences the tutor applies in a course, resolved by the same domain rule the API uses. */
export function effectivePreferences(
  records: readonly MemoryRecordResponse[],
  courseId: string,
): EffectiveMemoryPreference[] {
  const byId = new Map(records.map((record) => [record.id, record]))
  const parsed = records.map((record) => ({
    ...record,
    expiresAt: record.expiresAt ? new Date(record.expiresAt) : null,
    createdAt: new Date(record.createdAt),
    updatedAt: new Date(record.updatedAt),
  }))
  return resolveEffectivePreferences(parsed, { userId: records[0]?.userId ?? '', courseId }).map(
    ({ topicKey, content, source, record }) => ({
      topicKey,
      content,
      source: source === 'course' ? 'course' : 'learner',
      record: byId.get(record!.id)!,
    }),
  )
}

/** The API's `reason` for a refused memory write (conflict, paused, sensitive…), if any. */
export function memoryRejection(error: unknown): string | undefined {
  const reason = (error as { params?: { reason?: unknown } } | null)?.params?.reason
  return typeof reason === 'string' ? reason : undefined
}

export const memorySettingsQuery = () =>
  queryOptions({
    queryKey: learningKeys.memorySettings,
    queryFn: () => api.get<MemorySettingsResponse>('/memory/settings'),
  })

export const memoriesQuery = (input: ListMemoriesInput = {}) =>
  queryOptions({
    queryKey: learningKeys.memories(input.scope, input.courseId),
    queryFn: async () => {
      const params = new URLSearchParams()
      if (input.scope) params.set('scope', input.scope)
      if (input.courseId) params.set('courseId', input.courseId)
      const query = params.toString()
      return api.get<{ memories: MemoryRecordResponse[] }>(`/memory${query ? `?${query}` : ''}`)
    },
  })

export function invalidateMemories(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: learningKeys.memory })
}

export async function updateMemorySettings(
  queryClient: QueryClient,
  input: UpdateMemorySettingsInput,
) {
  const result = await api.patch<MemorySettingsResponse>('/memory/settings', input)
  await invalidateMemories(queryClient)
  return result
}

export async function createMemory(queryClient: QueryClient, input: CreateMemoryInput) {
  const result = await api.post<MemoryRecordResponse>('/memory', input)
  await invalidateMemories(queryClient)
  return result
}

export async function editMemory(
  queryClient: QueryClient,
  id: string,
  input: { content: string; expectedRevision: number },
) {
  const result = await api.patch<MemoryRecordResponse>(`/memory/${encodeURIComponent(id)}`, input)
  await invalidateMemories(queryClient)
  return result
}

export async function undoMemory(
  queryClient: QueryClient,
  id: string,
  input: { expectedRevision: number },
) {
  const result = await api.post<{ undone: true; record: MemoryRecordResponse | null }>(
    `/memory/${encodeURIComponent(id)}/undo`,
    input,
  )
  await invalidateMemories(queryClient)
  return result
}

export async function forgetMemory(queryClient: QueryClient, id: string) {
  const result = await api.delete<{ deleted: true }>(`/memory/${encodeURIComponent(id)}`)
  await invalidateMemories(queryClient)
  return result
}

export async function clearCourseMemories(queryClient: QueryClient, courseId: string) {
  const result = await api.delete<{ deleted: true; cleared: number }>(
    `/memory/courses/${encodeURIComponent(courseId)}`,
  )
  await invalidateMemories(queryClient)
  return result
}
