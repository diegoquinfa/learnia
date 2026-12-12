import { exerciseSchema, type Exercise } from '@learnia/domain'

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
 * Splits an assistant message around fenced `practice-exercise` JSON blocks.
 * A block that is not valid JSON or fails the domain exercise schema stays as
 * plain text, so a malformed exercise degrades to the raw answer. An unclosed
 * block (still streaming, or cut by Stop/failure) is dropped from its opening
 * fence to the end, so hint/answer keys in its raw JSON never render as text.
 */
export function parsePracticeExercises(text: string, messageId: string): PracticeSegment[] {
  const pending = pendingExerciseStart(text)
  const source = pending >= 0 ? text.slice(0, pending) : text
  const segments: PracticeSegment[] = []
  let cursor = 0
  let exerciseIndex = 0
  for (const match of source.matchAll(EXERCISE_BLOCK)) {
    let exercise: Exercise | undefined
    try {
      exercise = exerciseSchema.safeParse(JSON.parse(match[1]!)).data
    } catch {
      exercise = undefined
    }
    if (!exercise) continue
    const before = source.slice(cursor, match.index).trim()
    if (before) segments.push({ kind: 'text', text: before })
    segments.push({
      kind: 'exercise',
      exercise,
      sourceEventId: practiceSourceEventId(messageId, exerciseIndex),
    })
    exerciseIndex += 1
    cursor = match.index + match[0].length
  }
  const rest = source.slice(cursor).trim()
  // Trimming only the seams of real blocks: untouched text keeps its exact form.
  if (segments.length === 0) return source ? [{ kind: 'text', text: source }] : []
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
