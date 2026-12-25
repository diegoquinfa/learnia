import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery } from '#/features/learning/api/courses.queries'
import { lessonQuery } from '#/features/learning/api/lessons.queries'
import { ReadingPending } from '#/features/learning/components/states'
import { loadLessonEditor } from '#/features/studio/api/courses.queries'
import { EditorBreadcrumb } from '#/features/studio/components/editor-breadcrumb'
import { QuizForm } from '#/features/studio/components/quiz-form'
import { StudioError, StudioForbidden } from '#/features/studio/components/status'
import { UnsavedGuard } from '#/features/studio/components/unsaved-guard'
import { coursePermissions } from '#/features/studio/lib/rules'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/quiz/edit')({
  staticData: { reading: true },
  loader: ({ context, params: { courseId, lessonId } }) =>
    loadLessonEditor(context.queryClient, courseId, lessonId),
  head: ({ loaderData }) => {
    const lesson = loaderData?.[1]
    return pageTitle(lesson?.quiz?.title ?? lesson?.title ?? m.common_quiz())
  },
  pendingComponent: ReadingPending,
  errorComponent: StudioError,
  component: RouteComponent,
})

function RouteComponent() {
  const params = Route.useParams()
  return <EditPage key={params.lessonId} {...params} />
}

function EditPage({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data: outline } = useSuspenseQuery(courseQuery(courseId))
  const { data: lesson } = useSuspenseQuery(lessonQuery(courseId, lessonId))
  const [dirty, setDirty] = useState(false)

  if (!coursePermissions(me.user.instanceRole, outline.myRole).canEdit) return <StudioForbidden />
  const params = { courseId, lessonId }

  return (
    <>
      <UnsavedGuard when={dirty} />
      <h1 className="sr-only">
        {m.learning_edit_named({ title: lesson.quiz?.title ?? lesson.title })}
      </h1>
      <QuizForm
        {...params}
        lesson={lesson}
        hasAi={me.capabilities.hasInAppAi}
        context={{
          courseTitle: outline.course.title,
          brief: outline.brief,
          objective: lesson.objective,
          outline: outline.modules,
          lessonTitle: lesson.title,
        }}
        onDirtyChange={setDirty}
        header={<EditorBreadcrumb {...params} outline={outline} quiz />}
      />
    </>
  )
}
