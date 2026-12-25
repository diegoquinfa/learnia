import { z } from 'zod'

export const tutorActivityModeSchema = z.enum(['chat', 'practice', 'assess', 'review'])
export type TutorActivityMode = z.infer<typeof tutorActivityModeSchema>

export const exerciseTypeSchema = z.enum([
  'multiple_choice',
  'gap_fill',
  'true_false',
  'flashcard',
  'open_response',
  'code_exercise',
])
export type ExerciseType = z.infer<typeof exerciseTypeSchema>

export const practiceOutcomeSchema = z.enum(['correct', 'incorrect', 'unverified'])
export type PracticeOutcome = z.infer<typeof practiceOutcomeSchema>

const id = z.string().min(1).max(128)
const text = (max: number) => z.string().min(1).max(max)
const optionalText = (max: number) => text(max).optional()

const base = {
  id,
  concept: text(200),
  hint: optionalText(1000),
}

export const multipleChoiceExerciseSchema = z
  .strictObject({
    ...base,
    type: z.literal('multiple_choice'),
    prompt: text(4000),
    options: z.array(text(1000)).min(2).max(8),
    correctIndex: z.number().int().min(0).max(100_000),
    explanation: optionalText(4000),
  })
  .refine((exercise) => exercise.correctIndex < exercise.options.length, {
    message: 'correctIndex must point at an option',
    path: ['correctIndex'],
  })

export const gapFillExerciseSchema = z.strictObject({
  ...base,
  type: z.literal('gap_fill'),
  prompt: text(4000),
  acceptedAnswers: z.array(text(1000)).min(1).max(8),
  explanation: optionalText(4000),
})

export const trueFalseExerciseSchema = z.strictObject({
  ...base,
  type: z.literal('true_false'),
  prompt: text(4000),
  correctAnswer: z.boolean(),
  explanation: optionalText(4000),
})

export const flashcardExerciseSchema = z.strictObject({
  ...base,
  type: z.literal('flashcard'),
  front: text(4000),
  back: text(4000),
})

export const openResponseExerciseSchema = z.strictObject({
  ...base,
  type: z.literal('open_response'),
  prompt: text(4000),
})

/** Code is collected for feedback only; it is never executed by grading. */
export const codeExerciseSchema = z.strictObject({
  ...base,
  type: z.literal('code_exercise'),
  prompt: text(4000),
  language: text(50),
  starterCode: z.string().max(10_000),
})

export const exerciseSchema = z.discriminatedUnion('type', [
  multipleChoiceExerciseSchema,
  gapFillExerciseSchema,
  trueFalseExerciseSchema,
  flashcardExerciseSchema,
  openResponseExerciseSchema,
  codeExerciseSchema,
])
export type MultipleChoiceExercise = z.infer<typeof multipleChoiceExerciseSchema>
export type GapFillExercise = z.infer<typeof gapFillExerciseSchema>
export type TrueFalseExercise = z.infer<typeof trueFalseExerciseSchema>
export type FlashcardExercise = z.infer<typeof flashcardExerciseSchema>
export type OpenResponseExercise = z.infer<typeof openResponseExerciseSchema>
export type CodeExercise = z.infer<typeof codeExerciseSchema>
export type Exercise = z.infer<typeof exerciseSchema>

/**
 * Alias -> canonical type, keyed by the alias stripped to letters, so
 * `multiple-choice`, `multiple_choice` and `MultipleChoice` all collapse.
 */
const EXERCISE_TYPE_ALIASES: Record<string, ExerciseType> = {
  multiplechoice: 'multiple_choice',
  mcq: 'multiple_choice',
  choice: 'multiple_choice',
  gapfill: 'gap_fill',
  fillintheblank: 'gap_fill',
  fillblank: 'gap_fill',
  cloze: 'gap_fill',
  truefalse: 'true_false',
  boolean: 'true_false',
  flashcard: 'flashcard',
  card: 'flashcard',
  open: 'open_response',
  openresponse: 'open_response',
  openended: 'open_response',
  shortanswer: 'open_response',
  code: 'code_exercise',
  codeexercise: 'code_exercise',
  coding: 'code_exercise',
}

const PROMPT_KEYS = ['prompt', 'question', 'statement', 'text', 'instruction'] as const

type Raw = Record<string, unknown>

const asRecord = (raw: unknown): Raw | null =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Raw) : null

function firstText(raw: Raw, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === 'string' && value.trim()) return value
  }
  return undefined
}

function textArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined
  return value.every((item) => typeof item === 'string') ? (value as string[]) : undefined
}

function resolveType(value: unknown): ExerciseType | undefined {
  if (typeof value !== 'string') return undefined
  return EXERCISE_TYPE_ALIASES[value.toLowerCase().replace(/[^a-z]/g, '')]
}

