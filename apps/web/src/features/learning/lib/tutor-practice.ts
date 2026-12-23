import { parseExercisePayload, type Exercise, type PracticeOutcome } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'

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

/** Any fenced block, so a `json` or unlabelled fence can also carry an exercise. */
const FENCED_BLOCK = /```([\w-]*)[^\S\n]*\n?([\s\S]*?)```/g
const CANDIDATE_OPENING = /```(practice-exercise|json|)(?![\w-])[^\S\n]*\n?/g
const CANDIDATE_LANGUAGES = new Set(['practice-exercise', 'json', ''])
const PARTIAL_EXERCISE_SIGNAL =
  /"(?:type|prompt|question|statement|instruction|front|back|options|acceptedAnswers|correctIndex|correctAnswer|answers|hint)"/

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

/** Index of an unclosed exercise fence (streaming or stopped mid-block), else -1. */
function pendingExerciseStart(text: string): number {
  const closed = new Set([...text.matchAll(FENCED_BLOCK)].map((match) => match.index))
  // Skip closing fences (every matched closing ``` starts after a closed block).
  const closedRanges = [...text.matchAll(FENCED_BLOCK)].map((match) => [
    match.index,
    match.index + match[0].length,
  ] as const)
  const insideClosed = (index: number) =>
    closedRanges.some(([start, end]) => index >= start && index < end)

  for (const match of text.matchAll(CANDIDATE_OPENING)) {
    const index = match.index
    if (closed.has(index) || insideClosed(index)) continue
    const language = match[1]!
    if (language === 'practice-exercise') return index
    const tail = text.slice(index + match[0].length)
    if (PARTIAL_EXERCISE_SIGNAL.test(tail)) return index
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

/** The prose of a parsed answer, with its exercise cards left out. */
export const segmentsText = (segments: PracticeSegment[]) =>
  segments
    .flatMap((segment) => (segment.kind === 'text' ? [segment.text] : []))
    .join('\n\n')
    .trim()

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
    lines.push(
      '',
      exercise.correctAnswer ? m.learning_tutor_practice_true() : m.learning_tutor_practice_false(),
    )
  } else if (exercise.type === 'code_exercise') {
    lines.push('', '```' + exercise.language, exercise.starterCode, '```')
  }
  if ('explanation' in exercise && exercise.explanation) lines.push('', exercise.explanation)
  return lines.join('\n')
}

/** What the learner did with one exercise, as its card knows it. */
export type ExerciseSubmission = {
  outcome: PracticeOutcome
  hintUsed: boolean
  /** multiple_choice */
  selectedIndex?: number
  /** gap_fill, open_response and code_exercise */
  text?: string
  /** true_false */
  value?: boolean
  /** flashcard self-check */
  known?: boolean
}

const MAX_ANSWER_LENGTH = 2000
const MAX_QUOTE_LENGTH = 500

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text)

const outcomeText = (outcome: PracticeOutcome) =>
  outcome === 'correct'
    ? m.learning_tutor_practice_outcome_correct()
    : outcome === 'incorrect'
      ? m.learning_tutor_practice_outcome_incorrect()
      : m.learning_tutor_practice_outcome_unverified()

/**
 * The learner turn an answered exercise sends back, so the tutor reacts to the
 * attempt instead of waiting for a typed message. The card is already in the
 * transcript, so only the answer and its outcome travel, clipped to stay
 * bounded.
 */
export function formatExerciseSubmission(
  exercise: Exercise,
  submission: ExerciseSubmission,
): string {
  const outcome = outcomeText(submission.outcome)
  const hintText = submission.hintUsed ? m.learning_tutor_practice_submit_used_hint() : ''
  const hint = hintText ? ` ${hintText}` : ''
  const answer = clip(submission.text ?? '', MAX_ANSWER_LENGTH)
  if (exercise.type === 'multiple_choice') {
    const option = exercise.options[submission.selectedIndex ?? -1] ?? ''
    return `${m.learning_tutor_practice_submit_answered_quoted({ answer: clip(option, MAX_QUOTE_LENGTH), outcome })}${hint}`
  }
  if (exercise.type === 'gap_fill') {
    return `${m.learning_tutor_practice_submit_answered_quoted({ answer: clip(submission.text ?? '', MAX_QUOTE_LENGTH), outcome })}${hint}`
  }
  if (exercise.type === 'true_false') {
    const value = submission.value
      ? m.learning_tutor_practice_true()
      : m.learning_tutor_practice_false()
    return `${m.learning_tutor_practice_submit_answered_plain({ answer: value, outcome })}${hint}`
  }
  if (exercise.type === 'flashcard') {
    const front = clip(exercise.front, MAX_QUOTE_LENGTH)
    return submission.known
      ? m.learning_tutor_practice_submit_flashcard_known({ front })
      : m.learning_tutor_practice_submit_flashcard_unknown({ front })
  }
  // Long free text ends the message, so the hint note takes its own line.
  const note = hintText ? `\n\n${hintText}` : ''
  if (exercise.type === 'open_response') {
    return `${m.learning_tutor_practice_submit_open_header()}\n\n${answer}${note}`
  }
  const code = `\`\`\`${exercise.language}\n${answer}\n\`\`\``
  return `${m.learning_tutor_practice_submit_code_header({ language: exercise.language })}\n\n${code}${note}`
}
