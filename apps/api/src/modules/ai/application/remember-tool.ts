import type { D1Binding } from '@learnia/db'
import { toolDefinition } from '@tanstack/ai'
import { z } from 'zod'
import { createMemoryService, type MemoryActor } from '../../memory/application/memory.service'

/** Topics the tutor may write; preferences replace the previous value of their topic. */
export const REMEMBER_TOPICS = [
  'profile/name',
  'learning/language',
  'learning/style',
  'learning/pace',
  'learning/method',
  'learning/examples',
  'learning/goal',
  'learning/note',
] as const

const NOTE_TOPIC = 'learning/note'

// Unknown keys (a scope, a course) are dropped: the tool only ever writes learner-scope memory.
const rememberInputSchema = z.object({
  topic: z.enum(REMEMBER_TOPICS),
  content: z.string().trim().min(1).max(400),
  explicit: z.boolean(),
})

/**
 * The in-app tutor's only write: the learner's own memory, through the same service, settings
 * and sensitive-data policy as the memory panel. Refusals return a reason instead of throwing.
 */
export function createRememberTool(params: {
  binding: D1Binding
  actor: MemoryActor
  threadId: string
}) {
  return toolDefinition({
    name: 'save_learner_memory',
    description:
      'Save something about the learner to their own memory so future conversations know it: their name (profile/name), how they like to learn (learning/*), or a short free note (learning/note). Set explicit to true only when the learner asked you to remember it. Never save lesson content, answers, secrets, health data or facts about other people.',
    inputSchema: rememberInputSchema,
  }).server(async (rawInput) => {
    const parsed = rememberInputSchema.safeParse(rawInput)
    if (!parsed.success) return { saved: false, reason: 'invalid_memory' }
    const { topic, content, explicit } = parsed.data
    try {
      const { record } = await createMemoryService(params.binding).remember(params.actor, {
        scope: 'learner',
        kind: topic === NOTE_TOPIC ? 'observation' : 'preference',
        topicKey: topic,
        content,
        captureMode: explicit ? 'confirmed' : 'automatic',
        // A retried turn saves once.
        sourceEventId: `tutor:${params.threadId}:${topic}:${content}`.slice(0, 256),
      })
      return { saved: true, topic: record.topicKey, content: record.content }
    } catch (error) {
      const reason = (error as { params?: { reason?: unknown } } | null)?.params?.reason
      return { saved: false, reason: typeof reason === 'string' ? reason : 'not_saved' }
    }
  })
}
