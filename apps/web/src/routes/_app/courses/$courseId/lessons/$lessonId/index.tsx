import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery, loadCourse } from '#/features/learning/api/courses.queries'
import { lessonQuery, noteQuery } from '#/features/learning/api/lessons.queries'
import { LessonCompleteButton } from '#/features/learning/components/lesson-complete-button'
import { LessonNote } from '#/features/learning/components/lesson-note'
import { ReadingPage } from '#/features/learning/components/reading-page'
import { LearningError, ReadingPending } from '#/features/learning/components/states'
import { StepNav } from '#/features/learning/components/step-nav'
import { TutorPanel } from '#/features/learning/components/tutor-panel'
import { canEdit } from '#/features/learning/lib/course-access'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { Markdown } from '#/shared/ui/markdown'
import { Page, PageHeader } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/')({
  staticData: { reading: true },
  loader: ({ context: { queryClient }, params: { courseId, lessonId } }) =>
    Promise.all([
      loadCourse(queryClient, courseId),
      queryClient.ensureQueryData(lessonQuery(courseId, lessonId)),
      queryClient.ensureQueryData(noteQuery(courseId, lessonId)),
    ]),
  head: ({ loaderData }) => pageTitle(loaderData?.[1].title ?? m.common_lesson()),
  component: RouteComponent,
  pendingComponent: ReadingPending,
  errorComponent: LearningError,
})

function RouteComponent() {
  const params = Route.useParams()
  // The note draft and tutor conversation belong to one lesson.
  return <LessonPage key={params.lessonId} {...params} />
}

function LessonPage({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data: outline } = useSuspenseQuery(courseQuery(courseId))
  const { data: lesson } = useSuspenseQuery(lessonQuery(courseId, lessonId))
  const [tutorOpen, setTutorOpen] = useState(false)
  const current = { kind: 'lesson', lessonId } as const
  const module = outline.modules.find(({ lessons }) => lessons.some(({ id }) => id === lessonId))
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
            <p className="text-base text-muted-foreground">{m.learning_lesson_empty()}</p>
          )}
        </article>
        <div className="flex max-w-prose flex-col gap-12 pt-12 md:text-lg">
          <LessonCompleteButton courseId={courseId} lessonId={lessonId} />
          <StepNav courseId={courseId} modules={outline.modules} current={current} />
          <LessonNote courseId={courseId} lessonId={lessonId} />
        </div>
      </Page>
    </ReadingPage>
  )
}
