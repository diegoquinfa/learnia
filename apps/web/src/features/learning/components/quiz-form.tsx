import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { InlineError, Progress } from '#/shared/ui/feedback'
import { PageHeader } from '#/shared/ui/page'
import type { Lesson, QuizQuestion } from '../api/lessons.queries'
import { invalidateQuizAttempt, quizAttemptsPath, type QuizResult } from '../api/quizzes.queries'
import { collectAnswers } from '../lib/quiz-answers'
import { quizStep } from '../lib/quiz-step'

type LessonIds = { courseId: string; lessonId: string }

export function QuizForm({
  courseId,
  lessonId,
  quiz,
  onFinish,
}: LessonIds & {
  quiz: NonNullable<Lesson['quiz']>
  onFinish: (result: QuizResult, questions: QuizQuestion[]) => void
}) {
  const queryClient = useQueryClient()
  const form = useRef<HTMLFormElement>(null)
  const [selected, setSelected] = useState<Record<string, number>>({})
  const [missing, setMissing] = useState<number>()
  const [index, setIndex] = useState(0)
  const focusStep = useRef(false)
  const mutationKey = ['quiz-submit', lessonId]
  const submit = useMutation({
    mutationKey,
    mutationFn: (answers: number[]) =>
      api.post<QuizResult>(quizAttemptsPath(courseId, lessonId), {
        answers,
      }),
    onSuccess: (result) => {
      onFinish(result, quiz.questions)
      void invalidateQuizAttempt(queryClient, courseId, lessonId)
    },
  })
  const count = quiz.questions.length
  const question = quiz.questions[index]
  const step = quizStep(quiz.questions, selected, index)
  const goTo = (next: number) => {
    focusStep.current = true
    setIndex(next)
  }
  // Moving steps puts focus on the new question so keyboard and screen-reader users follow.
  useEffect(() => {
    if (!focusStep.current) return
    focusStep.current = false
    form.current?.querySelector<HTMLInputElement>('fieldset input')?.focus()
  }, [index])
  const header = (
    <PageHeader
      title={quiz.title}
      meta={count === 1 ? m.learning_quiz_meta_one() : m.learning_quiz_meta({ count })}
      actions={
        <Button asChild variant="ghost">
          <Link
            to="/courses/$courseId/lessons/$lessonId/quiz/attempts"
            params={{ courseId, lessonId }}
          >
            {m.learning_attempts_title()}
          </Link>
        </Button>
      }
    />
  )
  if (!question) return <div>{header}</div>
  return (
    <div className="flex flex-col gap-10">
      {header}
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-8"
        onSubmit={(event) => {
          event.preventDefault()
          // The cache knows at once; `isPending` waits for the next render.
          if (queryClient.isMutating({ mutationKey })) return
          const outcome = collectAnswers(quiz.questions, selected)
          if ('answers' in outcome) {
            setMissing(undefined)
            submit.mutate(outcome.answers)
            return
          }
          setMissing(outcome.missing)
          if (outcome.missing !== index) goTo(outcome.missing)
          else form.current?.querySelector<HTMLInputElement>('fieldset input')?.focus()
        }}
      >
        <Progress value={step.answered} max={count} label={m.learning_quiz_answered()} />
        <fieldset
          key={question.id}
          className="flex min-w-0 flex-col"
          aria-describedby={missing === index ? 'quiz-missing' : undefined}
        >
          <legend className="flex flex-col gap-3 pb-8">
            <span className="label-mono text-muted-foreground tabular-nums">
              {m.learning_quiz_question_of({ number: index + 1, total: count })}
            </span>
            <span className="type-heading break-words">{question.prompt}</span>
          </legend>
          <div className="flex flex-col gap-3">
            {question.options.map((option, optionIndex) => (
              <label
                // Options are plain text and may repeat.
                // oxlint-disable-next-line react/no-array-index-key
                key={optionIndex}
                className="flex min-h-14 cursor-pointer items-center gap-4 border border-line px-4 py-3 text-base text-soft transition-colors hover:border-line-strong hover:text-ink has-checked:border-ink has-checked:text-ink has-focus-visible:border-ink"
              >
                <input
                  type="radio"
                  name={question.id}
                  className="peer sr-only"
                  checked={selected[question.id] === optionIndex}
                  onChange={() => {
                    setSelected({ ...selected, [question.id]: optionIndex })
                    if (missing === index) setMissing(undefined)
                  }}
                />
                <span
                  aria-hidden
                  className="label-mono grid size-7 shrink-0 place-items-center border border-line-strong text-muted-foreground peer-checked:border-ink peer-checked:bg-ink peer-checked:text-canvas"
                >
                  {String.fromCharCode(65 + optionIndex)}
                </span>
                <span className="min-w-0 break-words">{option}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {missing === undefined ? null : (
          <div id="quiz-missing">
            <InlineError>{m.learning_quiz_unanswered({ number: missing + 1 })}</InlineError>
          </div>
        )}
        {submit.error ? <InlineError error={submit.error} /> : null}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
          <Button
            variant="ghost"
            aria-disabled={step.isFirst}
            onClick={() => {
              if (!step.isFirst) goTo(index - 1)
            }}
          >
            <span aria-hidden>←</span> {m.learning_previous()}
          </Button>
          {step.isLast ? (
            <Button
              type="submit"
              // Not `disabled`: that would drop keyboard focus when the request fails.
              aria-disabled={!step.canAdvance || submit.isPending}
              aria-busy={submit.isPending}
            >
              {m.learning_quiz_submit()}
            </Button>
          ) : (
            <Button
              aria-disabled={!step.canAdvance}
              onClick={() => {
                if (step.canAdvance) goTo(index + 1)
              }}
            >
              {m.learning_next()} <span aria-hidden>→</span>
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}
