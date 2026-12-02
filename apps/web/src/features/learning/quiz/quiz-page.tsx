import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { Page, PageHeader } from '#/shared/ui/page'
import { ReadingPage } from '../course/reading-page'
import { StepNav } from '../course/step-nav'
import {
  courseQuery,
  invalidateLearning,
  lessonPath,
  lessonQuery,
  type Lesson,
  type QuizQuestion,
  type QuizResult,
} from '../queries'
import { collectAnswers } from './quiz-answers'
import { QuizResults } from './quiz-results'

type LessonIds = { courseId: string; lessonId: string }

/** Key it by lesson id. */
export function QuizPage({ courseId, lessonId }: LessonIds) {
  const { data: outline } = useSuspenseQuery(courseQuery(courseId))
  const { data: lesson } = useSuspenseQuery(lessonQuery(courseId, lessonId))
  // The questions as answered: an edit while reading the results must not relabel them.
  const [finished, setFinished] = useState<{
    questions: QuizQuestion[]
    result: QuizResult
  }>()
  const current = { kind: 'quiz', lessonId } as const
  return (
    <ReadingPage courseId={courseId} open={current}>
      <Page>
        <div className="flex max-w-prose flex-col gap-12 md:text-lg">
          {finished ? (
            <QuizResults
              courseId={courseId}
              lessonId={lessonId}
              {...finished}
              onRetry={() => {
                setFinished(undefined)
                // The retry button goes away with the results.
                document.getElementById('content')?.focus()
                window.scrollTo({ top: 0 })
              }}
            />
          ) : lesson.quiz ? (
            <QuizForm
              courseId={courseId}
              lessonId={lessonId}
              quiz={lesson.quiz}
              onFinish={(result, questions) => setFinished({ result, questions })}
            />
          ) : (
            <NoQuiz courseId={courseId} lessonId={lessonId} title={lesson.title} />
          )}
          {lesson.quiz ? (
            <StepNav courseId={courseId} modules={outline.modules} current={current} />
          ) : null}
        </div>
      </Page>
    </ReadingPage>
  )
}

export function NoQuiz({ title, ...params }: LessonIds & { title: string }) {
  return (
    <div>
      <PageHeader title={title} />
      <EmptyState
        title={m.learning_quiz_none_title()}
        action={
          <Button asChild variant="outline">
            <Link to="/courses/$courseId/lessons/$lessonId" params={params}>
              {m.learning_quiz_back_to_lesson()}
            </Link>
          </Button>
        }
      />
    </div>
  )
}

function QuizForm({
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
  const mutationKey = ['quiz-submit', lessonId]
  const submit = useMutation({
    mutationKey,
    mutationFn: (answers: number[]) =>
      api.post<QuizResult>(`${lessonPath(courseId, lessonId)}/quiz/attempts`, {
        answers,
      }),
    onSuccess: (result) => {
      onFinish(result, quiz.questions)
      void invalidateLearning(queryClient)
    },
  })
  const count = quiz.questions.length
  return (
    <div>
      <PageHeader
        title={quiz.title}
        meta={count === 1 ? m.learning_quiz_meta_one() : m.learning_quiz_meta({ count })}
      />
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-12"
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
          const fieldsets = form.current?.querySelectorAll('fieldset')
          fieldsets?.item(outcome.missing)?.querySelector('input')?.focus()
        }}
      >
        {quiz.questions.map((question, index) => (
          <fieldset
            key={question.id}
            className="flex min-w-0 flex-col"
            aria-describedby={missing === index ? 'quiz-missing' : undefined}
          >
            <legend className="pb-4">
              <span className="label-mono block pb-2 text-muted-foreground">
                {m.learning_quiz_question({ number: index + 1 })}
              </span>
              <span className="type-heading-sm block break-words">{question.prompt}</span>
            </legend>
            <div className="divide-y divide-line border-y border-line">
              {question.options.map((option, optionIndex) => (
                <label
                  // Options are plain text and may repeat.
                  // oxlint-disable-next-line react/no-array-index-key
                  key={optionIndex}
                  className="flex min-h-12 cursor-pointer items-center gap-4 py-3 text-base text-soft transition-colors hover:text-ink has-checked:text-ink"
                >
                  <input
                    type="radio"
                    name={question.id}
                    className="size-4 shrink-0 appearance-none rounded-full border border-muted-foreground transition-colors checked:border-5 checked:border-ink"
                    checked={selected[question.id] === optionIndex}
                    onChange={() => {
                      setSelected({ ...selected, [question.id]: optionIndex })
                      if (missing === index) setMissing(undefined)
                    }}
                  />
                  <span className="min-w-0 break-words">{option}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {missing === undefined ? null : (
          <div id="quiz-missing">
            <InlineError>
              {m.learning_quiz_unanswered({ number: missing + 1 })}
            </InlineError>
          </div>
        )}
        {submit.error ? <InlineError error={submit.error} /> : null}
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            // Not `disabled`: that would drop keyboard focus when the request fails.
            aria-disabled={submit.isPending}
            aria-busy={submit.isPending}
          >
            {m.learning_quiz_submit()}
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
      </form>
    </div>
  )
}
