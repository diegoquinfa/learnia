import { m } from '@learnia/i18n/messages'
import { useChat } from '@tanstack/ai-react'
import { useState } from 'react'
import { postAiChat } from '#/shared/ai'
import { errorMessage } from '#/shared/api/client'
import { draftText } from '../lib/ai-draft'

/**
 * One independent author-mode answer at a time. Nothing here writes: the text is
 * a draft until the author saves it through the normal forms.
 */
export function useAiDraft(target: { courseId?: string; lessonId?: string } = {}) {
  const [conversationId] = useState(() => crypto.randomUUID())
  const chat = useChat({
    threadId: conversationId,
    fetcher: ({ messages, threadId }, { signal }) => {
      const content = messages
        .at(-1)
        ?.parts.map((part) => (part.type === 'text' ? part.content : ''))
        .join('')
      return postAiChat(
        {
          mode: 'author',
          threadId,
          ...target,
          messages: [{ role: 'user', content }],
        },
        signal,
      )
    },
  })

  const error = chat.error
  return {
    text: draftText(chat.messages),
    isLoading: chat.isLoading,
    error: error
      ? error instanceof TypeError || /^[A-Z_]+$/.test(error.message)
        ? errorMessage(error)
        : m.studio_ai_error()
      : undefined,
    generate: (prompt: string) => {
      chat.clear()
      void chat.sendMessage(prompt)
    },
    stop: chat.stop,
    clear: chat.clear,
  }
}
