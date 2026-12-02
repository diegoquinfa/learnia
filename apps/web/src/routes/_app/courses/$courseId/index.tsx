import { createFileRoute } from '@tanstack/react-router'
import { CoursePage } from '#/features/learning/course-page'
import { loadCourse } from '#/features/learning/queries'
import { LearningError, ListPending } from '#/features/learning/states'

export const Route = createFileRoute('/_app/courses/$courseId/')({
  loader: ({ context, params }) => loadCourse(context.queryClient, params.courseId),
  component: () => <CoursePage courseId={Route.useParams().courseId} />,
  pendingComponent: ListPending,
  errorComponent: LearningError,
})
