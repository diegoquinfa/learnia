import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import type { QuizQuestion } from '../api/lessons.queries'
import type { QuizResult } from '../api/quizzes.queries'
import { GradedAnswers } from './graded-answers'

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
    return question ? [{ ...answer, prompt: question.prompt, options: question.options }] : []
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
        <GradedAnswers answers={answers} />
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
