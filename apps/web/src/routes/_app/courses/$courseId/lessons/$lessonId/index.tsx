import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { LessonPage } from '#/features/learning/lesson/lesson-page'
import { loadCourse, lessonQuery, noteQuery } from '#/features/learning/queries'
import { LearningError, ReadingPending } from '#/features/learning/states'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/')({
  staticData: { reading: true },
  loader: ({ context: { queryClient }, params: { courseId, lessonId } }) =>
    Promise.all([
      loadCourse(queryClient, courseId),
      queryClient.ensureQueryData(lessonQuery(courseId, lessonId)),
      queryClient.ensureQueryData(noteQuery(courseId, lessonId)),
    ]),
  head: ({ loaderData }) => pageTitle(loaderData?.[1].title ?? m.common_lesson()),
  component: RouteComponent,
  pendingComponent: ReadingPending,
  errorComponent: LearningError,
})

function RouteComponent() {
  const params = Route.useParams()
  return <LessonPage key={params.lessonId} {...params} />
}
