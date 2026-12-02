import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { Markdown } from '#/shared/ui/markdown'
import { Page, PageHeader } from '#/shared/ui/page'
import { canEdit } from '../course/course-page'
import { ReadingPage } from '../course/reading-page'
import { StepNav } from '../course/step-nav'
import {
  courseQuery,
  invalidateLearning,
  lessonPath,
  lessonQuery,
  progressQuery,
} from '../queries'
import { TutorPanel } from '../tutor/tutor-panel'
import { LessonNote } from './lesson-note'

type LessonIds = { courseId: string; lessonId: string }

/** Key it by lesson id: the note draft and the tutor conversation belong to one lesson. */
export function LessonPage({ courseId, lessonId }: LessonIds) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data: outline } = useSuspenseQuery(courseQuery(courseId))
  const { data: lesson } = useSuspenseQuery(lessonQuery(courseId, lessonId))
  const [tutorOpen, setTutorOpen] = useState(false)
  const current = { kind: 'lesson', lessonId } as const
  const module = outline.modules.find(({ lessons }) =>
    lessons.some(({ id }) => id === lessonId),
  )
  return (
    <ReadingPage courseId={courseId} open={current}>
      {/* The open tutor sits beside the text on large screens, never over it. */}
      <Page className={cn(tutorOpen && 'lg:pr-96 xl:pr-96')}>
        <article className="max-w-prose md:text-lg">
          <PageHeader title={lesson.title} meta={module?.title} />
          <div className="flex flex-wrap items-center gap-3 pb-10">
            <TutorPanel
              courseId={courseId}
              lessonId={lessonId}
              available={me.capabilities.hasInAppAi}
              open={tutorOpen}
              onOpenChange={setTutorOpen}
            />
            {canEdit(me, outline.myRole) ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/studio/courses/$courseId" params={{ courseId }}>
                  {m.learning_edit_in_studio()}
                </Link>
              </Button>
            ) : null}
          </div>
          {lesson.contentMarkdown.trim() ? (
            <Markdown>{lesson.contentMarkdown}</Markdown>
          ) : (
            <p className="text-base text-muted-foreground">
              {m.learning_lesson_empty()}
            </p>
          )}
        </article>
        <div className="flex max-w-prose flex-col gap-12 pt-12 md:text-lg">
          <CompleteButton courseId={courseId} lessonId={lessonId} />
          <StepNav courseId={courseId} modules={outline.modules} current={current} />
          <LessonNote courseId={courseId} lessonId={lessonId} />
        </div>
      </Page>
    </ReadingPage>
  )
}

function CompleteButton({ courseId, lessonId }: LessonIds) {
  const queryClient = useQueryClient()
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const completed = progress.completedLessonIds.includes(lessonId)
  const mutationKey = ['lesson-progress', lessonId]
  const toggle = useMutation({
    mutationKey,
    mutationFn: () =>
      api.put(`${lessonPath(courseId, lessonId)}/progress`, { completed: !completed }),
    onSuccess: () => invalidateLearning(queryClient),
  })
  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {completed ? (
          <span role="status" className="text-base text-correct">
            <span aria-hidden>✓ </span>
            {m.learning_completed()}
          </span>
        ) : null}
        <Button
          variant={completed ? 'ghost' : 'primary'}
          // Not `disabled`: that would drop keyboard focus to the page.
          aria-disabled={toggle.isPending}
          aria-busy={toggle.isPending}
          onClick={() => {
            // The cache knows at once; `isPending` waits for the next render.
            if (!queryClient.isMutating({ mutationKey })) toggle.mutate()
          }}
        >
          {completed ? m.learning_mark_incomplete() : m.learning_mark_completed()}
        </Button>
      </div>
      {toggle.error ? <InlineError error={toggle.error} /> : null}
    </div>
  )
}
