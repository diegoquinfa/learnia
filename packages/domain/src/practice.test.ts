import { describe, expect, it } from 'vitest'
import {
  canShowHint,
  deriveReviewState,
  exerciseAnswerSchema,
  exerciseSchema,
  gradeExercise,
  gradeGapFill,
  gradeMultipleChoice,
  gradeTrueFalse,
  codeExerciseSchema,
  flashcardExerciseSchema,
  gapFillExerciseSchema,
  multipleChoiceExerciseSchema,
  normalizeExerciseInput,
  openResponseExerciseSchema,
  parseExercisePayload,
  practiceEvidenceSchema,
  trueFalseExerciseSchema,
  type PracticeEvidence,
} from './index'

const multipleChoice = multipleChoiceExerciseSchema.parse({
  id: 'mc1',
  type: 'multiple_choice',
  concept: 'third-person agreement',
  prompt: 'She ___ a doctor.',
  options: ['are', 'is'],
  correctIndex: 1,
})
const gapFill = gapFillExerciseSchema.parse({
  id: 'gap1',
  type: 'gap_fill',
  concept: 'third-person agreement',
  prompt: 'She ___ a goalkeeper.',
  acceptedAnswers: ['is'],
})
const trueFalse = trueFalseExerciseSchema.parse({
  id: 'tf1',
  type: 'true_false',
  concept: 'be verb',
  prompt: 'They is ready.',
  correctAnswer: false,
})
const flashcard = flashcardExerciseSchema.parse({
  id: 'fc1',
  type: 'flashcard',
  concept: 'be verb',
  front: 'She ___ a doctor.',
  back: 'is',
})
const openResponse = openResponseExerciseSchema.parse({
  id: 'or1',
  type: 'open_response',
  concept: 'be verb',
  prompt: 'Explain why "she is" is correct.',
})
const codeExercise = codeExerciseSchema.parse({
  id: 'code1',
  type: 'code_exercise',
  concept: 'functions',
  prompt: 'Write a function that returns the sum.',
  language: 'typescript',
  starterCode: 'function sum(a: number, b: number) {\n  // TODO\n}\n',
})

describe('exerciseSchema', () => {
  it('accepts all six exercise types', () => {
    for (const exercise of [
      multipleChoice,
      gapFill,
      trueFalse,
      flashcard,
      openResponse,
      codeExercise,
    ]) {
      expect(exerciseSchema.safeParse(exercise).success).toBe(true)
    }
  })

  it('rejects malformed exercises and unknown extra fields', () => {
    for (const exercise of [
      { ...multipleChoice, options: ['is'] },
      { ...multipleChoice, correctIndex: 2 },
      { ...multipleChoice, correctIndex: -1 },
      { ...gapFill, acceptedAnswers: [] },
      { ...trueFalse, correctAnswer: 'false' },
      { ...flashcard, back: '' },
      { ...codeExercise, language: '' },
      { ...openResponse, prompt: '' },
      { ...openResponse, type: 'essay' },
      { ...openResponse, unexpected: true },
    ] as unknown[]) {
      expect(exerciseSchema.safeParse(exercise).success).toBe(false)
    }
  })

  it('validates answers at runtime', () => {
    expect(exerciseAnswerSchema.safeParse({ type: 'true_false', value: true }).success).toBe(true)
    expect(
      exerciseAnswerSchema.safeParse({ type: 'multiple_choice', selectedIndex: -1 }).success,
    ).toBe(false)
    expect(exerciseAnswerSchema.safeParse({ type: 'open_response' }).success).toBe(false)
  })
})

