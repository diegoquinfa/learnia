import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { rowsClass, Section } from '#/shared/ui/page'
import type { Overview } from '../api/courses.queries'

const LIMIT = 4

/** Quizzes whose latest attempt has a mistake, weakest first. */
export function QuizzesToReview({ courses, review }: Pick<Overview, 'courses' | 'review'>) {
  if (review.length === 0) return null
  const shown = review.slice(0, LIMIT)
  return (
    <Section
      title={m.learning_review_title()}
      action={
        review.length > LIMIT ? (
          <span className="label-mono text-muted-foreground tabular-nums">
            {m.learning_review_shown({ shown: LIMIT, total: review.length })}
          </span>
        ) : null
      }
    >
      <ul className={rowsClass}>
        {shown.map((quiz) => (
          <li key={quiz.lessonId}>
            <Link
              to="/courses/$courseId/lessons/$lessonId/quiz/attempts"
              params={{ courseId: quiz.courseId, lessonId: quiz.lessonId }}
              className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-6 py-4 md:py-5"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="label-mono text-muted-foreground">
                  {courses.find(({ id }) => id === quiz.courseId)?.title}
                </span>
                <span className="text-base break-words transition-transform group-hover:translate-x-1 sm:type-heading-sm">
                  {quiz.title}
                </span>
              </span>
              <span className="flex items-baseline gap-4">
                <span className="type-heading tabular-nums">
                  <span className="sr-only">{m.learning_quiz_score()}: </span>
                  {quiz.score}
                  <span className="text-muted-foreground"> / {quiz.maxScore}</span>
                </span>
                <span aria-hidden className="text-faint transition-colors group-hover:text-signal">
                  →
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}
