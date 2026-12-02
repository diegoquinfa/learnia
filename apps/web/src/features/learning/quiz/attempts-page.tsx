import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ClientOnly, Link } from '@tanstack/react-router'
import { ChevronDownIcon } from 'lucide-react'
import { getLocale } from '#/shared/i18n/locale'
import { Button } from '#/shared/ui/button'
import { EmptyState } from '#/shared/ui/feedback'
import { Page, PageHeader, rowsClass } from '#/shared/ui/page'
import { ReadingPage } from '../course/reading-page'
import { attemptsQuery, lessonQuery, type QuizAttempt } from '../queries'
import { GradedAnswers } from './graded-answers'
import { NoQuiz } from './quiz-page'

type LessonIds = { courseId: string; lessonId: string }

export function AttemptsPage(params: LessonIds) {
  const { data: lesson } = useSuspenseQuery(
    lessonQuery(params.courseId, params.lessonId),
  )
  return (
    <ReadingPage
      courseId={params.courseId}
      open={{ kind: 'quiz', lessonId: params.lessonId }}
    >
      <Page>
        <div className="max-w-prose md:text-lg">
          {/* The API answers 404 for the attempts of a lesson without a quiz. */}
          {lesson.quiz ? (
            <Attempts {...params} quizTitle={lesson.quiz.title} />
          ) : (
            <NoQuiz {...params} title={lesson.title} />
          )}
        </div>
      </Page>
    </ReadingPage>
  )
}

function Attempts({ quizTitle, ...params }: LessonIds & { quizTitle: string }) {
  const { data } = useSuspenseQuery(attemptsQuery(params.courseId, params.lessonId))
  const { attempts } = data
  const takeQuiz = (
    <Button asChild>
      <Link to="/courses/$courseId/lessons/$lessonId/quiz" params={params}>
        {attempts.length === 0 ? m.learning_start_quiz() : m.learning_quiz_retry()}
      </Link>
    </Button>
  )
  return (
    <>
      <PageHeader title={m.learning_attempts_title()} meta={quizTitle} />
      {attempts.length === 0 ? (
        <EmptyState title={m.learning_attempts_none_title()} action={takeQuiz}>
          {m.learning_attempts_none_body()}
        </EmptyState>
      ) : (
        <div className="flex flex-col items-start gap-8">
          <ol reversed className={`${rowsClass} w-full`}>
            {attempts.map((attempt, index) => (
              <li key={attempt.id}>
                <Attempt attempt={attempt} number={attempts.length - index} />
              </li>
            ))}
          </ol>
          {takeQuiz}
        </div>
      )}
    </>
  )
}

function Attempt({ attempt, number }: { attempt: QuizAttempt; number: number }) {
  const summary = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-base">{m.learning_attempts_number({ number })}</h2>
        <span className="label-mono text-muted-foreground">
          {/* The server does not know the visitor's time zone. */}
          <ClientOnly fallback={'\u00a0'}>
            <AttemptDate value={attempt.createdAt} />
          </ClientOnly>
        </span>
      </span>
      <span className="type-heading-sm tabular-nums">
        {m.learning_quiz_score_value({ score: attempt.score, max: attempt.maxScore })}
      </span>
    </>
  )
  // The spacer keeps the scores aligned with the rows that expand.
  if (!attempt.results) {
    return (
      <div className="flex items-center gap-4 py-5">
        {summary}
        <span className="size-4" />
      </div>
    )
  }
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-4 py-5 [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronDownIcon
          aria-hidden
          className="size-4 text-muted-foreground transition group-open:rotate-180 group-hover:text-ink"
        />
      </summary>
      <div className="pb-8">
        <GradedAnswers answers={attempt.results} />
      </div>
    </details>
  )
}

function AttemptDate({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {new Intl.DateTimeFormat(getLocale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(value))}
    </time>
  )
}
