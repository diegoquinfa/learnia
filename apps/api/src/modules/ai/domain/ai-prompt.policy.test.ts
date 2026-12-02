import { describe, expect, it } from 'vitest'
import { buildAiSystemPrompts } from './ai-prompt.policy'

describe('ai-prompt.policy', () => {
  it('builds Socratic tutor prompt with active course/lesson context', () => {
    const prompts = buildAiSystemPrompts({
      mode: 'tutor',
      courseId: 'c-1',
      lessonId: 'l-2',
    })

    expect(prompts.join('\n')).toContain('Socratic Tutor')
    expect(prompts.join('\n')).toContain('Active courseId: c-1')
    expect(prompts.join('\n')).toContain('Active lessonId: l-2')
  })

  it('builds draft-only course authoring prompt', () => {
    const prompts = buildAiSystemPrompts({ mode: 'author' })
    expect(prompts).toContain(
      'You only draft. You cannot save anything; the author reviews and saves in Studio. The user message defines the exact output format; reply with that output only, no preamble, no code fence around it, no confirmation question.',
    )
  })
})
