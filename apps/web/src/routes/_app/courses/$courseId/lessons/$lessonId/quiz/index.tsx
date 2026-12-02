import { createFileRoute } from '@tanstack/react-router'
import { QuizPage } from '#/features/learning/quiz-page'
import { loadCourse, lessonQuery } from '#/features/learning/queries'
import { LearningError, ReadingPending } from '#/features/learning/states'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/quiz/')({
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
  return <QuizPage key={params.lessonId} {...params} />
}
