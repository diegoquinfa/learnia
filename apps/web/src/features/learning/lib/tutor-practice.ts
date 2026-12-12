import { exerciseSchema, type Exercise } from '@learnia/domain'

export type PracticeSegment =
  | { kind: 'text'; text: string }
  | { kind: 'exercise'; exercise: Exercise; sourceEventId: string }

/** One stable identity per message + exercise position, so a chat retry cannot double-count. */
export function practiceSourceEventId(messageId: string, index: number): string {
  return `${messageId}:${index}`.slice(0, 128)
}

const EXERCISE_BLOCK = /```practice-exercise\s*\n?([\s\S]*?)```/g

/**
 * Splits an assistant message around fenced `practice-exercise` JSON blocks.
 * A block that is not valid JSON or fails the domain exercise schema stays as
 * plain text, so a malformed exercise degrades to the raw answer.
 */
export function parsePracticeExercises(text: string, messageId: string): PracticeSegment[] {
  const segments: PracticeSegment[] = []
  let cursor = 0
  let exerciseIndex = 0
  for (const match of text.matchAll(EXERCISE_BLOCK)) {
    let exercise: Exercise | undefined
    try {
      exercise = exerciseSchema.safeParse(JSON.parse(match[1]!)).data
    } catch {
      exercise = undefined
    }
    if (!exercise) continue
    const before = text.slice(cursor, match.index).trim()
    if (before) segments.push({ kind: 'text', text: before })
    segments.push({
      kind: 'exercise',
      exercise,
      sourceEventId: practiceSourceEventId(messageId, exerciseIndex),
    })
    exerciseIndex += 1
    cursor = match.index + match[0].length
  }
  const rest = text.slice(cursor).trim()
  // Trimming only the seams of real blocks: untouched text keeps its exact form.
  if (segments.length === 0) return text ? [{ kind: 'text', text }] : []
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
