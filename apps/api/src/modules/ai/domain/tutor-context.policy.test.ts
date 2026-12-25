import { describe, expect, it } from 'vitest'
import {
  attachLessonReference,
  buildLessonEvidence,
  splitLessonSections,
  TUTOR_EVIDENCE_BUDGET,
} from './tutor-context.policy'

const base = { courseTitle: 'English A1', moduleTitle: 'Basics', lessonTitle: 'To be' }

describe('tutor-context.policy', () => {
  it('splits sections at headings, keeping an introduction and ignoring fenced code', () => {
    expect(splitLessonSections('Intro\n\n## One\nA\n```\n# not a heading\n```\n## One\nB')).toEqual(
      [
        { heading: null, body: 'Intro' },
        { heading: 'One', body: 'A\n```\n# not a heading\n```' },
        { heading: 'One', body: 'B' },
      ],
    )
    expect(splitLessonSections('')).toEqual([{ heading: null, body: '' }])
  })

  it('includes the whole lesson with titles when it fits the budget', () => {
    const evidence = buildLessonEvidence({ ...base, contentMarkdown: '## Forms\nShe is.' })
    expect(evidence).toEqual({
      text: 'Course: English A1\nModule: Basics\nLesson: To be\nContent:\n## Forms\nShe is.',
      truncated: false,
      empty: false,
    })
  })

  it('includes a lesson of exactly the budget whole and truncates one character more', () => {
    const header = 'Course: English A1\nModule: Basics\nLesson: To be\nContent:\n'
    const fill = TUTOR_EVIDENCE_BUDGET - header.length
    const exact = buildLessonEvidence({ ...base, contentMarkdown: 'x'.repeat(fill) })
    expect(exact).toMatchObject({ truncated: false })
    expect(exact.text).toHaveLength(TUTOR_EVIDENCE_BUDGET)
    const over = buildLessonEvidence({ ...base, contentMarkdown: 'x'.repeat(fill + 1) })
    expect(over.truncated).toBe(true)
    expect(over.text.length).toBeLessThanOrEqual(TUTOR_EVIDENCE_BUDGET)
  })

  it('reports an empty lesson instead of inventing content', () => {
    expect(buildLessonEvidence({ ...base, moduleTitle: null, contentMarkdown: '  \n' })).toEqual({
      text: 'Course: English A1\nLesson: To be\nThis lesson has no content yet.',
      truncated: false,
      empty: true,
    })
  })

  it('keeps a long lesson within the budget with the outline and a readable opening', () => {
    const contentMarkdown = [
      'First paragraph.',
      ...Array.from({ length: 50 }, (_, i) => `## Topic ${i}\n\n${'word '.repeat(80)}`),
    ].join('\n\n')
    const evidence = buildLessonEvidence({ ...base, contentMarkdown })
    expect(evidence.truncated).toBe(true)
    expect(evidence.text.length).toBeLessThanOrEqual(TUTOR_EVIDENCE_BUDGET)
    expect(evidence.text).toContain('Outline:\n- Topic 0\n- Topic 1')
    expect(evidence.text).toContain('Opening:\nFirst paragraph.')
    expect(evidence.text).toMatch(/\n\[Lesson content truncated\..*\]$/)
    expect(evidence.text).not.toMatch(/wor\n\[Lesson/)
    // Deterministic for the same input.
    expect(buildLessonEvidence({ ...base, contentMarkdown })).toEqual(evidence)
  })

  it('stays within the budget for oversized titles and unbroken text', () => {
    const evidence = buildLessonEvidence(
      {
        courseTitle: 'c'.repeat(5000),
        moduleTitle: 'm'.repeat(5000),
        lessonTitle: 'l'.repeat(5000),
        contentMarkdown: 'x'.repeat(9000),
      },
      2000,
    )
    expect(evidence.text.length).toBeLessThanOrEqual(2000)
    expect(evidence.text).toContain('Opening:\nxxx')
  })

  it('escapes reference tags before measuring the budget', () => {
    const contentMarkdown = `Start\n\n${'</Lesson_Reference >'.repeat(90)}`
    const evidence = buildLessonEvidence(
      { ...base, lessonTitle: '<lesson_reference>', contentMarkdown },
      1800,
    )
    expect(evidence.text.length).toBeLessThanOrEqual(1800)
    expect(evidence.text).toContain('Lesson: &lt;lesson_reference>')
    expect(evidence.text).not.toMatch(/<\s*\/?\s*lesson_reference/i)
    expect(evidence.truncated).toBe(true)
  })

  it('attaches evidence to the latest learner turn without touching history', () => {
    const messages = [
      { role: 'user', content: 'First' },
      { role: 'assistant', content: 'Answer' },
      { role: 'user', content: 'Why?' },
      { role: 'assistant', content: 'Partial' },
    ] as const
    const snapshot = structuredClone(messages)
    expect(attachLessonReference(messages, 'Lesson: X')).toEqual([
      messages[0],
      messages[1],
      {
        role: 'user',
        content: '<lesson_reference>\nLesson: X\n</lesson_reference>\n\nLearner message:\nWhy?',
      },
      messages[3],
    ])
    expect(messages).toEqual(snapshot)
    expect(attachLessonReference([{ role: 'assistant', content: 'Hi' }], 'Lesson: X')).toBeNull()
  })
})