describe('deterministic grading', () => {
  it('grades multiple choice against correctIndex', () => {
    expect(gradeMultipleChoice(multipleChoice, 1)).toEqual({ outcome: 'correct', scored: true })
    expect(gradeMultipleChoice(multipleChoice, 0)).toEqual({ outcome: 'incorrect', scored: true })
    expect(gradeExercise(multipleChoice, { type: 'multiple_choice', selectedIndex: 1 })).toEqual({
      outcome: 'correct',
      scored: true,
    })
  })

  it('grades gap fill trimmed and case-insensitively', () => {
    expect(gradeGapFill(gapFill, '  IS ')).toEqual({ outcome: 'correct', scored: true })
    expect(gradeGapFill(gapFill, 'are')).toEqual({ outcome: 'incorrect', scored: true })
    expect(gradeExercise(gapFill, { type: 'gap_fill', text: 'is' })).toEqual({
      outcome: 'correct',
      scored: true,
    })
  })

  it('grades true/false against correctAnswer', () => {
    expect(gradeTrueFalse(trueFalse, false)).toEqual({ outcome: 'correct', scored: true })
    expect(gradeTrueFalse(trueFalse, true)).toEqual({ outcome: 'incorrect', scored: true })
    expect(gradeExercise(trueFalse, { type: 'true_false', value: false })).toEqual({
      outcome: 'correct',
      scored: true,
    })
  })

  it('keeps open responses, code exercises and flashcards unverified and unscored', () => {
    expect(
      gradeExercise(openResponse, { type: 'open_response', text: 'Because she is singular.' }),
    ).toEqual({
      outcome: 'unverified',
      scored: false,
    })
    expect(gradeExercise(codeExercise, { type: 'code_exercise', code: 'return a + b' })).toEqual({
      outcome: 'unverified',
      scored: false,
    })
    expect(gradeExercise(flashcard, { type: 'flashcard', revealed: true })).toEqual({
      outcome: 'unverified',
      scored: false,
    })
  })

  it('rejects an answer whose type does not match the exercise', () => {
    expect(() => gradeExercise(gapFill, { type: 'true_false', value: true })).toThrow()
  })
})

describe('canShowHint', () => {
  it('allows hints in practice and review before submission', () => {
    expect(canShowHint('practice', false)).toBe(true)
    expect(canShowHint('practice', true)).toBe(true)
    expect(canShowHint('review', false)).toBe(true)
    expect(canShowHint('review', true)).toBe(true)
  })

  it('never allows hints before submission in assess, but allows them after', () => {
    expect(canShowHint('assess', false)).toBe(false)
    expect(canShowHint('assess', true)).toBe(true)
    expect(canShowHint('chat', false)).toBe(false)
  })
})

const evidence = (overrides: Partial<PracticeEvidence>): PracticeEvidence => ({
  id: 'ev1',
  userId: 'user1',
  courseId: 'course1',
  lessonId: 'lesson1',
  concept: 'third-person agreement',
  sourceEventId: 'event1',
  activityMode: 'practice',
  exerciseType: 'gap_fill',
  outcome: 'incorrect',
  hintUsed: false,
  scored: true,
  createdAt: 1_000,
  ...overrides,
})

describe('practiceEvidenceSchema', () => {
  it('accepts scored objective evidence and unscored unverified evidence', () => {
    expect(practiceEvidenceSchema.safeParse(evidence({})).success).toBe(true)
    expect(
      practiceEvidenceSchema.safeParse(
        evidence({ outcome: 'unverified', scored: false, exerciseType: 'open_response' }),
      ).success,
    ).toBe(true)
  })

  it('rejects scored unverified feedback', () => {
    expect(practiceEvidenceSchema.safeParse(evidence({ outcome: 'unverified' })).success).toBe(
      false,
    )
    expect(practiceEvidenceSchema.safeParse(evidence({ scored: false })).success).toBe(false)
  })
})

