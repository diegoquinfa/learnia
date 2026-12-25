import { m } from '@learnia/i18n/messages'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery } from '#/features/learning/api/courses.queries'
import { lessonQuery } from '#/features/learning/api/lessons.queries'
import { ReadingPending } from '#/features/learning/components/states'
import { loadLessonEditor, useRefresh } from '#/features/studio/api/courses.queries'
import { lessonDraftQuery } from '#/features/studio/api/writing.queries'
import { EditorBreadcrumb } from '#/features/studio/components/editor-breadcrumb'
import { LessonForm } from '#/features/studio/components/lesson-form'
import { StudioError, StudioForbidden } from '#/features/studio/components/status'
import { UnsavedGuard } from '#/features/studio/components/unsaved-guard'
import { coursePermissions } from '#/features/studio/lib/rules'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { PathStop } from '#/shared/ui/path'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/edit')({
  staticData: { reading: true },
  loader: async ({ context: { queryClient }, params: { courseId, lessonId } }) => {
    const [data] = await Promise.all([
      loadLessonEditor(queryClient, courseId, lessonId),
      // The lesson can be edited without knowing whether the AI left a draft.
      queryClient.prefetchQuery(lessonDraftQuery(courseId, lessonId)),
    ])
    return data
  },
  head: ({ loaderData }) => pageTitle(loaderData?.[1].title ?? m.common_lesson()),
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
  const { data: written } = useQuery(lessonDraftQuery(courseId, lessonId))
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [dirty, setDirty] = useState(false)

  if (!coursePermissions(me.user.instanceRole, outline.myRole).canEdit) return <StudioForbidden />
  const params = { courseId, lessonId }
  const count = lesson.quiz?.questions.length

  return (
    <>
      <UnsavedGuard when={dirty} />
      <h1 className="sr-only">{m.learning_edit_named({ title: lesson.title })}</h1>
      <LessonForm
        {...params}
        lesson={lesson}
        written={written?.draft}
        userId={me.user.id}
        hasAi={me.capabilities.hasInAppAi}
        context={{
          courseTitle: outline.course.title,
          brief: outline.brief,
          outline: outline.modules,
          lessonTitle: lesson.title,
        }}
        onDirtyChange={setDirty}
        header={<EditorBreadcrumb {...params} outline={outline} />}
      >
        <Link
          to="/courses/$courseId/lessons/$lessonId/quiz/edit"
          params={params}
          className="group flex items-center gap-4 border border-line p-5 transition-colors hover:bg-surface"
        >
          <PathStop kind="quiz" state={lesson.quiz ? 'done' : 'todo'} />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm break-words">
              {lesson.quiz ? lesson.quiz.title : m.studio_quiz_create()}
            </span>
            {count === undefined ? null : (
              <span className="label-mono text-muted-foreground">
                {`${m.common_quiz()} · `}
                {count === 1 ? m.learning_quiz_meta_one() : m.learning_quiz_meta({ count })}
              </span>
            )}
          </span>
          <span aria-hidden className="text-muted-foreground group-hover:text-ink">
            →
          </span>
        </Link>
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
          <Button asChild variant="link" size="inline">
            <Link to="/courses/$courseId/lessons/$lessonId" params={params}>
              {m.studio_view_lesson()} <span aria-hidden>→</span>
            </Link>
          </Button>
          <ConfirmDialog
            destructive
            trigger={
              <Button variant="link" size="inline" className="text-destructive">
                {m.studio_section_delete()}
                <span className="sr-only">{`: ${lesson.title}`}</span>
              </Button>
            }
            copy={{
              title: m.studio_delete_named({ name: lesson.title }),
              description: m.studio_lesson_delete_body(),
              confirm: m.studio_lesson_delete(),
            }}
            onConfirm={async () => {
              await api.delete(`/courses/${courseId}/lessons/${lessonId}`)
              // Leave first: refreshing here would refetch a lesson that is gone.
              await navigate({
                to: '/courses/$courseId/edit',
                params: { courseId },
                ignoreBlocker: true,
              })
              await refresh()
            }}
          />
        </footer>
      </LessonForm>
    </>
  )
}
