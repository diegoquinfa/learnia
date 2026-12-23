import { describe, expect, it } from 'vitest'
import { LESSON_PROJECTION_VERSION, projectLesson, tutorFocusSchema } from './index'

const texts = (markdown: string) =>
  projectLesson(markdown).sections.map(({ heading, blocks }) => ({
    heading,
    blocks: blocks.map(({ text }) => text),
  }))

describe('projectLesson', () => {
  it('groups blocks under the nearest heading, with section 0 for the introduction', () => {
    expect(texts('Intro.\n\n## Forms\n\nOne.\n\nTwo.\n\n### Forms\n\nAgain.')).toEqual([
      { heading: null, blocks: ['Intro.'] },
      { heading: 'Forms', blocks: ['One.', 'Two.'] },
      { heading: 'Forms', blocks: ['Again.'] },
    ])
    expect(texts('## Only heading')).toEqual([
      { heading: null, blocks: [] },
      { heading: 'Only heading', blocks: [] },
    ])
  })

  it('keeps visible inline text and drops markers and link destinations', () => {
    const [intro] = texts(
      '*She* **is** _a_ ~~very~~ [doctor](https://example.com/x "T") `is` &amp; www.learnia.dev\nnext  \nline',
    )
    expect(intro?.blocks).toEqual(['She is a very doctor is & www.learnia.dev\nnext\nline'])
    // Headings use the same visible text.
    expect(texts('## *The* [verb](/x) `be`')[1]?.heading).toBe('The verb be')
  })

  it('keeps accents and emoji as UTF-16 code units of the source', () => {
    const nfd = 'é'
    const [intro] = projectLesson(`Está ${nfd} 👩🏽‍🏫 ok`).sections
    expect(intro?.blocks[0]?.text).toBe(`Está ${nfd} 👩🏽‍🏫 ok`)
    expect(intro?.blocks[0]?.text?.length).toBe(18)
  })

  it('marks blocks that cannot be mapped unambiguously as not selectable', () => {
    const markdown = [
      'Plain.',
      '- item',
      '```ts\nconst a = 1\n```',
      '| a |\n| - |\n| b |',
      'Has ![alt](/i.png) image.',
      'Has <b>html</b>.',
      'Has [ref][r].',
      '[r]: https://example.com',
    ].join('\n\n')
    const [intro] = projectLesson(markdown).sections
    expect(intro?.blocks.map(({ text }) => text)).toEqual([
      'Plain.',
      null,
      null,
      null,
      null,
      null,
      null,
    ])
    // Each block keeps its source Markdown for the evidence.
    expect(intro?.blocks[2]?.markdown).toBe('```ts\nconst a = 1\n```')
  })

  it('fingerprints the source and the projection version', () => {
    const a = projectLesson('She is a doctor.')
    expect(a.revision).toBe(projectLesson('She is a doctor.').revision)
    expect(a.revision).toMatch(new RegExp(`^v${LESSON_PROJECTION_VERSION}-[0-9a-f]+$`))
    expect(projectLesson('She is a doctor!').revision).not.toBe(a.revision)
  })
})

describe('tutorFocusSchema', () => {
  const revision = 'v1-abc'

  it('accepts selection, section and viewport focus', () => {
    for (const focus of [
      { kind: 'selection', revision, section: 1, block: 0, start: 0, end: 15 },
      { kind: 'section', revision, section: 0 },
      { kind: 'viewport', revision, section: 2 },
    ]) {
      expect(tutorFocusSchema.safeParse(focus).success).toBe(true)
    }
  })

  it('rejects malformed ranges and incompatible combinations', () => {
    for (const focus of [
      { kind: 'selection', revision, section: 1, block: 0, start: 4, end: 4 },
      { kind: 'selection', revision, section: 1, block: 0, start: 5, end: 2 },
      { kind: 'selection', revision, section: 1, start: 0, end: 2 },
      { kind: 'selection', revision, section: -1, block: 0, start: 0, end: 2 },
      { kind: 'selection', revision, section: 0, block: 0.5, start: 0, end: 2 },
      { kind: 'section', revision, section: 0, block: 0 },
      { kind: 'viewport', revision, section: 0, start: 0, end: 1 },
      { kind: 'section', revision: '', section: 0 },
      { kind: 'paragraph', revision, section: 0 },
    ]) {
      expect(tutorFocusSchema.safeParse(focus).success).toBe(false)
    }
  })
})
