import { parseExercisePayload, type Exercise } from '@learnia/domain'

export type PracticeSegment =
  | { kind: 'text'; text: string }
  | { kind: 'exercise'; exercise: Exercise; sourceEventId: string }

const MAX_EVENT_ID_LENGTH = 128
// Callers append ':note' to an exercise id (see tutor-practice-exercise), so reserve room for it.
const NOTE_SUFFIX_LENGTH = ':note'.length

/** Builds a practice event id of at most 128 chars, keeping `suffix` intact. */
export function buildPracticeEventId(base: string, suffix = ''): string {
  const tail = suffix.slice(-MAX_EVENT_ID_LENGTH)
  return `${base.slice(0, MAX_EVENT_ID_LENGTH - tail.length)}${tail}`
}

/** One stable identity per message + exercise position, so a chat retry cannot double-count. */
export function practiceSourceEventId(messageId: string, index: number): string {
  const suffix = `:${index}`
  const base = messageId.slice(
    0,
    Math.max(0, MAX_EVENT_ID_LENGTH - suffix.length - NOTE_SUFFIX_LENGTH),
  )
  return `${base}${suffix}`
}

const EXERCISE_BLOCK = /```practice-exercise\s*\n?([\s\S]*?)```/g
const EXERCISE_OPENING = /```practice-exercise(?![\w-])/g
/** Any fenced block, so a `json` or unlabelled fence can also carry an exercise. */
const FENCED_BLOCK = /```([\w-]*)[^\S\n]*\n?([\s\S]*?)```/g
const CANDIDATE_LANGUAGES = new Set(['practice-exercise', 'json', ''])

/** Keys only an exercise payload carries, so ordinary JSON blocks stay plain text. */
const EXERCISE_KEYS = [
  'prompt',
  'question',
  'statement',
  'instruction',
  'front',
  'back',
  'options',
  'acceptedAnswers',
  'correctIndex',
  'correctAnswer',
  'answers',
]

function looksLikeExercise(raw: unknown): boolean {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false
  const record = raw as Record<string, unknown>
  if (typeof record.type !== 'string') return false
  return EXERCISE_KEYS.some((key) => key in record)
}

/** The exercise a fenced block carries, or undefined when it is not one. */
function readExercise(body: string, fallbackId: string, labelled: boolean): Exercise | undefined {
  let raw: unknown
  try {
    raw = JSON.parse(body)
  } catch {
    return undefined
  }
  // An unlabelled fence must look like an exercise before we claim it.
  if (!labelled && !looksLikeExercise(raw)) return undefined
  return parseExercisePayload(raw, fallbackId).data
}

/** Index of an opening fence with no closing fence (streaming or stopped mid-block), else -1. */
function pendingExerciseStart(text: string): number {
  const closed = new Set([...text.matchAll(EXERCISE_BLOCK)].map((match) => match.index))
  for (const match of text.matchAll(EXERCISE_OPENING)) {
    if (!closed.has(match.index)) return match.index
  }
  return -1
}

/** True while an unclosed `practice-exercise` block is still streaming in. */
export function hasPendingExercise(text: string): boolean {
  return pendingExerciseStart(text) >= 0
}

/**
 * Splits an assistant message around fenced exercise JSON blocks. A
 * `practice-exercise` fence is always an exercise: when its JSON is malformed
 * or fails the domain schema even after normalization, the block is dropped so
 * hint/answer keys never render as raw text. A `json` or unlabelled fence
 * becomes an exercise only when its payload looks like one and validates;
 * every other code block keeps its exact form. An unclosed `practice-exercise`
 * block (still streaming, or cut by Stop/failure) is dropped from its opening
 * fence to the end.
 */
export function parsePracticeExercises(text: string, messageId: string): PracticeSegment[] {
  const pending = pendingExerciseStart(text)
  const source = pending >= 0 ? text.slice(0, pending) : text
  const segments: PracticeSegment[] = []
  let cursor = 0
  let exerciseIndex = 0
  let consumed = false
  for (const match of source.matchAll(FENCED_BLOCK)) {
    const language = match[1]!
    if (!CANDIDATE_LANGUAGES.has(language)) continue
    const labelled = language === 'practice-exercise'
    const exercise = readExercise(match[2]!, `ex-${exerciseIndex + 1}`, labelled)
    if (!exercise && !labelled) continue
    const before = source.slice(cursor, match.index).trim()
    if (before) segments.push({ kind: 'text', text: before })
    if (exercise) {
      segments.push({
        kind: 'exercise',
        exercise,
        sourceEventId: practiceSourceEventId(messageId, exerciseIndex),
      })
      exerciseIndex += 1
    }
    consumed = true
    cursor = match.index + match[0].length
  }
  // Trimming only the seams of real blocks: untouched text keeps its exact form.
  if (!consumed) return source ? [{ kind: 'text', text: source }] : []
  const rest = source.slice(cursor).trim()
  if (rest) segments.push({ kind: 'text', text: rest })
  return segments
}

/** The markdown an explicit "Save to notes" writes for one exercise. */
export function exerciseToNoteMarkdown(exercise: Exercise): string {
  const lines: string[] = []
  if (exercise.type === 'flashcard') {
    lines.push(`**${exercise.front}**`, '', exercise.back)
    return lines.join('\n')
  }
  lines.push(exercise.prompt)
  if (exercise.type === 'multiple_choice') {
    lines.push(
      '',
      ...exercise.options.map((option) => `- ${option}`),
      '',
      exercise.options[exercise.correctIndex]!,
    )
  } else if (exercise.type === 'gap_fill') {
    lines.push('', exercise.acceptedAnswers.join(' / '))
  } else if (exercise.type === 'true_false') {
    lines.push('', exercise.correctAnswer ? 'True' : 'False')
  } else if (exercise.type === 'code_exercise') {
    lines.push('', '```' + exercise.language, exercise.starterCode, '```')
  }
  if ('explanation' in exercise && exercise.explanation) lines.push('', exercise.explanation)
  return lines.join('\n')
}
