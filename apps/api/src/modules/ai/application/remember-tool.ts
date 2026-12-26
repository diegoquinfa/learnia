import type { D1Binding } from '@learnia/db'
import { evaluateMemoryCandidate } from '@learnia/domain'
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

/**
 * What the tutor may say while memory is off. The chat always shows its card for a request, but
 * only once for facts said in passing, so the button is named only when it is certainly there.
 */
const memoryOffReply = (explicit: boolean) =>
  explicit
    ? 'Say in one short sentence that it was not saved because memory is off, and that the button shown in this reply turns it on and saves it.'
    : 'Do not mention memory, saving or any button.'

// Unknown keys (a scope, a course) are dropped: the tool only ever writes learner-scope memory.
const rememberInputSchema = z.object({
  topic: z.enum(REMEMBER_TOPICS),
  content: z.string().trim().min(1).max(400),
  explicit: z.boolean(),
})

/** Hashed, so long or colon-bearing parts never collide inside the 256-character key. */
async function eventKey(...parts: string[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(parts))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return `tutor:${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

/**
 * The in-app tutor's only write: the learner's own memory, through the same service, settings
 * and sensitive-data policy as the memory panel. Refusals return a reason instead of throwing.
 * With memory or automatic capture off nothing is written: the model's `explicit` is not consent,
 * so the learner gets a proposal to confirm in the chat.
 */
export function createRememberTool(params: {
  binding: D1Binding
  actor: MemoryActor
  threadId: string
  /** Identifies the learner turn: the same on a retry, different on a later one. */
  turnKey: string
}) {
  return toolDefinition({
    name: 'save_learner_memory',
    description:
      "Save one fact to the learner's memory across conversations: their name, a learning preference, or a short note.",
    inputSchema: rememberInputSchema,
  }).server(async (rawInput) => {
    const parsed = rememberInputSchema.safeParse(rawInput)
    if (!parsed.success) return { saved: false, reason: 'invalid_memory' }
    const { topic, content, explicit } = parsed.data
    const memory = createMemoryService(params.binding)
    const candidate = {
      scope: 'learner',
      kind: topic === NOTE_TOPIC ? 'observation' : 'preference',
      topicKey: topic,
      content,
    } as const
    try {
      const settings = await memory.getSettings(params.actor)
      if (!settings.memoryEnabled || !settings.automaticCaptureEnabled) {
        // Only the content is judged here: a proposal must be savable once the learner accepts it.
        const decision = evaluateMemoryCandidate({
          ...candidate,
          userId: params.actor.id,
          captureMode: 'confirmed',
        })
        if (decision.action === 'reject') return { saved: false, reason: decision.reason }
        const proposal = { topic, content }
        return settings.memoryEnabled
          ? { saved: false, reason: 'confirmation_required', proposal }
          : {
              saved: false,
              reason: 'memory_disabled',
              explicit,
              proposal,
              reply: memoryOffReply(explicit),
            }
      }
      const { record } = await memory.remember(params.actor, {
        ...candidate,
        captureMode: explicit ? 'confirmed' : 'automatic',
        // A retried turn saves once.
        sourceEventId: await eventKey(params.threadId, params.turnKey, topic, content),
      })
      return { saved: true, topic: record.topicKey, content: record.content }
    } catch (error) {
      const reason = (error as { params?: { reason?: unknown } } | null)?.params?.reason
      return { saved: false, reason: typeof reason === 'string' ? reason : 'not_saved' }
    }
  })
}