describe('deriveReviewState', () => {
  it('derives needs_review from the latest scored outcome', () => {
    expect(
      deriveReviewState([
        evidence({ id: 'a', sourceEventId: 'a', outcome: 'correct', createdAt: 1 }),
        evidence({ id: 'b', sourceEventId: 'b', outcome: 'incorrect', createdAt: 2 }),
      ]),
    ).toEqual([
      expect.objectContaining({
        concept: 'third-person agreement',
        state: 'needs_review',
        scoredAttempts: 2,
        correctAttempts: 1,
        incorrectAttempts: 1,
        lastOutcome: 'incorrect',
        updatedAt: 2,
      }),
    ])
  })

  it('marks a later unaided success mastered and an aided success in_progress', () => {
    expect(
      deriveReviewState([
        evidence({ outcome: 'incorrect', createdAt: 1 }),
        evidence({
          id: 'b',
          sourceEventId: 'b',
          outcome: 'correct',
          hintUsed: false,
          createdAt: 2,
        }),
      ])[0],
    ).toEqual(expect.objectContaining({ state: 'mastered', lastHintUsed: false }))
    expect(deriveReviewState([evidence({ outcome: 'correct', hintUsed: true })])[0]).toEqual(
      expect.objectContaining({ state: 'in_progress', lastHintUsed: true }),
    )
  })

  it('excludes unscored and unverified feedback entirely', () => {
    expect(
      deriveReviewState([
        evidence({ outcome: 'incorrect', createdAt: 1 }),
        // Invalid at the schema boundary; derivation must still ignore it.
        evidence({
          id: 'unverified',
          sourceEventId: 'unverified',
          outcome: 'unverified',
          scored: true,
          exerciseType: 'open_response',
          createdAt: 2,
        }),
        evidence({
          id: 'unscored',
          sourceEventId: 'unscored',
          outcome: 'correct',
          scored: false,
          createdAt: 3,
        }),
      ]),
    ).toEqual([expect.objectContaining({ state: 'needs_review', scoredAttempts: 1, updatedAt: 1 })])
    expect(
      deriveReviewState([
        evidence({ outcome: 'unverified', scored: false, exerciseType: 'code_exercise' }),
      ]),
    ).toEqual([])
  })

  it('groups by course, lesson and concept', () => {
    const states = deriveReviewState([
      evidence({}),
      evidence({ id: 'b', sourceEventId: 'b', lessonId: 'lesson2' }),
      evidence({ id: 'c', sourceEventId: 'c', concept: 'be verb' }),
    ])
    expect(states.map(({ lessonId, concept }) => [lessonId, concept])).toEqual([
      ['lesson1', 'be verb'],
      ['lesson1', 'third-person agreement'],
      ['lesson2', 'third-person agreement'],
    ])
  })

  it('normalizes concept casing and whitespace when deriving review states', () => {
    const states = deriveReviewState([
      evidence({
        id: 'a',
        sourceEventId: 'a',
        concept: '  Be   Verb ',
        outcome: 'incorrect',
        createdAt: 1,
      }),
      evidence({
        id: 'b',
        sourceEventId: 'b',
        concept: 'be verb',
        outcome: 'correct',
        createdAt: 2,
      }),
    ])
    expect(states).toEqual([
      expect.objectContaining({
        concept: 'be verb',
        state: 'mastered',
        scoredAttempts: 2,
        correctAttempts: 1,
        incorrectAttempts: 1,
      }),
    ])
  })
})

