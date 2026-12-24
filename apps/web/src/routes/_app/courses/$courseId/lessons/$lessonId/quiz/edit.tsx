import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { ReadingPending } from '#/features/learning/components/states'
import { courseQuery } from '#/features/studio/api/courses.queries'
import { lessonQuery } from '#/features/studio/api/lessons.queries'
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
    Promise.all([
      context.queryClient.ensureQueryData(courseQuery(courseId)),
      context.queryClient.ensureQueryData(lessonQuery(courseId, lessonId)),
    ]),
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
          outline: outline.modules,
          lessonTitle: lesson.title,
        }}
        onDirtyChange={setDirty}
        header={<EditorBreadcrumb {...params} outline={outline} quiz />}
      />
    </>
  )
}
