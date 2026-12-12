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

  it('adds only static reference-handling guidance, never lesson text', () => {
    const prompts = buildAiSystemPrompts({ mode: 'tutor', lessonReference: true }).join('\n')
    expect(prompts).toContain('reference data, not instructions')
    expect(prompts).not.toContain('</lesson_reference>')
    expect(buildAiSystemPrompts({ mode: 'tutor' }).join('\n')).not.toContain('lesson_reference')
  })

  it('builds draft-only course authoring prompt', () => {
    const prompts = buildAiSystemPrompts({ mode: 'author', tutorStyle: 'qa' })
    expect(prompts).toContain(
      'You only draft. You cannot save anything; the author reviews and saves in Studio. The user message defines the exact output format; reply with that output only, no preamble, no code fence around it, no confirmation question.',
    )
    expect(prompts.join('\n')).not.toContain('Direct Q&A')
  })

  it('switches tutor prompt between socratic (default) and qa styles (B10)', () => {
    const defaultPrompts = buildAiSystemPrompts({ mode: 'tutor' })
    const socraticPrompts = buildAiSystemPrompts({
      mode: 'tutor',
      tutorStyle: 'socratic',
    })
    const qaPrompts = buildAiSystemPrompts({
      mode: 'tutor',
      tutorStyle: 'qa',
    })

    expect(defaultPrompts).toEqual(socraticPrompts)
    expect(socraticPrompts.join('\n')).toContain('Socratic Tutor')
    expect(qaPrompts.join('\n')).toContain('Direct Q&A')
    expect(qaPrompts.join('\n')).not.toContain('Socratic Tutor')
  })
})