/** An index, or the option an answer string names. */
function resolveCorrectIndex(raw: Raw, options: string[] | undefined): number | undefined {
  for (const key of ['correctIndex', 'answerIndex', 'correctOption', 'correctAnswer', 'answer']) {
    const value = raw[key]
    if (typeof value === 'number') return value
    if (typeof value === 'string' && options) {
      const normalized = value.trim().toLowerCase()
      const index = options.findIndex((option) => option.trim().toLowerCase() === normalized)
      if (index >= 0) return index
    }
  }
  return undefined
}

function resolveBoolean(raw: Raw): boolean | undefined {
  for (const key of ['correctAnswer', 'answer']) {
    const value = raw[key]
    if (typeof value === 'boolean') return value
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase()
      if (normalized === 'true' || normalized === 'false') return normalized === 'true'
    }
  }
  return undefined
}

function resolveAcceptedAnswers(raw: Raw): string[] | undefined {
  const list = textArray(raw.acceptedAnswers) ?? textArray(raw.answers)
  if (list) return list
  const single = firstText(raw, ['answer', 'correctAnswer'])
  return single ? [single] : undefined
}

/**
 * Maps a model-authored exercise payload onto the canonical schema shape:
 * type aliases, alternate field names and missing defaults are recovered, and
 * unknown extra keys are dropped so harmless metadata cannot fail strict
 * validation. Input that is not a recognizable exercise is returned untouched,
 * so `exerciseSchema` still decides what is valid.
 */
export function normalizeExerciseInput(raw: unknown, fallbackId?: string): unknown {
  const record = asRecord(raw)
  if (!record) return raw
  const type = resolveType(record.type)
  if (!type) return raw

  const normalized: Raw = {
    type,
    id: firstText(record, ['id']) ?? fallbackId,
    concept: firstText(record, ['concept', 'topic', 'skill']) ?? 'General',
  }
  const hint = firstText(record, ['hint'])
  if (hint) normalized.hint = hint
  const explanation = firstText(record, ['explanation'])

  if (type === 'flashcard') {
    normalized.front = firstText(record, ['front', 'question', 'prompt'])
    normalized.back = firstText(record, ['back', 'answer'])
    return normalized
  }

  normalized.prompt = firstText(record, PROMPT_KEYS)
  if (type === 'multiple_choice') {
    const options = textArray(record.options)
    normalized.options = options ?? record.options
    normalized.correctIndex = resolveCorrectIndex(record, options)
  } else if (type === 'gap_fill') {
    normalized.acceptedAnswers = resolveAcceptedAnswers(record)
  } else if (type === 'true_false') {
    normalized.correctAnswer = resolveBoolean(record)
  } else if (type === 'code_exercise') {
    normalized.language = firstText(record, ['language']) ?? 'text'
    normalized.starterCode = typeof record.starterCode === 'string' ? record.starterCode : ''
  }
  if (explanation && type !== 'open_response') normalized.explanation = explanation
  return normalized
}

/** Canonical entry point for untrusted exercise payloads: normalize, then validate. */
export function parseExercisePayload(raw: unknown, fallbackId?: string) {
  return exerciseSchema.safeParse(normalizeExerciseInput(raw, fallbackId))
}

export const exerciseAnswerSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('multiple_choice'),
    selectedIndex: z.number().int().min(0).max(100_000),
  }),
  z.strictObject({ type: z.literal('gap_fill'), text: z.string().max(4000) }),
  z.strictObject({ type: z.literal('true_false'), value: z.boolean() }),
  z.strictObject({ type: z.literal('flashcard'), revealed: z.boolean() }),
  z.strictObject({ type: z.literal('open_response'), text: z.string().max(10_000) }),
  z.strictObject({ type: z.literal('code_exercise'), code: z.string().max(50_000) }),
])
export type ExerciseAnswer = z.infer<typeof exerciseAnswerSchema>

export type GradeResult = { outcome: PracticeOutcome; scored: boolean }

const unverified: GradeResult = { outcome: 'unverified', scored: false }

export function gradeMultipleChoice(
  exercise: MultipleChoiceExercise,
  selectedIndex: number,
): GradeResult {
  return {
    outcome: selectedIndex === exercise.correctIndex ? 'correct' : 'incorrect',
    scored: true,
  }
}

export function gradeGapFill(exercise: GapFillExercise, answer: string): GradeResult {
  const normalized = answer.trim().toLowerCase()
  const correct = exercise.acceptedAnswers.some(
    (accepted) => accepted.trim().toLowerCase() === normalized,
  )
  return { outcome: correct ? 'correct' : 'incorrect', scored: true }
}

export function gradeTrueFalse(exercise: TrueFalseExercise, value: boolean): GradeResult {
  return { outcome: value === exercise.correctAnswer ? 'correct' : 'incorrect', scored: true }
}

