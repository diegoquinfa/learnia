import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { CoursePage } from '#/features/learning/course/course-page'
import { loadCourse } from '#/features/learning/queries'
import { LearningError, ListPending } from '#/features/learning/states'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/courses/$courseId/')({
  loader: ({ context, params }) => loadCourse(context.queryClient, params.courseId),
  head: ({ loaderData }) =>
    pageTitle(loaderData?.[0].course.title ?? m.common_course()),
  component: () => <CoursePage courseId={Route.useParams().courseId} />,
  pendingComponent: ListPending,
  errorComponent: LearningError,
})
