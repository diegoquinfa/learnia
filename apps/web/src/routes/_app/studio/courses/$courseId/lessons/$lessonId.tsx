import { createFileRoute } from '@tanstack/react-router'
import { courseQuery, lessonQuery } from '#/features/studio/api'
import { LessonEditorPage } from '#/features/studio/lesson-editor-page'
import { StudioError } from '#/features/studio/status'

export const Route = createFileRoute('/_app/studio/courses/$courseId/lessons/$lessonId')({
  loader: ({ context, params: { courseId, lessonId } }) =>
    Promise.all([
      context.queryClient.ensureQueryData(courseQuery(courseId)),
      context.queryClient.ensureQueryData(lessonQuery(courseId, lessonId)),
    ]),
  errorComponent: StudioError,
  component: LessonEditor,
})

function LessonEditor() {
  const { courseId, lessonId } = Route.useParams()
  return <LessonEditorPage key={lessonId} courseId={courseId} lessonId={lessonId} />
}
