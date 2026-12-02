import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { Page, PageHeader, Section } from '#/shared/ui/page'
import { coursePermissions } from '../course/rules'
import { courseQuery, lessonQuery, useRefresh } from '../queries'
import { StudioForbidden } from '../status'
import { UnsavedGuard } from '../unsaved-guard'
import { LessonForm } from './lesson-form'
import { QuizForm } from './quiz-form'

export function LessonEditorPage({
  courseId,
  lessonId,
}: {
  courseId: string
  lessonId: string
}) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data: outline } = useSuspenseQuery(courseQuery(courseId))
  const { data: lesson } = useSuspenseQuery(lessonQuery(courseId, lessonId))
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [lessonDirty, setLessonDirty] = useState(false)
  const [quizDirty, setQuizDirty] = useState(false)
  const can = coursePermissions(me.user.instanceRole, outline.myRole)

  if (!can.canEdit) return <StudioForbidden />
  const ids = { courseId, lessonId }
  const shared = {
    ...ids,
    lesson,
    hasAi: me.capabilities.hasInAppAi,
    context: {
      courseTitle: outline.course.title,
      outline: outline.modules,
      lessonTitle: lesson.title,
    },
  }

  return (
    <Page>
      <UnsavedGuard when={lessonDirty || quizDirty} />
      <PageHeader
        title={lesson.title}
        meta={
          <Link
            to="/studio/courses/$courseId"
            params={{ courseId }}
            className="hover:text-ink"
          >
            <span aria-hidden>← </span>
            {outline.course.title}
          </Link>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/courses/$courseId/lessons/$lessonId" params={ids}>
                {m.studio_view_lesson()}
              </Link>
            </Button>
            <ConfirmDialog
              destructive
              trigger={<Button variant="destructive">{m.studio_lesson_delete()}</Button>}
              copy={{
                title: m.studio_delete_named({ name: lesson.title }),
                description: m.studio_lesson_delete_body(),
                confirm: m.studio_lesson_delete(),
              }}
              onConfirm={async () => {
                await api.delete(`/courses/${courseId}/lessons/${lessonId}`)
                // Leave first: refreshing here would refetch a lesson that is gone.
                await navigate({
                  to: '/studio/courses/$courseId',
                  params: { courseId },
                  ignoreBlocker: true,
                })
                await refresh()
              }}
            />
          </>
        }
      />
      <Section index={1} title={m.common_lesson()}>
        <LessonForm {...shared} onDirtyChange={setLessonDirty} />
      </Section>
      <Section index={2} title={m.common_quiz()}>
        <QuizForm {...shared} onDirtyChange={setQuizDirty} />
      </Section>
    </Page>
  )
}
