import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { EmptyState } from '#/shared/ui/feedback'
import { PageHeader } from '#/shared/ui/page'
import { attemptsQuery } from '../api/quizzes.queries'
import { attemptsTable, type AttemptCell } from '../lib/attempts-table'
import { GradedAnswers } from './graded-answers'

type LessonIds = { courseId: string; lessonId: string }

// The breadcrumb already names the quiz, so `quizTitle` is accepted but not repeated as meta.
export function QuizAttempts({ courseId, lessonId }: LessonIds & { quizTitle: string }) {
  const params = { courseId, lessonId }
  const { data } = useSuspenseQuery(attemptsQuery(courseId, lessonId))
  const table = attemptsTable(data.attempts)
  const takeQuiz = (
    <Button asChild>
      <Link to="/courses/$courseId/lessons/$lessonId/quiz" params={params}>
        {table.attempts.length === 0 ? m.learning_start_quiz() : m.learning_quiz_retry()}
      </Link>
    </Button>
  )
  return (
    <>
      <PageHeader title={m.learning_attempts_title()} />
      {table.attempts.length === 0 || !table.latestResults ? (
        <EmptyState title={m.learning_attempts_none_title()} action={takeQuiz}>
          {m.learning_attempts_none_body()}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-12">
          <section className="flex flex-col gap-4">
            <h2 id="attempts-by-question" className="label-mono text-muted-foreground">
              {m.learning_attempts_by_question()}
            </h2>
            <div className="overflow-x-auto">
              <table
                className="w-full min-w-[30rem] border-collapse text-left"
                aria-labelledby="attempts-by-question"
              >
                <thead>
                  <tr className="border-b border-line-strong">
                    <th scope="col" className="sr-only">
                      {m.common_quiz()}
                    </th>
                    {table.attempts.map((attempt, index) => (
                      <th
                        key={attempt.id}
                        scope="col"
                        className="label-mono w-16 py-3 text-center font-normal text-muted-foreground"
                      >
                        <span aria-hidden>#{index + 1}</span>
                        <span className="sr-only">
                          {m.learning_attempts_number({ number: index + 1 })}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {table.questions.map((question, questionIndex) => {
                    const misses = question.cells.filter((cell) => cell !== 'correct').length
                    return (
                      <tr key={question.questionId}>
                        <th scope="row" className="py-4 pr-6 text-base font-normal">
                          <span className="flex items-baseline gap-4">
                            <span aria-hidden className="label-mono text-faint">
                              {String(questionIndex + 1).padStart(2, '0')}
                            </span>
                            <span
                              className={cn('break-words', misses > 1 ? 'text-ink' : 'text-soft')}
                            >
                              {question.prompt}
                            </span>
                          </span>
                        </th>
                        {question.cells.map((cell, cellIndex) => (
                          <AttemptCell key={table.attempts[cellIndex]?.id} cell={cell} />
                        ))}
                      </tr>
                    )
                  })}
                  <tr className="border-t border-line-strong">
                    <th scope="row" className="label-mono py-4 font-normal text-muted-foreground">
                      {m.learning_quiz_score()}
                    </th>
                    {table.attempts.map((attempt) => (
                      <td
                        key={attempt.id}
                        className="label-mono py-4 text-center text-soft tabular-nums"
                      >
                        {attempt.score}/{attempt.maxScore}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section className="flex flex-col gap-4">
            <h2 className="type-heading-sm">{m.learning_quiz_answers()}</h2>
            <GradedAnswers answers={table.latestResults} />
          </section>
          <div>{takeQuiz}</div>
        </div>
      )}
    </>
  )
}

function AttemptCell({ cell }: { cell: AttemptCell }) {
  const mark = cell === 'correct' ? '✓' : cell === 'incorrect' ? '✕' : '-'
  const srText =
    cell === 'correct'
      ? m.learning_attempts_cell_correct()
      : cell === 'incorrect'
        ? m.learning_attempts_cell_incorrect()
        : m.learning_attempts_missing()
  return (
    <td
      className={cn(
        'py-4 text-center',
        cell === 'correct' && 'text-correct',
        cell === 'incorrect' && 'text-ink',
        cell === 'missing' && 'text-faint',
      )}
    >
      <span aria-hidden>{mark}</span>
      <span className="sr-only">{srText}</span>
    </td>
  )
}