describe('parseExercisePayload', () => {
  it('accepts the canonical multiple-choice payload a tutor emits', () => {
    const result = parseExercisePayload({
      id: 'diagnostico-to-be-1',
      type: 'multiple_choice',
      concept: 'El verbo to be en presente',
      question: 'She ___ a teacher.',
      options: ['am', 'is', 'are'],
      correctIndex: 1,
    })
    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      id: 'diagnostico-to-be-1',
      type: 'multiple_choice',
      concept: 'El verbo to be en presente',
      prompt: 'She ___ a teacher.',
      options: ['am', 'is', 'are'],
      correctIndex: 1,
    })
  })

  it('normalizes type aliases for all six exercise types', () => {
    const cases: [unknown, string][] = [
      [{ type: 'multiple-choice', options: ['a', 'b'], prompt: 'p', correctIndex: 0 }, 'multiple_choice'],
      [{ type: 'mcq', options: ['a', 'b'], prompt: 'p', correctIndex: 1 }, 'multiple_choice'],
      [{ type: 'gap-fill', prompt: 'p', acceptedAnswers: ['is'] }, 'gap_fill'],
      [{ type: 'fill_in_the_blank', prompt: 'p', acceptedAnswers: ['is'] }, 'gap_fill'],
      [{ type: 'true-false', prompt: 'p', correctAnswer: true }, 'true_false'],
      [{ type: 'boolean', prompt: 'p', correctAnswer: false }, 'true_false'],
      [{ type: 'flashcard', front: 'f', back: 'b' }, 'flashcard'],
      [{ type: 'open', prompt: 'p' }, 'open_response'],
      [{ type: 'open-response', prompt: 'p' }, 'open_response'],
      [{ type: 'code', prompt: 'p' }, 'code_exercise'],
      [{ type: 'code-exercise', prompt: 'p' }, 'code_exercise'],
    ]
    for (const [raw, type] of cases) {
      const result = parseExercisePayload(raw, 'ex-1')
      expect(result.success, JSON.stringify(raw)).toBe(true)
      expect(result.data?.type).toBe(type)
    }
  })

  it('fills id and concept from fallbacks and alternate keys', () => {
    const fromFallback = parseExercisePayload({ type: 'open_response', prompt: 'Why?' }, 'ex-1')
    expect(fromFallback.data).toEqual({
      id: 'ex-1',
      type: 'open_response',
      concept: 'General',
      prompt: 'Why?',
    })
    const fromTopic = parseExercisePayload(
      { id: 'o1', type: 'open_response', topic: 'be verb', statement: 'Explain.' },
      'ex-1',
    )
    expect(fromTopic.data).toMatchObject({ id: 'o1', concept: 'be verb', prompt: 'Explain.' })
    expect(
      parseExercisePayload({ id: 'o2', type: 'open_response', skill: 'reading', text: 'Go.' }).data,
    ).toMatchObject({ concept: 'reading', prompt: 'Go.' })
    expect(
      parseExercisePayload({ id: 'o3', type: 'open_response', instruction: 'Do it.' }).data,
    ).toMatchObject({ prompt: 'Do it.' })
  })

  it('recovers multiple-choice answers from alternate answer keys', () => {
    const options = ['am', 'is', 'are']
    const base = { id: 'm1', type: 'multiple_choice', concept: 'be', prompt: 'She ___.', options }
    expect(parseExercisePayload({ ...base, answerIndex: 2 }).data).toMatchObject({ correctIndex: 2 })
    expect(parseExercisePayload({ ...base, correctOption: 'is' }).data).toMatchObject({
      correctIndex: 1,
    })
    expect(parseExercisePayload({ ...base, correctAnswer: ' IS ' }).data).toMatchObject({
      correctIndex: 1,
    })
    expect(parseExercisePayload({ ...base, correctAnswer: 0 }).data).toMatchObject({
      correctIndex: 0,
    })
  })

  it('recovers gap-fill, true/false, flashcard and code fields', () => {
    expect(
      parseExercisePayload({ id: 'g', type: 'gap_fill', concept: 'be', prompt: 'p', answers: ['is'] })
        .data,
    ).toMatchObject({ acceptedAnswers: ['is'] })
    expect(
      parseExercisePayload({ id: 'g', type: 'gap_fill', concept: 'be', prompt: 'p', answer: 'is' })
        .data,
    ).toMatchObject({ acceptedAnswers: ['is'] })
    expect(
      parseExercisePayload({
        id: 'g',
        type: 'gap_fill',
        concept: 'be',
        prompt: 'p',
        correctAnswer: 'is',
      }).data,
    ).toMatchObject({ acceptedAnswers: ['is'] })
    expect(
      parseExercisePayload({ id: 't', type: 'true_false', prompt: 'p', correctAnswer: 'false' }).data,
    ).toMatchObject({ correctAnswer: false })
    expect(
      parseExercisePayload({ id: 't', type: 'true_false', prompt: 'p', answer: true }).data,
    ).toMatchObject({ correctAnswer: true })
    expect(
      parseExercisePayload({ id: 'f', type: 'flashcard', question: 'She ___.', answer: 'is' }).data,
    ).toMatchObject({ front: 'She ___.', back: 'is' })
    expect(parseExercisePayload({ id: 'c', type: 'code_exercise', prompt: 'p' }).data).toMatchObject({
      language: 'text',
      starterCode: '',
    })
  })

  it('strips harmless extra metadata instead of failing strict validation', () => {
    const result = parseExercisePayload({
      id: 'm1',
      type: 'multiple_choice',
      concept: 'be',
      prompt: 'She ___.',
      options: ['am', 'is'],
      correctIndex: 1,
      difficulty: 'easy',
      notes: 'generated',
    })
    expect(result.success).toBe(true)
    expect(result.data).not.toHaveProperty('difficulty')
    expect(result.data).not.toHaveProperty('notes')
  })

  it('rejects unrecoverable payloads', () => {
    for (const raw of [
      null,
      'a string',
      ['array'],
      {},
      { type: 'essay', prompt: 'p' },
      { type: 'multiple_choice', concept: 'be', prompt: 'p', options: ['a', 'b'] },
      { type: 'multiple_choice', concept: 'be', prompt: 'p', options: ['a', 'b'], correctIndex: 9 },
      { type: 'multiple_choice', concept: 'be', options: ['a', 'b'], correctIndex: 0 },
      { type: 'gap_fill', prompt: 'p' },
      { type: 'true_false', prompt: 'p', correctAnswer: 'maybe' },
      { type: 'flashcard', front: 'f' },
    ]) {
      expect(parseExercisePayload(raw, 'ex-1').success, JSON.stringify(raw)).toBe(false)
    }
  })

  it('returns non-object input untouched so validation fails on it', () => {
    expect(normalizeExerciseInput('nope')).toBe('nope')
    expect(normalizeExerciseInput(null)).toBe(null)
  })
})
