import type { TutorActivityMode } from '@learnia/domain'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import {
  appendTutorThreadMessages,
  fetchTutorThread,
  resetTutorThread,
  type TutorThread,
} from '../api/tutor-thread.queries'
export type ThreadChatMessage = {
  id: string
  role: 'user' | 'assistant'
  parts: [{ type: 'text'; content: string }]
}

type ChatLike = {
  id: string
  role: string
  parts: readonly { type: string; content?: unknown }[]
}

const textOf = (message: ChatLike) =>
  message.parts
    .flatMap((part) =>
      part.type === 'text' && typeof part.content === 'string' ? [part.content] : [],
    )
    .join('\n\n')

/** Persisted thread turns as chat messages; system turns never render in the panel. */
export function threadToMessages(thread: TutorThread | null): ThreadChatMessage[] {
  if (!thread) return []
  return thread.messages
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .filter((message) => message.content.trim() !== '')
    .map((message) => ({
      id: message.id,
      role: message.role as 'user' | 'assistant',
      parts: [{ type: 'text' as const, content: message.content }],
    }))
}

export function useTutorThread({
  courseId,
  lessonId,
  messages,
  setMessages,
  persistEnabled,
  turnStyles,
  turnModes,
}: {
  courseId: string
  lessonId: string
  messages: readonly ChatLike[]
  setMessages: (messages: ThreadChatMessage[]) => void
  persistEnabled: boolean
  turnStyles: ReadonlyMap<string, string>
  turnModes: ReadonlyMap<string, TutorActivityMode>
}) {
  const queryClient = useQueryClient()
  const restoredFor = useRef('')
  const persisted = useRef<Set<string>>(new Set())

  // Restore is a plain read: reopening costs no inference call.
  useEffect(() => {
    const key = `${courseId}\0${lessonId}`
    if (restoredFor.current === key) return
    restoredFor.current = key
    void (async () => {
      try {
        const { thread } = await fetchTutorThread(courseId, lessonId)
        const restored = threadToMessages(thread)
        for (const message of restored) persisted.current.add(message.id)
        if (restored.length > 0) setMessages(restored)
      } catch {
        // Best-effort: tutoring works even when the thread cannot be restored.
      }
    })()
  }, [courseId, lessonId])

  // Persist each completed user+assistant pair once, without blocking tutoring.
  useEffect(() => {
    if (!persistEnabled) return
    const fresh: { user: ChatLike; assistant: ChatLike }[] = []
    for (let i = 1; i < messages.length; i++) {
      const assistant = messages[i]!
      const user = messages[i - 1]!
      if (user.role !== 'user' || assistant.role !== 'assistant') continue
      if (persisted.current.has(assistant.id)) continue
      if (!textOf(user).trim() || !textOf(assistant).trim()) continue
      fresh.push({ user, assistant })
    }
    if (fresh.length === 0) return
    for (const { assistant } of fresh) persisted.current.add(assistant.id)
    void (async () => {
      try {
        await appendTutorThreadMessages(queryClient, courseId, lessonId, {
          messages: fresh.flatMap(({ user, assistant }) => [
            {
              role: 'user' as const,
              content: textOf(user),
              ...(turnStyles.get(user.id) ? { style: turnStyles.get(user.id) } : {}),
              ...(turnModes.get(user.id) ? { activityMode: turnModes.get(user.id) } : {}),
            },
            {
              role: 'assistant' as const,
              content: textOf(assistant),
              ...(turnStyles.get(user.id) ? { style: turnStyles.get(user.id) } : {}),
              ...(turnModes.get(user.id) ? { activityMode: turnModes.get(user.id) } : {}),
            },
          ]),
        })
      } catch {
        for (const { assistant } of fresh) persisted.current.delete(assistant.id)
      }
    })()
  }, [messages, persistEnabled, courseId, lessonId])

  /** Archive the active thread only; personal memories are a separate store. */
  const resetConversation = async () => {
    try {
      await resetTutorThread(queryClient, courseId, lessonId)
    } catch {
      return
    }
    persisted.current.clear()
    setMessages([])
  }

  return { resetConversation }
}