/**
 * Objective types are graded deterministically. Open responses, code exercises
 * (never executed) and flashcards stay unverified and unscored, so model
 * feedback on them can never enter scored results.
 */
export function gradeExercise(exercise: Exercise, answer: ExerciseAnswer): GradeResult {
  if (exercise.type === 'multiple_choice') {
    if (answer.type !== 'multiple_choice') {
      throw new Error(`Answer type ${answer.type} does not match exercise type ${exercise.type}`)
    }
    return gradeMultipleChoice(exercise, answer.selectedIndex)
  }
  if (exercise.type === 'gap_fill') {
    if (answer.type !== 'gap_fill') {
      throw new Error(`Answer type ${answer.type} does not match exercise type ${exercise.type}`)
    }
    return gradeGapFill(exercise, answer.text)
  }
  if (exercise.type === 'true_false') {
    if (answer.type !== 'true_false') {
      throw new Error(`Answer type ${answer.type} does not match exercise type ${exercise.type}`)
    }
    return gradeTrueFalse(exercise, answer.value)
  }
  if (answer.type !== exercise.type) {
    throw new Error(`Answer type ${answer.type} does not match exercise type ${exercise.type}`)
  }
  return unverified
}

/** Hints are a practice/review aid; in assess they unlock only after submission. */
export function canShowHint(mode: TutorActivityMode, submitted: boolean): boolean {
  if (mode === 'practice' || mode === 'review') return true
  return mode === 'assess' && submitted
}

export const practiceEvidenceSchema = z
  .strictObject({
    id,
    userId: id,
    courseId: id,
    lessonId: id,
    concept: text(200),
    /** Attempt/item identity; retries of this event must not double-count. */
    sourceEventId: id,
    activityMode: tutorActivityModeSchema,
    exerciseType: exerciseTypeSchema,
    outcome: practiceOutcomeSchema,
    hintUsed: z.boolean(),
    scored: z.boolean(),
    createdAt: z.number().int().min(0),
  })
  .refine((evidence) => evidence.scored === (evidence.outcome !== 'unverified'), {
    message: 'Unverified outcomes must be unscored; scored outcomes must be verified',
    path: ['scored'],
  })
export type PracticeEvidence = z.infer<typeof practiceEvidenceSchema>

export type ScoredPracticeEvidence = PracticeEvidence & {
  scored: true
  outcome: Exclude<PracticeOutcome, 'unverified'>
}

export function isScoredEvidence(evidence: PracticeEvidence): evidence is ScoredPracticeEvidence {
  return evidence.scored && evidence.outcome !== 'unverified'
}

export type ReviewState = 'needs_review' | 'in_progress' | 'mastered'

export type ConceptReviewState = {
  courseId: string
  lessonId: string
  concept: string
  state: ReviewState
  scoredAttempts: number
  correctAttempts: number
  incorrectAttempts: number
  lastOutcome: Exclude<PracticeOutcome, 'unverified'>
  lastHintUsed: boolean
  updatedAt: number
}

/** Canonical concept key so case/whitespace differences never split streaks or states. */
export function normalizeConceptKey(concept: string): string {
  return concept.trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * Derives per-concept review state from valid scored evidence only.
 * Unscored/unverified feedback never creates or changes a state.
 */
export function deriveReviewState(evidence: PracticeEvidence[]): ConceptReviewState[] {
  const groups = new Map<string, ScoredPracticeEvidence[]>()
  for (const item of evidence) {
    if (!isScoredEvidence(item)) continue
    const conceptKey = normalizeConceptKey(item.concept)
    if (!conceptKey) continue
    const key = `${item.courseId}\0${item.lessonId}\0${conceptKey}`
    groups.set(key, [...(groups.get(key) ?? []), item])
  }

  const states: ConceptReviewState[] = []
  for (const items of groups.values()) {
    const sorted = [...items].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    const last = sorted.at(-1)!
    const correctAttempts = sorted.filter((item) => item.outcome === 'correct').length
    states.push({
      courseId: last.courseId,
      lessonId: last.lessonId,
      concept: last.concept.trim().replace(/\s+/g, ' '),
      state:
        last.outcome === 'incorrect' ? 'needs_review' : last.hintUsed ? 'in_progress' : 'mastered',
      scoredAttempts: sorted.length,
      correctAttempts,
      incorrectAttempts: sorted.length - correctAttempts,
      lastOutcome: last.outcome,
      lastHintUsed: last.hintUsed,
      updatedAt: last.createdAt,
    })
  }
  return states.sort(
    (a, b) =>
      a.courseId.localeCompare(b.courseId) ||
      a.lessonId.localeCompare(b.lessonId) ||
      a.concept.localeCompare(b.concept),
  )
}
