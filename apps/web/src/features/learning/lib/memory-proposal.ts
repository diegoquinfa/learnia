import type { UIMessage } from '@tanstack/ai-react'
import { z } from 'zod'

const proposalSchema = z.object({
  reason: z.enum(['confirmation_required', 'memory_disabled']),
  explicit: z.boolean().optional(),
  proposal: z.object({ topic: z.string(), content: z.string() }),
})

export type MemoryProposal = {
  id: string
  topic: string
  content: string
  /** Set when memory is off; `asked` when the learner asked the tutor to remember it. */
  off?: { asked: boolean }
}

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
    if (!parsed.success) return []
    const { reason, explicit, proposal } = parsed.data
    const off = reason === 'memory_disabled' ? { off: { asked: explicit === true } } : {}
    return [{ id: part.toolCallId, ...proposal, ...off }]
  })
}
