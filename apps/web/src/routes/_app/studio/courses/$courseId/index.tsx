import { createFileRoute } from '@tanstack/react-router'
import { courseQuery } from '#/features/studio/api'
import { CourseEditorPage } from '#/features/studio/course-editor-page'
import { StudioError } from '#/features/studio/status'

export const Route = createFileRoute('/_app/studio/courses/$courseId/')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(courseQuery(params.courseId)),
  errorComponent: StudioError,
  component: CourseEditor,
})

function CourseEditor() {
  const { courseId } = Route.useParams()
  return <CourseEditorPage key={courseId} courseId={courseId} />
}
