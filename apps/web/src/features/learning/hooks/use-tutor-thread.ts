import type { TutorActivityMode } from '@learnia/domain'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  appendTutorThreadMessages,
  deleteTutorHistory,
  fetchTutorThread,
  resetTutorThread,
  resumeTutorThread,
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

export function useTutorThread<Message extends ChatLike>({
  courseId,
  lessonId,
  conversationId,
  onRotate,
  messages,
  setMessages,
  persistEnabled,
  partials,
  turnStyles,
  turnModes,
  perTurn = [],
}: {
  courseId: string
  lessonId: string
  /** The local conversation; it names the thread its first turn creates. */
  conversationId: string
  /** Starts a fresh local conversation under a new id. */
  onRotate: (conversationId: string) => void
  messages: readonly Message[]
  setMessages: (messages: (Message | ThreadChatMessage)[]) => void
  persistEnabled: boolean
  /** Answers cut by Stop or a failure: never stored as completed turns. */
  partials: Set<string>
  turnStyles: Map<string, string>
  turnModes: Map<string, TutorActivityMode>
  /** Other per-turn state, cleared with these when the conversation is replaced. */
  perTurn?: { clear: () => void }[]
}) {
  const queryClient = useQueryClient()
  const restoredFor = useRef('')
  // Questions already stored (or restored), so each turn is appended once.
  const persisted = useRef<Set<string>>(new Set())
  // The server thread this conversation writes to.
  const threadId = useRef(conversationId)
  // Whether that thread is known to hold this conversation (restored or written to). Only a
  // provisional id may join the thread that won the race to be the lesson's active one.
  const confirmed = useRef(false)
  // Bumped when the conversation is replaced; late results of the old one are ignored.
  const epoch = useRef(0)
  const latest = useRef(messages)
  latest.current = messages
  const oldest = useRef<number | undefined>(undefined)
  // Nothing is stored before the restore says which thread this conversation continues.
  const [ready, setReady] = useState(false)
  const [hasEarlier, setHasEarlier] = useState(false)
  const [resetFailed, setResetFailed] = useState(false)
  // A save the server refused for good: writing pauses and the turns stay until the learner picks.
  const [syncFailed, setSyncFailed] = useState(false)
  const [reloads, setReloads] = useState(0)

  const remember = (thread: TutorThread | null, restored: ThreadChatMessage[]) => {
    for (const message of restored) persisted.current.add(message.id)
    oldest.current = thread?.messages[0]?.position
    setHasEarlier(thread?.hasMore ?? false)
  }

  // Restore is a plain read: reopening costs no inference call.
  useEffect(() => {
    const key = `${courseId}\0${lessonId}\0${reloads}`
    if (restoredFor.current === key) return
    restoredFor.current = key
    const started = epoch.current
    void (async () => {
      try {
        const { thread } = await fetchTutorThread(courseId, lessonId)
        if (started !== epoch.current) return
        if (thread) {
          threadId.current = thread.id
          confirmed.current = true
        }
        const restored = threadToMessages(thread)
        remember(thread, restored)
        // A turn the learner started meanwhile stays, after the restored history.
        const ids = new Set(restored.map(({ id }) => id))
        if (restored.length > 0) {
          setMessages([...restored, ...latest.current.filter(({ id }) => !ids.has(id))])
        }
      } catch {
        // Best-effort: tutoring works even when the thread cannot be restored.
      } finally {
        setReady(true)
      }
    })()
  }, [courseId, lessonId, reloads])

  // Persist each completed user+assistant pair once, without blocking tutoring.
  useEffect(() => {
    if (!persistEnabled || !ready || syncFailed) return
    const fresh: { user: ChatLike; answer: string }[] = []
    for (const [i, user] of messages.entries()) {
      if (user.role !== 'user' || persisted.current.has(user.id)) continue
      // A tool call splits one reply into several assistant messages: keep them together.
      const next = messages.findIndex((other, j) => j > i && other.role !== 'assistant')
      const reply = messages.slice(i + 1, next === -1 ? undefined : next)
      if (reply.some(({ id }) => partials.has(id))) continue
      const answer = reply
        .map(textOf)
        .filter((text) => text.trim())
        .join('\n\n')
      if (!textOf(user).trim() || !answer) continue
      fresh.push({ user, answer })
    }
    if (fresh.length === 0) return
    for (const { user } of fresh) persisted.current.add(user.id)
    const started = epoch.current
    const turn = (id: string) => ({
      turnId: id,
      ...(turnStyles.get(id) ? { style: turnStyles.get(id) } : {}),
      ...(turnModes.get(id) ? { activityMode: turnModes.get(id) } : {}),
    })
    const turns = fresh.flatMap(({ user, answer }) => [
      { role: 'user' as const, content: textOf(user), ...turn(user.id) },
      { role: 'assistant' as const, content: answer, ...turn(user.id) },
    ])
    const save = async (canJoin: boolean): Promise<void> => {
      const sent = threadId.current
      try {
        await appendTutorThreadMessages(queryClient, courseId, lessonId, {
          threadId: sent,
          messages: turns,
        })
        if (threadId.current === sent) confirmed.current = true
      } catch (failure) {
        // A replaced conversation's late result is dropped; the server never stored it anywhere new.
        if (started !== epoch.current) return
        const { status, params } = failure as { status?: number; params?: Record<string, unknown> }
        const unsaved = () => fresh.forEach(({ user }) => persisted.current.delete(user.id))
        // Offline or a server error: retried with the next completed turn.
        if (status !== 409) return unsaved()
        // Two first opens: a provisional id joins the winner once. An archived or retired thread
        // is never "active", so the server refuses it even if the winner is reset meanwhile.
        const winner = params?.activeThreadId
        if (canJoin && threadId.current === sent && !confirmed.current) {
          if (params?.reason === 'thread_conflict' && typeof winner === 'string') {
            threadId.current = winner
          }
        }
        // A sibling save may already have joined the winner.
        if (canJoin && threadId.current !== sent) return save(false)
        unsaved()
        setSyncFailed(true)
      }
    }
    void save(true)
  }, [messages, persistEnabled, ready, syncFailed, courseId, lessonId])

  const rotate = (next: string = crypto.randomUUID()) => {
    epoch.current += 1
    threadId.current = next
    confirmed.current = false
    setSyncFailed(false)
    persisted.current.clear()
    for (const turns of [partials, turnStyles, turnModes, ...perTurn]) turns.clear()
    oldest.current = undefined
    setHasEarlier(false)
    setMessages([])
    onRotate(next)
  }

  /** Archive the active thread only; personal memories are a separate store. */
  const resetConversation = async () => {
    setResetFailed(false)
    try {
      await resetTutorThread(queryClient, courseId, lessonId, threadId.current)
    } catch {
      setResetFailed(true)
      return
    }
    rotate()
  }

  /** Continues an earlier conversation in a new one; failures reach the caller. */
  const continueFrom = async (fromThreadId: string) => {
    const next = crypto.randomUUID()
    await resumeTutorThread(
      queryClient,
      courseId,
      lessonId,
      { fromThreadId, threadId: next },
      threadId.current,
    )
    setResetFailed(false)
    rotate(next)
    // The server created it as the lesson's active conversation.
    confirmed.current = true
  }

  /** Deletes every conversation in this lesson; failures reach the confirming dialog. */
  const deleteHistory = async () => {
    await deleteTutorHistory(queryClient, courseId, lessonId, threadId.current)
    setResetFailed(false)
    rotate()
  }

  /** Prepends the page before the oldest loaded message of this thread. */
  const loadEarlier = async () => {
    const started = epoch.current
    const before = oldest.current
    if (before === undefined) return
    // Claim the cursor synchronously so repeated clicks cannot prepend the same page.
    oldest.current = undefined
    try {
      const { thread } = await fetchTutorThread(courseId, lessonId, before)
      if (started !== epoch.current) return
      if (thread?.id !== threadId.current) {
        setHasEarlier(false)
        return
      }
      const earlier = threadToMessages(thread)
      remember(thread, earlier)
      setMessages([...earlier, ...latest.current])
    } catch {
      if (started === epoch.current) oldest.current = before
    }
  }

  /** Keeps the chat and writes its unsaved turns to a brand-new thread, never the refused one. */
  const saveAsNew = () => {
    threadId.current = crypto.randomUUID()
    confirmed.current = false
    setSyncFailed(false)
  }

  /** Drops the unsaved turns and shows what the server holds for this lesson. */
  const reloadSaved = () => {
    rotate()
    setReady(false)
    setReloads((count) => count + 1)
  }

  return {
    resetConversation,
    resetFailed,
    continueFrom,
    deleteHistory,
    hasEarlier,
    loadEarlier,
    syncFailed,
    saveAsNew,
    reloadSaved,
  }
}
