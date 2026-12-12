import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery, loadCourse } from '#/features/learning/api/courses.queries'
import { lessonQuery, type QuizQuestion } from '#/features/learning/api/lessons.queries'
import type { QuizResult } from '#/features/learning/api/quizzes.queries'
import { QuizForm } from '#/features/learning/components/quiz-form'
import { QuizResults } from '#/features/learning/components/quiz-results'
import { ReadingBreadcrumb } from '#/features/learning/components/reading-breadcrumb'
import { ReadingPage } from '#/features/learning/components/reading-page'
import { LearningError, NoQuiz, ReadingPending } from '#/features/learning/components/states'
import { StepNav } from '#/features/learning/components/step-nav'
import { pageTitle } from '#/shared/lib/page-title'
import { Page } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/quiz/')({
  staticData: { reading: true },
  loader: ({ context: { queryClient }, params: { courseId, lessonId } }) =>
    Promise.all([
      loadCourse(queryClient, courseId),
      queryClient.ensureQueryData(lessonQuery(courseId, lessonId)),
    ]),
  head: ({ loaderData }) => {
    const lesson = loaderData?.[1]
    return pageTitle(lesson?.quiz?.title ?? lesson?.title ?? m.common_quiz())
  },
  component: RouteComponent,
  pendingComponent: ReadingPending,
  errorComponent: LearningError,
})

function RouteComponent() {
  const params = Route.useParams()
  return <QuizPage key={params.lessonId} {...params} />
}

function QuizPage({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { data: outline } = useSuspenseQuery(courseQuery(courseId))
  const { data: lesson } = useSuspenseQuery(lessonQuery(courseId, lessonId))
  // The questions as answered: an edit while reading the results must not relabel them.
  const [finished, setFinished] = useState<{
    questions: QuizQuestion[]
    result: QuizResult
  }>()
  const current = { kind: 'quiz', lessonId } as const
  return (
    <ReadingPage>
      <Page>
        <div className="pb-8">
          <ReadingBreadcrumb courseId={courseId} current={current} />
        </div>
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
