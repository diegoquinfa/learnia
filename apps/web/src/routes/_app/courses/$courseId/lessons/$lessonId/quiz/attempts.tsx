import { createFileRoute } from '@tanstack/react-router'
import { AttemptsPage } from '#/features/learning/attempts-page'
import { loadCourse, lessonQuery } from '#/features/learning/queries'
import { LearningError, ReadingPending } from '#/features/learning/states'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/quiz/attempts')({
  staticData: { reading: true },
  loader: ({ context: { queryClient }, params: { courseId, lessonId } }) =>
    Promise.all([
      loadCourse(queryClient, courseId),
      queryClient.ensureQueryData(lessonQuery(courseId, lessonId)),
    ]),
  component: RouteComponent,
  pendingComponent: ReadingPending,
  errorComponent: LearningError,
})

function RouteComponent() {
  const params = Route.useParams()
  return <AttemptsPage key={params.lessonId} {...params} />
}
