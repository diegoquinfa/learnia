import { m } from '@learnia/i18n/messages'
import { useChat } from '@tanstack/ai-react'
import { useId } from 'react'
import { errorMessage } from '#/shared/api/client'
import { draftText } from './ai-draft'

/**
 * One independent author-mode answer at a time. Nothing here writes: the text is
 * a draft until the author saves it through the normal forms.
 */
export function useAiDraft(target: { courseId?: string; lessonId?: string } = {}) {
  const threadId = useId()
  const chat = useChat({
    threadId,
    // Top-level body, as the API reads it; the stock adapters nest it in `forwardedProps`.
    fetcher: async ({ messages }, { signal }) => {
      const content = messages
        .at(-1)
        ?.parts.map((part) => (part.type === 'text' ? part.content : ''))
        .join('')
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mode: 'author',
          ...target,
          messages: [{ role: 'user', content }],
        }),
        signal,
      })
      if (response.ok) return response
      const payload = (await response.json().catch(() => null)) as {
        error?: { code?: string }
      } | null
      // `errorMessage` translates a code carried in `message`.
      throw new Error(payload?.error?.code ?? 'VALIDATION_ERROR')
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
