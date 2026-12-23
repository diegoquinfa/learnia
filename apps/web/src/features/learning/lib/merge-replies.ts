import type { UIMessage } from '@tanstack/ai-react'

/** A tool call splits one reply into several assistant messages; show them as one. */
export function mergeReplies<Message extends Pick<UIMessage, 'id' | 'role' | 'parts'>>(
  messages: readonly Message[],
): Message[] {
  const merged: Message[] = []
  for (const message of messages) {
    const previous = merged.at(-1)
    if (previous?.role === 'assistant' && message.role === 'assistant') {
      merged[merged.length - 1] = { ...previous, parts: [...previous.parts, ...message.parts] }
    } else merged.push(message)
  }
  return merged
}
