import {
  TUTOR_FOCUS_HEADER,
  tutorFocusSchema,
  type TutorActivityMode,
  type TutorFocus,
} from '@learnia/domain'
import type { UIMessage } from '@tanstack/ai-react'
import { postAiChat, type TutorStyle } from '#/shared/ai'

export type { TutorStyle }
export type { TutorActivityMode }

// Limits of the /api/ai/chat body.
const MAX_MESSAGES = 100
export const MAX_MESSAGE_LENGTH = 32_000

export function messageText(message: Pick<UIMessage, 'parts'>): string {
  return message.parts.flatMap((part) => (part.type === 'text' ? [part.content] : [])).join('\n\n')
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

/** Chat body with the optional activity mode the tutor endpoint accepts. */
type AiChatBody = Parameters<typeof postAiChat>[0] & { activityMode?: TutorActivityMode }

export function requestTutor(
  input: {
    messages: ReadonlyArray<Pick<UIMessage, 'role' | 'parts'>>
    threadId: string
    courseId: string
    lessonId: string
    tutorStyle: TutorStyle
    activityMode?: TutorActivityMode
    focus?: TutorFocus
  },
  signal: AbortSignal,
): Promise<Response> {
  const body: AiChatBody = {
    messages: toChatMessages(input.messages),
    mode: 'tutor' as const,
    threadId: input.threadId,
    courseId: input.courseId,
    lessonId: input.lessonId,
    tutorStyle: input.tutorStyle,
    activityMode: input.activityMode,
    focus: input.focus,
  }
  return postAiChat(body, signal)
}

/** The focus the server verified for a turn, from its response header; null if absent or invalid. */
export function tutorSource(response: Response): TutorFocus | null {
  const header = response.headers.get(TUTOR_FOCUS_HEADER)
  if (!header) return null
  try {
    return tutorFocusSchema.safeParse(JSON.parse(header)).data ?? null
  } catch {
    return null
  }
}
