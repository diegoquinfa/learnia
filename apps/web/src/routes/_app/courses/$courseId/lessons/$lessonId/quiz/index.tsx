import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { loadCourse, lessonQuery } from '#/features/learning/queries'
import { QuizPage } from '#/features/learning/quiz/quiz-page'
import { LearningError, ReadingPending } from '#/features/learning/states'
import { pageTitle } from '#/shared/lib/page-title'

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
