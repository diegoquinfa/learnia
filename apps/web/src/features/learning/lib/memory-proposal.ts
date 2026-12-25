import type { UIMessage } from '@tanstack/ai-react'
import { z } from 'zod'

const proposalSchema = z.object({
  reason: z.literal('confirmation_required'),
  proposal: z.object({ topic: z.string(), content: z.string() }),
})

export type MemoryProposal = { id: string; topic: string; content: string }

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** Memories the tutor proposed in this reply and the learner has to confirm. */
export function memoryProposals(parts: UIMessage['parts']): MemoryProposal[] {
  const calls = new Set(
    parts.flatMap((part) =>
      part.type === 'tool-call' && part.name === 'save_learner_memory' ? [part.id] : [],
    ),
  )
  return parts.flatMap((part) => {
    if (part.type !== 'tool-result' || !calls.has(part.toolCallId)) return []
    if (typeof part.content !== 'string') return []
    const parsed = proposalSchema.safeParse(parseJson(part.content))
    return parsed.success ? [{ id: part.toolCallId, ...parsed.data.proposal }] : []
  })
}
