import {
  canShowHint,
  gradeExercise,
  type Exercise,
  type GradeResult,
  type TutorActivityMode,
} from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { appendLessonNote, createFlashcard, recordPracticeEvidence } from '../api/practice.queries'
import {
  exerciseToNoteMarkdown,
  formatExerciseSubmission,
  type ExerciseSubmission,
} from '../lib/tutor-practice'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { Textarea } from '#/shared/ui/input'

type PracticeProps = {
  courseId: string
  lessonId: string
  exercise: Exercise
  sourceEventId: string
  activityMode: TutorActivityMode
  /** The learner turn this attempt becomes, once its evidence is persisted. */
  onSubmitted?: (message: string) => void
  /** True while the tutor is answering: the card takes no new attempt. */
  disabled?: boolean
}

type Answered = Omit<ExerciseSubmission, 'outcome' | 'hintUsed'>

const UNVERIFIED: GradeResult = { outcome: 'unverified', scored: false }

/** Explicit "Save to notes": nothing is appended without this click. */
export function SaveToNotesButton({
  courseId,
  lessonId,
  content,
  sourceEventId,
}: {
  courseId: string
  lessonId: string
  content: string
  sourceEventId: string
}) {
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const save = () => {
    setPending(true)
    setError(null)
    void appendLessonNote(queryClient, courseId, lessonId, {
      contentMarkdown: content,
      sourceEventId,
    })
      .then(() => setSaved(true))
      .catch((failure: unknown) => setError(failure))
      .finally(() => setPending(false))
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={pending || saved}
        aria-busy={pending}
        onClick={save}
      >
        {m.learning_tutor_practice_save_note()}
      </Button>
      {saved ? (
        <span role="status" className="text-sm text-muted-foreground">
          {m.learning_tutor_practice_saved_note()}
        </span>
      ) : null}
      {error ? <InlineError error={error} /> : null}
    </div>
  )
}

