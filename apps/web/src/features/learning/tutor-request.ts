import type { UIMessage } from '@tanstack/ai-react'

// Limits of the /api/ai/chat body.
const MAX_MESSAGES = 100
export const MAX_MESSAGE_LENGTH = 32_000

export function messageText(message: Pick<UIMessage, 'parts'>): string {
  return message.parts
    .flatMap((part) => (part.type === 'text' ? [part.content] : []))
    .join('\n\n')
}

/** /api/ai/chat takes plain text turns, not UI messages with parts. */
export function toChatMessages(messages: ReadonlyArray<Pick<UIMessage, 'role' | 'parts'>>) {
  const turns = messages
    .map((message) => ({
      role: message.role,
      content: messageText(message).slice(0, MAX_MESSAGE_LENGTH),
    }))
    .filter(({ role, content }) => role !== 'system' && content.trim() !== '')
    .slice(-MAX_MESSAGES)
  // Some providers reject a conversation that opens with the assistant.
  return turns.slice(turns.findIndex(({ role }) => role === 'user'))
}

export type TutorStyle = 'socratic' | 'qa'

export async function requestTutor(
  input: {
    messages: ReadonlyArray<Pick<UIMessage, 'role' | 'parts'>>
    courseId: string
    lessonId: string
    tutorStyle: TutorStyle
  },
  signal: AbortSignal,
): Promise<Response> {
  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal,
    body: JSON.stringify({
      messages: toChatMessages(input.messages),
      mode: 'tutor',
      courseId: input.courseId,
      lessonId: input.lessonId,
      tutorStyle: input.tutorStyle,
    }),
  })
  if (response.ok) return response
  const payload = (await response.json().catch(() => null)) as {
    error?: { code?: string }
  } | null
  // useChat rebuilds errors from `message` alone, so that is where the code goes.
  throw new Error(payload?.error?.code)
}
