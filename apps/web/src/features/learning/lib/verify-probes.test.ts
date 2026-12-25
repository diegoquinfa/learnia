import { describe, expect, it } from 'vitest'
import { attemptsTable } from './attempts-table'
import { courseState } from './course-state'
import { lessonPosition, readingContext, type OutlineModule } from './outline'
import { quizStep } from './quiz-step'
import { studyDesk } from './study-desk'
import { syllabusModules } from './syllabus'

const outlineModules: OutlineModule[] = [
  {
    id: 'm1',
    title: 'One',
    lessons: [
      { id: 'a', title: 'A', quiz: { title: 'QA', questionCount: 3 } },
      { id: 'b', title: 'B', quiz: null },
    ],
  },
  { id: 'm2', title: 'Empty', lessons: [] },
  { id: 'm3', title: 'Three', lessons: [{ id: 'c', title: 'C', quiz: { title: 'QC', questionCount: 3 } }] },
]

const makeDeskCourse = (id: string, has: boolean) => ({
  id,
  next: has ? { kind: 'lesson' as const, lessonId: id, title: id } : null,
  totalLessons: 2,
})

describe('S1 studyDesk (verify probe)', () => {
  it('skips null-next, caps queue at 4, all-done hasLessons, empty', () => {
    const input = [
      makeDeskCourse('done', false),
      makeDeskCourse('main', true),
      ...Array.from({ length: 6 }, (_, i) => makeDeskCourse(`q${i}`, true)),
    ]
    const d = studyDesk(input)
    expect(d.main?.id).toBe('main')
    expect(d.queue.map((c) => c.id)).toEqual(['q0', 'q1', 'q2', 'q3'])
    expect(d.hasLessons).toBe(true)
    expect(studyDesk([])).toEqual({ main: null, queue: [], hasLessons: false })
    expect(studyDesk([makeDeskCourse('x', false)])).toMatchObject({
      main: null,
      queue: [],
      hasLessons: true,
    })
    expect(input.map((c) => c.id)).toEqual(['done', 'main', 'q0', 'q1', 'q2', 'q3', 'q4', 'q5']) // no mutation
  })
})

describe('S2 courseState boundaries (verify probe)', () => {
  it('courseState boundaries', () => {
    expect(courseState({ completedCount: 0, totalLessons: 0, lastActivityAt: null })).toBe(
      'notStarted',
    )
    expect(courseState({ completedCount: 5, totalLessons: 3, lastActivityAt: null })).toBe(
      'completed',
    )
    expect(courseState({ completedCount: 0, totalLessons: 3, lastActivityAt: '2026-01-01' })).toBe(
      'started',
    )
  })
})

describe('S3 syllabusModules numbering (verify probe)', () => {
  it('numbering resets, empty module, quiz current/done', () => {
    const s = syllabusModules(outlineModules, {
      completedLessonIds: ['a'],
      attemptedQuizLessonIds: ['a'],
      quizScores: [],
      next: { kind: 'quiz', lessonId: 'c', title: 'QC' },
    })
    expect(s[0]?.steps.map((x) => x.number)).toEqual(['1.1', null, '1.2'])
    expect(s[0]?.steps.map((x) => x.done)).toEqual([true, true, false])
    expect(s[1]).toMatchObject({ done: 0, total: 0, steps: [] })
    expect(s[2]?.steps[0]).toMatchObject({ number: '3.1' })
    expect(s[2]?.steps[1]).toMatchObject({ number: null, current: true, done: false })
  })
})

describe('S4 lessonPosition/readingContext (verify probe)', () => {
  it('empty and unknown', () => {
    expect(lessonPosition([], 'a')).toBeNull()
    expect(lessonPosition(outlineModules, 'zzz')).toBeNull()
    expect(lessonPosition(outlineModules, 'c')).toEqual({
      moduleTitle: 'Three',
      number: 3,
      total: 3,
    })
    const ctx = readingContext(outlineModules, { kind: 'quiz', lessonId: 'c' })
    expect(ctx.modules.map((m) => m.firstStep?.title ?? null)).toEqual(['A', null, 'C'])
    expect(ctx.modules[2]?.isCurrent).toBe(true)
    expect(ctx.steps.map((s) => s.title)).toEqual(['C', 'QC'])
  })
})

describe('S5 quizStep (verify probe)', () => {
  it('option 0 answered, out-of-range and empty safe', () => {
    const questions = [{ id: 'q1' }, { id: 'q2' }]
    expect(quizStep(questions, { q1: 0 }, 0)).toMatchObject({
      answered: 1,
      currentAnswered: true,
      canAdvance: true,
      isFirst: true,
      isLast: false,
    })
    expect(quizStep(questions, {}, 1)).toMatchObject({
      currentAnswered: false,
      canAdvance: false,
      isLast: true,
    })
    expect(quizStep([], {}, 0)).toMatchObject({
      answered: 0,
      currentAnswered: false,
      canAdvance: false,
    })
    expect(quizStep(questions, { q1: 1 }, 9)).toMatchObject({
      currentAnswered: false,
      canAdvance: false,
      isLast: true,
    })
  })
})

describe('S6 attemptsTable (verify probe)', () => {
  it('empty-results kept as missing-cells, null dropped, input not mutated, oldest first', () => {
    const input = [
      {
        id: 'n',
        score: 1,
        maxScore: 1,
        results: [{ questionId: 'q1', prompt: 'P', correct: true }],
      },
      { id: 'mid', score: 0, maxScore: 0, results: [] },
      { id: 'o', score: 0, maxScore: 1, results: null },
    ]
    const t = attemptsTable(input)
    expect(t.attempts.map((a) => a.id)).toEqual(['mid', 'n'])
    expect(t.questions[0]?.cells).toEqual(['missing', 'correct'])
    expect(input.map((a) => a.id)).toEqual(['n', 'mid', 'o'])
    expect(attemptsTable([{ id: 'a', score: 0, maxScore: 0, results: [] }]).latestResults).toEqual(
      [],
    )
  })
})
