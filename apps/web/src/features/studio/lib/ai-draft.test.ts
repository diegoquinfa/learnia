import { describe, expect, it, vi } from 'vitest'
import {
  draftText,
  parseLessonDraft,
  parseOutlineDraft,
  parseQuizDraft,
  quizPrompt,
  streamedModules,
} from './ai-draft'
import { courseFormSchema, withoutBlanks } from './outline-schema'
import { saveOutline } from './save-outline'

const quiz = (correctIndex: number) =>
  JSON.stringify({
    title: 'Q',
    questions: [{ prompt: 'p', options: ['a', 'b'], correctIndex }],
  })

describe('AI drafts', () => {
  const outline = {
    title: 'HTTP',
    description: 'Basics',
    modules: [{ title: 'One', lessons: [{ title: 'A' }, { title: 'B' }] }],
  }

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
      { title: 'One', lessons: [{ title: 'A' }] },
    ])
    expect(streamedModules(json)).toEqual(outline.modules)
  })

  it('drops the lessons left blank but not a module without a title', () => {
    const course = (title: string) => ({
      ...outline,
      coverColor: 'moss',
      modules: [{ title, lessons: [{ title: ' A ' }, { title: '  ' }] }],
    })
    expect(withoutBlanks(courseFormSchema.parse(course('One'))).modules).toEqual([
      { title: 'One', lessons: [{ title: 'A' }] },
    ])
    expect(courseFormSchema.safeParse(course(' ')).success).toBe(false)
  })

  it('rejects a quiz whose answer points outside its options', () => {
    expect(parseQuizDraft(quiz(1))?.questions[0]?.explanation).toBe('')
    expect(parseQuizDraft(quiz(2))).toBeNull()
  })

  it('unwraps only a fence around the whole lesson', () => {
    expect(parseLessonDraft('```markdown\n## A\n```js\n1\n```\n```')).toBe('## A\n```js\n1\n```')
    expect(parseLessonDraft('```js\n1\n```')).toBe('```js\n1\n```')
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

  it('keeps the quiz prompt under the API message limit', () => {
    const lessons = Array.from({ length: 200 }, () => ({ title: 'x'.repeat(200) }))
    const prompt = quizPrompt(
      {
        courseTitle: 'x'.repeat(200),
        outline: [{ title: 'm', lessons }],
        lessonTitle: 'x'.repeat(200),
        instructions: 'x'.repeat(2000),
      },
      'x'.repeat(100_000),
    )
    expect(prompt.length).toBeLessThan(32_000)
  })

  it('saves a confirmed outline in order', async () => {
    let id = 0
    const post = vi.fn(async () => ({ id: `id${id++}` }))
    const client = { post, delete: vi.fn() } as never
    expect(await saveOutline(client, { ...outline, coverColor: 'moss' })).toBe('id0')
    expect(post.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      '/courses',
      '/courses/id0/modules',
      '/courses/id0/modules/id1/lessons',
      '/courses/id0/modules/id1/lessons',
    ])
    expect(post).toHaveBeenCalledWith(
      '/courses',
      expect.objectContaining({ title: 'HTTP', coverColor: 'moss' }),
    )
    expect(post).toHaveBeenLastCalledWith(expect.anything(), { title: 'B', position: 1 })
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
