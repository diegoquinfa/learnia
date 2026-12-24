import { describe, expect, it, vi } from 'vitest'
import {
  draftText,
  outlinePrompt,
  parseOutlineDraft,
  refinePrompt,
  streamedModules,
} from './ai-draft'
import { briefText, EMPTY_BRIEF } from './brief'
import { courseFormSchema, withoutBlanks } from './outline-schema'
import { saveOutline } from './save-outline'

describe('AI drafts', () => {
  const outline = {
    title: 'HTTP',
    description: 'Basics',
    modules: [
      {
        title: 'One',
        lessons: [
          { title: 'A', objective: 'Do A' },
          { title: 'B', objective: '' },
        ],
      },
    ],
  }

  it('keeps an outline whose objectives are missing or too long', () => {
    const lessons = [{ title: 'A' }, { title: 'B', objective: 'x'.repeat(900) }]
    const draft = parseOutlineDraft(
      JSON.stringify({ title: 'x', modules: [{ title: 'm', lessons }] }),
    )
    expect(draft?.modules[0]?.lessons.map((lesson) => lesson.objective.length)).toEqual([0, 500])
  })

  it('reads an outline inside a fence and rejects cut or empty ones', () => {
    const json = JSON.stringify(outline)
    expect(parseOutlineDraft(`Here it is:\n\`\`\`json\n${json}\n\`\`\``)).toEqual(outline)
    expect(parseOutlineDraft(json.slice(0, -5))).toBeNull()
    expect(parseOutlineDraft('{"title":"x","modules":[]}')).toBeNull()
    expect(parseOutlineDraft('no json')).toBeNull()
  })

  it('shows the modules of an outline while it is being written', () => {
    const json = JSON.stringify(outline)
    expect(streamedModules('Here it is: ')).toEqual([])
    expect(streamedModules(json.slice(0, json.indexOf('"A"') + 3))).toEqual([
      { title: 'One', lessons: [{ title: 'A', objective: '' }] },
    ])
    expect(streamedModules(json)).toEqual(outline.modules)
  })

  it('drops the lessons left blank but not a module without a title', () => {
    const course = (title: string) => ({
      ...outline,
      coverColor: 'moss',
      modules: [
        {
          title,
          lessons: [
            { title: ' A ', objective: 'Do' },
            { title: '  ', objective: '' },
          ],
        },
      ],
    })
    expect(withoutBlanks(courseFormSchema.parse(course('One'))).modules).toEqual([
      { title: 'One', lessons: [{ title: 'A', objective: 'Do' }] },
    ])
    expect(courseFormSchema.safeParse(course(' ')).success).toBe(false)
    const cleared = {
      ...course('One'),
      modules: [{ title: 'One', lessons: [{ title: '', objective: 'Do' }] }],
    }
    expect(withoutBlanks(courseFormSchema.parse(cleared)).modules[0]?.lessons).toEqual([])
  })

  it('keeps only the text after the last tool call of an assistant message', () => {
    const parts = [
      { type: 'text', content: 'Let me look' },
      { type: 'tool-call' },
      { type: 'tool-result', content: 'raw' },
      { type: 'text', content: 'answer' },
    ]
    expect(draftText([{ role: 'assistant', parts }])).toBe('answer')
    expect(draftText([{ role: 'user', parts }])).toBe('')
  })

  it('asks for the size, level and goal of the brief', () => {
    const brief = briefText({ ...EMPTY_BRIEF, topic: ' Bread ', goal: 'Bake', level: 'beginner' })
    expect(brief.split('\n')).toHaveLength(3)
    expect(brief).toMatch(/^Bread\n.*Bake\n/)
    const prompt = outlinePrompt(brief, 'short')
    expect(prompt).toContain(brief)
    expect(prompt).toContain('2 or 3 modules')
    expect(briefText(EMPTY_BRIEF)).toBe('')
  })

  it('refines the outline on the page, objectives included', () => {
    const prompt = refinePrompt('', outline, 'More practice')
    expect(prompt).toContain(JSON.stringify(outline))
    expect(prompt).toContain('More practice')
  })

  it('saves a confirmed outline in order', async () => {
    let id = 0
    const post = vi.fn(async () => ({ id: `id${id++}` }))
    const client = { post, delete: vi.fn() } as never
    expect(await saveOutline(client, { ...outline, coverColor: 'moss' }, 'For beginners')).toBe(
      'id0',
    )
    expect(post.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      '/courses',
      '/courses/id0/modules',
      '/courses/id0/modules/id1/lessons',
      '/courses/id0/modules/id1/lessons',
    ])
    expect(post).toHaveBeenCalledWith(
      '/courses',
      expect.objectContaining({ title: 'HTTP', coverColor: 'moss', brief: 'For beginners' }),
    )
    expect(post).toHaveBeenLastCalledWith(expect.anything(), {
      title: 'B',
      objective: '',
      position: 1,
    })
  })

  it('deletes the half-made course when a step fails', async () => {
    const failure = new Error('INTERNAL_ERROR')
    const post = vi.fn().mockResolvedValueOnce({ id: 'c' }).mockRejectedValueOnce(failure)
    const remove = vi.fn().mockRejectedValue(new Error('offline'))
    await expect(
      saveOutline({ post, delete: remove } as never, { ...outline, coverColor: 'moss' }),
    ).rejects.toBe(failure)
    expect(remove).toHaveBeenCalledWith('/courses/c')
  })
})