export function TutorPracticeExercise({
  courseId,
  lessonId,
  exercise,
  sourceEventId,
  activityMode,
  onSubmitted,
  disabled,
}: PracticeProps) {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<number | undefined>(undefined)
  const [gapText, setGapText] = useState('')
  const [tfValue, setTfValue] = useState<boolean | undefined>(undefined)
  const [answerText, setAnswerText] = useState('')
  const [codeText, setCodeText] = useState(
    exercise.type === 'code_exercise' ? exercise.starterCode : '',
  )
  const [flipped, setFlipped] = useState(false)
  const [hintShown, setHintShown] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [grade, setGrade] = useState<GradeResult | null>(null)
  const [selfKnown, setSelfKnown] = useState<boolean | null>(null)
  const [cardPending, setCardPending] = useState(false)
  const [cardSaved, setCardSaved] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const hintAllowed = canShowHint(activityMode, submitted)

  /** One attempt only: records its evidence, then hands the turn to the tutor. */
  const submit = (result: GradeResult, answered: Answered) => {
    if (submitted || disabled) return
    setGrade(result)
    setSubmitted(true)
    const message = formatExerciseSubmission(exercise, {
      ...answered,
      outcome: result.outcome,
      hintUsed: hintShown,
    })
    void recordPracticeEvidence(queryClient, courseId, lessonId, {
      concept: exercise.concept,
      sourceEventId,
      activityMode,
      exerciseType: exercise.type,
      outcome: result.outcome,
      hintUsed: hintShown,
      scored: result.scored,
    })
      .catch((failure: unknown) => setError(failure))
      // The next tutor turn reads this evidence from the database; a failed save still continues.
      .finally(() => onSubmitted?.(message))
  }

  const submitScored = () => {
    const answer =
      exercise.type === 'multiple_choice'
        ? ({ type: exercise.type, selectedIndex: selected! } as const)
        : exercise.type === 'gap_fill'
          ? ({ type: exercise.type, text: gapText } as const)
          : exercise.type === 'true_false'
            ? ({ type: exercise.type, value: tfValue! } as const)
            : null
    if (!answer) return
    submit(gradeExercise(exercise, answer), answer)
  }

  const selfCheck = (known: boolean) => {
    setSelfKnown(known)
    submit(UNVERIFIED, { known })
  }

  const createCard = () => {
    if (exercise.type !== 'flashcard') return
    setCardPending(true)
    setError(null)
    void createFlashcard(queryClient, courseId, lessonId, {
      sourceEventId,
      front: exercise.front,
      back: exercise.back,
      concept: exercise.concept,
    })
      .then(() => setCardSaved(true))
      .catch((failure: unknown) => setError(failure))
      .finally(() => setCardPending(false))
  }

  const canSubmit =
    exercise.type === 'multiple_choice'
      ? selected !== undefined
      : exercise.type === 'gap_fill'
        ? gapText.trim() !== ''
        : exercise.type === 'true_false'
          ? tfValue !== undefined
          : exercise.type === 'open_response'
            ? answerText.trim() !== ''
            : exercise.type === 'code_exercise'

  const hint = exercise.hint ? (
    hintShown ? (
      <p role="status" className="text-sm text-muted-foreground">
        {exercise.hint}
      </p>
    ) : hintAllowed ? (
      <Button variant="outline" size="sm" onClick={() => setHintShown(true)}>
        {m.learning_tutor_practice_hint()}
      </Button>
    ) : null
  ) : null

  const feedback =
    submitted && grade ? (
      <div className="flex flex-col gap-2">
        <p role="status" className="text-sm">
          {grade.outcome === 'correct' ? (
            <span className="text-correct">✓ {m.learning_tutor_practice_correct()}</span>
          ) : grade.outcome === 'incorrect' ? (
            <span>✕ {m.learning_tutor_practice_incorrect()}</span>
          ) : selfKnown !== null ? (
            selfKnown ? (
              m.learning_tutor_practice_known()
            ) : (
              m.learning_tutor_practice_unknown()
            )
          ) : (
            m.learning_tutor_practice_unverified()
          )}
        </p>
        {'explanation' in exercise && exercise.explanation ? (
          <p className="text-sm text-muted-foreground">{exercise.explanation}</p>
        ) : null}
      </div>
    ) : null

  let body: ReactNode = null
  if (exercise.type === 'multiple_choice') {
    body = (
      <>
        <p className="text-base whitespace-pre-wrap text-soft">{exercise.prompt}</p>
        <fieldset disabled={submitted} className="flex flex-col gap-2">
          <legend className="sr-only">{exercise.prompt}</legend>
          {exercise.options.map((option, index) => (
            <label
              // Options are plain text and may repeat.
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              className="flex cursor-pointer items-center gap-3 border border-line px-3 py-2 text-sm text-soft transition-colors hover:border-line-strong hover:text-ink has-checked:border-ink has-checked:text-ink has-focus-visible:border-ink"
            >
              <input
                type="radio"
                name={sourceEventId}
                className="sr-only"
                checked={selected === index}
                onChange={() => setSelected(index)}
              />
              <span aria-hidden className="label-mono text-muted-foreground">
                {String.fromCharCode(65 + index)}
              </span>
              <span className="break-words">{option}</span>
            </label>
          ))}
        </fieldset>
        {!submitted ? (
          <Button disabled={!canSubmit || disabled} onClick={submitScored}>
            {m.learning_tutor_practice_submit()}
          </Button>
        ) : null}
      </>
    )
  } else if (exercise.type === 'gap_fill') {
    body = (
      <>
        <p className="text-base whitespace-pre-wrap text-soft">{exercise.prompt}</p>
        <label className="flex flex-col gap-2">
          <span className="label-mono text-muted-foreground">
            {m.learning_tutor_practice_answer_label()}
          </span>
          <Textarea
            className="min-h-16"
            value={gapText}
            disabled={submitted}
            onChange={(event) => setGapText(event.target.value)}
          />
        </label>
        {!submitted ? (
          <Button disabled={!canSubmit || disabled} onClick={submitScored}>
            {m.learning_tutor_practice_submit()}
          </Button>
        ) : null}
      </>
    )
  } else if (exercise.type === 'true_false') {
    body = (
      <>
        <p className="text-base whitespace-pre-wrap text-soft">{exercise.prompt}</p>
        <div className="flex gap-2" role="group" aria-label={exercise.prompt}>
          {([true, false] as const).map((value) => (
            <label
              key={String(value)}
              className="flex h-9 cursor-pointer items-center border border-line-strong px-3 text-sm text-muted-foreground transition-colors hover:text-ink has-checked:bg-surface has-checked:text-ink has-focus-visible:outline has-focus-visible:outline-signal"
            >
              <input
                type="radio"
                name={sourceEventId}
                className="sr-only"
                checked={tfValue === value}
                disabled={submitted}
                onChange={() => setTfValue(value)}
              />
              {value ? m.learning_tutor_practice_true() : m.learning_tutor_practice_false()}
            </label>
          ))}
        </div>
        {!submitted ? (
          <Button disabled={!canSubmit || disabled} onClick={submitScored}>
            {m.learning_tutor_practice_submit()}
          </Button>
        ) : null}
      </>
    )
  } else if (exercise.type === 'flashcard') {
    body = (
      <>
        <p className="label-mono text-muted-foreground">
          {flipped ? m.learning_tutor_practice_card_back() : m.learning_tutor_practice_card_front()}
        </p>
        <p className="text-base whitespace-pre-wrap text-soft">
          {flipped ? exercise.back : exercise.front}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => setFlipped(!flipped)}>
            {flipped
              ? m.learning_tutor_practice_flip_hide()
              : m.learning_tutor_practice_flip_show()}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={cardPending || cardSaved}
            aria-busy={cardPending}
            onClick={createCard}
          >
            {m.learning_tutor_practice_create_card()}
          </Button>
          {cardSaved ? (
            <span role="status" className="text-sm text-muted-foreground">
              {m.learning_tutor_practice_card_created()}
            </span>
          ) : null}
        </div>
        {flipped && !submitted ? (
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" size="sm" disabled={disabled} onClick={() => selfCheck(true)}>
              {m.learning_tutor_practice_known()}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => selfCheck(false)}
            >
              {m.learning_tutor_practice_unknown()}
            </Button>
          </div>
        ) : null}
      </>
    )
  } else if (exercise.type === 'open_response') {
    body = (
      <>
        <p className="text-base whitespace-pre-wrap text-soft">{exercise.prompt}</p>
        <label className="flex flex-col gap-2">
          <span className="label-mono text-muted-foreground">
            {m.learning_tutor_practice_answer_label()}
          </span>
          <Textarea
            className="min-h-24"
            value={answerText}
            disabled={submitted}
            onChange={(event) => setAnswerText(event.target.value)}
          />
        </label>
        {!submitted ? (
          <Button
            disabled={!canSubmit || disabled}
            onClick={() => submit(UNVERIFIED, { text: answerText })}
          >
            {m.learning_tutor_practice_submit()}
          </Button>
        ) : null}
      </>
    )
  } else {
    body = (
      <>
        <p className="text-base whitespace-pre-wrap text-soft">{exercise.prompt}</p>
        <label className="flex flex-col gap-2">
          <span className="label-mono text-muted-foreground">
            {m.learning_tutor_practice_code_label()}
          </span>
          <Textarea
            className="min-h-32 font-mono text-sm"
            value={codeText}
            disabled={submitted}
            onChange={(event) => setCodeText(event.target.value)}
          />
        </label>
        {!submitted ? (
          <Button disabled={disabled} onClick={() => submit(UNVERIFIED, { text: codeText })}>
            {m.learning_tutor_practice_submit()}
          </Button>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="label-mono text-muted-foreground">
              {m.learning_tutor_practice_reference()}
            </p>
            <pre className="overflow-x-auto bg-surface p-3 text-sm whitespace-pre">
              {exercise.starterCode}
            </pre>
          </div>
        )}
      </>
    )
  }

  return (
    <section aria-label={exercise.concept} className="flex flex-col gap-3 border border-line p-4">
      <p className="label-mono text-muted-foreground">{exercise.concept}</p>
      {body}
      {hint}
      {feedback}
      {error ? <InlineError error={error} /> : null}
      <SaveToNotesButton
        courseId={courseId}
        lessonId={lessonId}
        content={exerciseToNoteMarkdown(exercise)}
        sourceEventId={`${sourceEventId}:note`}
      />
    </section>
  )
}
