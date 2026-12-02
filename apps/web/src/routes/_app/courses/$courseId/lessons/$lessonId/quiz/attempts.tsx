import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { loadCourse, lessonQuery } from '#/features/learning/queries'
import { AttemptsPage } from '#/features/learning/quiz/attempts-page'
import { LearningError, ReadingPending } from '#/features/learning/states'
import { pageTitle } from '#/shared/lib/page-title'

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
