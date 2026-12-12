import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { loadCourse } from '#/features/learning/api/courses.queries'
import { lessonQuery } from '#/features/learning/api/lessons.queries'
import { QuizAttempts } from '#/features/learning/components/quiz-attempts'
import { ReadingBreadcrumb } from '#/features/learning/components/reading-breadcrumb'
import { ReadingPage } from '#/features/learning/components/reading-page'
import { LearningError, NoQuiz, ReadingPending } from '#/features/learning/components/states'
import { pageTitle } from '#/shared/lib/page-title'
import { Page } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/quiz/attempts')({
  staticData: { reading: true },
  loader: ({ context: { queryClient }, params: { courseId, lessonId } }) =>
    Promise.all([
      loadCourse(queryClient, courseId),
      queryClient.ensureQueryData(lessonQuery(courseId, lessonId)),
    ]),
  head: ({ loaderData }) => {
    const lesson = loaderData?.[1]
    const name = lesson?.quiz?.title ?? lesson?.title
    const attempts = m.learning_attempts_title()
    return pageTitle(name ? `${attempts}: ${name}` : attempts)
  },
  component: RouteComponent,
  pendingComponent: ReadingPending,
  errorComponent: LearningError,
})

function RouteComponent() {
  const params = Route.useParams()
  return <AttemptsPage key={params.lessonId} {...params} />
}

function AttemptsPage(params: { courseId: string; lessonId: string }) {
  const { data: lesson } = useSuspenseQuery(lessonQuery(params.courseId, params.lessonId))
  return (
    <ReadingPage>
      <Page>
        <div className="pb-8">
          <ReadingBreadcrumb
            courseId={params.courseId}
            current={{ kind: 'quiz', lessonId: params.lessonId }}
          />
        </div>
        <div className="max-w-prose md:text-lg">
          {/* The API answers 404 for the attempts of a lesson without a quiz. */}
          {lesson.quiz ? (
            <QuizAttempts {...params} quizTitle={lesson.quiz.title} />
          ) : (
            <NoQuiz {...params} title={lesson.title} />
          )}
        </div>
      </Page>
    </ReadingPage>
  )
}
