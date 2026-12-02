import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'
import type { QuizQuestion, QuizResult } from './queries'

export function QuizResults({
  courseId,
  lessonId,
  questions,
  result,
  onRetry,
}: {
  courseId: string
  lessonId: string
  questions: QuizQuestion[]
  result: QuizResult
  onRetry: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  // The form is gone: take keyboard and screen reader users to the score.
  useEffect(() => {
    heading.current?.focus()
    window.scrollTo({ top: 0 })
  }, [])

  const answers = result.results.flatMap((answer) => {
    const question = questions.find(({ id }) => id === answer.questionId)
    return question ? [{ ...answer, question }] : []
  })
  return (
    <div className="flex flex-col gap-12">
      <header className="flex flex-col gap-4">
        <p className="label-mono text-muted-foreground">{m.learning_quiz_score()}</p>
        <h1 ref={heading} tabIndex={-1} className="type-title tabular-nums outline-none">
          {m.learning_quiz_score_value({ score: result.score, max: result.maxScore })}
        </h1>
      </header>
      <section className="flex flex-col gap-6">
        <h2 className="type-heading">{m.learning_quiz_answers()}</h2>
        {answers.length < result.results.length ? (
          <InlineError>{m.learning_quiz_changed()}</InlineError>
        ) : null}
        <ol className={rowsClass}>
          {answers.map(({ question, ...answer }) => (
            <li key={question.id} className="flex flex-col gap-3 py-6 text-base">
              <h3 className="type-heading-sm break-words">{question.prompt}</h3>
              <p className={answer.correct ? 'text-correct' : 'text-ink'}>
                <span aria-hidden>{answer.correct ? '✓ ' : '✕ '}</span>
                <span className="sr-only">
                  {answer.correct
                    ? m.learning_quiz_correct_prefix()
                    : m.learning_quiz_incorrect_prefix()}
                </span>
                {question.options[answer.selectedIndex]}
              </p>
              {answer.correct ? null : (
                <p className="text-soft">
                  <span className="label-mono block pb-1 text-muted-foreground">
                    {m.learning_quiz_correct_answer()}
                  </span>
                  {question.options[answer.correctIndex]}
                </p>
              )}
              {answer.explanation ? (
                <p className="break-words whitespace-pre-line text-soft">
                  {answer.explanation}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={onRetry}>
          {m.learning_quiz_retry()}
        </Button>
        <Button asChild variant="ghost">
          <Link
            to="/courses/$courseId/lessons/$lessonId/quiz/attempts"
            params={{ courseId, lessonId }}
          >
            {m.learning_attempts_title()}
          </Link>
        </Button>
      </div>
    </div>
  )
}
