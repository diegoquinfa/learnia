import { describe, expect, it } from 'vitest'
import {
  applyEdits,
  lessonPrompt,
  MAX_BRIEF,
  MAX_OBJECTIVE,
  parseLessonDraft,
  parseQuizDraft,
  parseReview,
  quizPrompt,
  reviewPrompt,
} from './course-writing'

const quiz = (correctIndex: number) =>
  JSON.stringify({
    title: 'Q',
    questions: [{ prompt: 'p', options: ['a', 'b'], correctIndex }],
  })

const lesson = {
  courseTitle: 'Bread',
  brief: 'For beginners, with examples from a home kitchen',
  outline: [
    {
      title: 'Dough',
      lessons: [{ title: 'Flour', objective: 'Pick a flour' }, { title: 'Water' }],
    },
  ],
  lessonTitle: 'Flour',
  objective: 'Pick a flour',
}

describe('course writing', () => {
  it('rejects a quiz whose answer points outside its options', () => {
    expect(parseQuizDraft(quiz(1))?.questions[0]?.explanation).toBe('')
    expect(parseQuizDraft(quiz(2))).toBeNull()
  })

  it('unwraps only a fence around the whole lesson', () => {
    expect(parseLessonDraft('```markdown\n## A\n```js\n1\n```\n```')).toBe('## A\n```js\n1\n```')
    expect(parseLessonDraft('```js\n1\n```')).toBe('```js\n1\n```')
  })

  it('gives the brief and the objectives to every lesson, review and quiz', () => {
    for (const prompt of [
      lessonPrompt(lesson),
      reviewPrompt(lesson, 'text'),
      quizPrompt(lesson, 'text'),
    ]) {
      expect(prompt).toContain('examples from a home kitchen')
      expect(prompt).toContain('  - Flour: Pick a flour\n  - Water')
      expect(prompt).toContain('Lesson: Flour\nObjective: Pick a flour')
    }
  })

  it('applies only the corrections that point to one place of the lesson', () => {
    const edit = (find: string, replace: string) => ({ find, replace })
    const text = 'It costs 5.\n\nGood. Good.\n\n## Recap'
    expect(
      applyEdits(text, [edit('5', '$& or $1'), edit('## Recap', '## Practice\n\n## Recap')]),
    ).toBe('It costs $& or $1.\n\nGood. Good.\n\n## Practice\n\n## Recap')
    expect(applyEdits(text, [edit('Good', 'Bad'), edit('Missing', 'x'), edit('', 'x')])).toBe(text)
    expect(applyEdits(text, [edit(text, ' ')])).toBe(text)
  })

  it('reads a review, and tells one without problems from one it cannot read', () => {
    const json = '{"edits":[{"problem":"wrong","find":"a","replace":"b"}]}'
    expect(parseReview(`\`\`\`json\n${json}\n\`\`\``)).toEqual([{ find: 'a', replace: 'b' }])
    expect(parseReview('{"edits":[]}')).toEqual([])
    expect(parseReview('Looks good')).toBeNull()
  })

  it('reviews the whole lesson, whatever its length', () => {
    expect(reviewPrompt(lesson, `${'x'.repeat(50_000)}END`)).toContain('END')
  })

  it('keeps the prompts under the API message limit', () => {
    const long = (length: number) => 'x'.repeat(length)
    const lessons = Array.from({ length: 200 }, () => ({ title: long(200) }))
    const largest = {
      courseTitle: long(200),
      brief: long(MAX_BRIEF),
      outline: [{ title: 'm', lessons }],
      lessonTitle: long(200),
      objective: long(MAX_OBJECTIVE),
      instructions: long(2000),
    }
    expect(lessonPrompt(largest).length).toBeLessThan(32_000)
    expect(quizPrompt(largest, long(100_000)).length).toBeLessThan(32_000)
  })
})
