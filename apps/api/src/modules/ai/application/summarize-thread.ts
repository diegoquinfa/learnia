import { chat } from '@tanstack/ai'
import type {
  TutorThreadRepository,
  TutorThreadRow,
} from '../../memory/infrastructure/tutor-thread.repository'
import type { ApiBindings } from '../../../shared/types'
import { extractUsageFromChunks } from '../domain/ai-usage.policy'
import {
  parseSummary,
  serializeSummary,
  SUMMARIZER_PROMPT,
  summarizerTurns,
  summaryDue,
} from '../domain/tutor-window.policy'
import { createAiTextAdapter } from '../infrastructure/ai-adapter.factory'
import { AiUsageRepository } from '../infrastructure/ai-usage.repository'
import { resolveAiProviderConfig } from './resolve-ai-provider'

/**
 * Folds the messages that left the tutor window into the thread's summary, building on the
 * previous one. A no-op until enough messages sit outside the summary, or without AI configured.
 */
export async function refreshThreadSummary(
  env: ApiBindings,
  userId: string,
  repo: TutorThreadRepository,
  thread: TutorThreadRow,
): Promise<void> {
  const summary = parseSummary(thread.summary)
  const due = summaryDue(summary, await repo.nextPosition(thread.id))
  if (!due) return
  const resolved = await resolveAiProviderConfig(env, userId)
  if (!resolved) return
  const messages = await repo.listRange(thread.id, due.from, due.to)
  const { text, chunks } = await chat({
    adapter: createAiTextAdapter(resolved),
    threadId: `${thread.id}:summary`,
    systemPrompts: [SUMMARIZER_PROMPT],
    messages: summarizerTurns(summary?.text ?? null, messages),
    stream: false,
  })
  if (env.DB) {
    await new AiUsageRepository(env.DB)
      .recordUsage({
        userId,
        keySource: resolved.source,
        provider: resolved.provider,
        model: resolved.model,
        feature: 'summary',
        courseId: thread.courseId,
        lessonId: thread.lessonId,
        usage: extractUsageFromChunks(chunks),
      })
      .catch(() => {})
  }
  if (!text.trim()) return
  await repo.setSummary(thread.id, serializeSummary({ text, through: due.to }), thread.summary)
}
