import { describe, expect, it, vi } from 'vitest'
import {
  draftText,
  parseLessonDraft,
  parseOutlineDraft,
  parseQuizDraft,
  quizPrompt,
} from './ai-draft'
import {
  correctIndexAfterRemoval,
  coursePermissions,
  inviteStatus,
  moveItem,
  moveLesson,
  nextPosition,
} from './rules'
import { saveOutline } from './save-outline'

const at = (...positions: number[]) =>
  positions.map((position, i) => ({ id: 'abc'[i]!, position }))

const quiz = (correctIndex: number) =>
  JSON.stringify({
    title: 'Q',
    questions: [{ prompt: 'p', options: ['a', 'b'], correctIndex }],
  })

describe('ordering', () => {
  it('swaps neighbours and renumbers ties', () => {
    expect(moveItem(at(0, 0, 0), 'c', -1)).toEqual([
      { id: 'a', position: 0 },
      { id: 'c', position: 1 },
      { id: 'b', position: 2 },
    ])
  })

  it('returns the same array at the edges or for unknown ids', () => {
    const items = at(0, 1)
    expect(moveItem(items, 'a', -1)).toBe(items)
    expect(moveItem(items, 'b', 1)).toBe(items)
    expect(moveItem(items, 'z', 1)).toBe(items)
  })

  it('moves lessons inside a module, across modules and into empty ones', () => {
    const modules = [
      { id: 'm1', position: 0, lessons: at(0, 1) },
      { id: 'm2', position: 1, lessons: [{ id: 'x', position: 0 }] },
      { id: 'm3', position: 2, lessons: [] },
    ]
    const ids = (id: string, step: -1 | 1) =>
      moveLesson(modules, id, step).map((mod) => mod.lessons.map((l) => l.id).join(''))
    expect(ids('a', 1)).toEqual(['ba', 'x', ''])
    expect(ids('b', 1)).toEqual(['a', 'bx', ''])
    expect(ids('x', -1)).toEqual(['abx', '', ''])
    expect(ids('x', 1)).toEqual(['ab', '', 'x'])
    expect(moveLesson(modules, 'a', -1)).toBe(modules)
  })

  it('appends after the highest position, not the count', () => {
    expect(nextPosition([])).toBe(0)
    expect(nextPosition(at(0, 7))).toBe(8)
  })
})

describe('permissions and invites', () => {
  it('lets a learner who is an editor edit but not manage members', () => {
    expect(coursePermissions('learner', 'editor')).toEqual({
      canEdit: true,
      canManageMembers: false,
      canDelete: false,
    })
    expect(coursePermissions('creator', 'student').canEdit).toBe(false)
    expect(coursePermissions('super_admin', null).canDelete).toBe(true)
  })

  it('derives the invite status', () => {
    const now = new Date('2026-01-02T00:00:00Z')
    const invite = {
      revokedAt: null,
      usesCount: 0,
      maxUses: 1,
      expiresAt: '2026-01-03T00:00:00Z',
    }
    expect(inviteStatus(invite, now)).toBe('active')
    expect(inviteStatus({ ...invite, usesCount: 1 }, now)).toBe('used')
    expect(inviteStatus({ ...invite, expiresAt: now.toISOString() }, now)).toBe('expired')
    expect(inviteStatus({ ...invite, usesCount: 1, revokedAt: 'x' }, now)).toBe('revoked')
  })

  it('keeps the correct answer when another option is removed', () => {
    expect(correctIndexAfterRemoval(2, 0)).toBe(1)
    expect(correctIndexAfterRemoval(0, 2)).toBe(0)
    expect(correctIndexAfterRemoval(1, 1)).toBe(-1)
  })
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

  it('rejects a quiz whose answer points outside its options', () => {
    expect(parseQuizDraft(quiz(1))?.questions[0]?.explanation).toBe('')
    expect(parseQuizDraft(quiz(2))).toBeNull()
  })

  it('unwraps only a fence around the whole lesson', () => {
    expect(parseLessonDraft('```markdown\n## A\n```js\n1\n```\n```')).toBe(
      '## A\n```js\n1\n```',
    )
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
    expect(await saveOutline(client, outline)).toBe('id0')
    expect(post.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      '/courses',
      '/courses/id0/modules',
      '/courses/id0/modules/id1/lessons',
      '/courses/id0/modules/id1/lessons',
    ])
    expect(post).toHaveBeenLastCalledWith(expect.anything(), { title: 'B', position: 1 })
  })

  it('deletes the half-made course when a step fails', async () => {
    const failure = new Error('INTERNAL_ERROR')
    const post = vi
      .fn()
      .mockResolvedValueOnce({ id: 'c' })
      .mockRejectedValueOnce(failure)
    const remove = vi.fn().mockRejectedValue(new Error('offline'))
    await expect(
      saveOutline({ post, delete: remove } as never, outline),
    ).rejects.toBe(failure)
    expect(remove).toHaveBeenCalledWith('/courses/c')
  })
})
