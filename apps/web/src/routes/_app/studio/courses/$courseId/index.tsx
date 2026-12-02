import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { CourseEditorPage } from '#/features/studio/course/course-editor-page'
import { courseQuery } from '#/features/studio/queries'
import { EditorPending, StudioError } from '#/features/studio/status'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/studio/courses/$courseId/')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(courseQuery(params.courseId)),
  head: ({ loaderData }) => pageTitle(loaderData?.course.title ?? m.common_nav_studio()),
  pendingComponent: () => (
    <EditorPending sections={[m.studio_section_content(), m.studio_section_details()]} />
  ),
  errorComponent: StudioError,
  component: CourseEditor,
})

function CourseEditor() {
  const { courseId } = Route.useParams()
  return <CourseEditorPage key={courseId} courseId={courseId} />
}
