import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { LessonEditorPage } from '#/features/studio/lesson/lesson-editor-page'
import { courseQuery, lessonQuery } from '#/features/studio/queries'
import { EditorPending, StudioError } from '#/features/studio/status'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/studio/courses/$courseId/lessons/$lessonId')({
  loader: ({ context, params: { courseId, lessonId } }) =>
    Promise.all([
      context.queryClient.ensureQueryData(courseQuery(courseId)),
      context.queryClient.ensureQueryData(lessonQuery(courseId, lessonId)),
    ]),
  head: ({ loaderData }) => pageTitle(loaderData?.[1].title ?? m.common_nav_studio()),
  pendingComponent: () => (
    <EditorPending sections={[m.common_lesson(), m.common_quiz()]} />
  ),
  errorComponent: StudioError,
  component: LessonEditor,
})

function LessonEditor() {
  const { courseId, lessonId } = Route.useParams()
  return <LessonEditorPage key={lessonId} courseId={courseId} lessonId={lessonId} />
}
