import { projectLesson, type TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { courseQuery, loadCourse, progressQuery } from '#/features/learning/api/courses.queries'
import { lessonQuery, noteQuery } from '#/features/learning/api/lessons.queries'
import { CourseOutline } from '#/features/learning/components/course-outline'
import { LessonCompleteButton } from '#/features/learning/components/lesson-complete-button'
import { LessonNote } from '#/features/learning/components/lesson-note'
import { LessonPassages, type PassageAction } from '#/features/learning/components/lesson-passages'
import { ReadingBreadcrumb } from '#/features/learning/components/reading-breadcrumb'
import { ReadingPage } from '#/features/learning/components/reading-page'
import { LearningError, ReadingPending } from '#/features/learning/components/states'
import { StepNav } from '#/features/learning/components/step-nav'
import { TutorPanel, type TutorAction } from '#/features/learning/components/tutor-panel'
import { canEdit } from '#/features/learning/lib/course-access'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { Page } from '#/shared/ui/page'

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
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const [tutorOpen, setTutorOpen] = useState(false)
  const [action, setAction] = useState<TutorAction>()
  const [returnTurnId, setReturnTurnId] = useState<string>()
  const [viewport, setViewport] = useState<TutorFocus>()
  const [source, setSource] = useState<TutorFocus>()
  const [sourceTurnId, setSourceTurnId] = useState<string>()
  const [quote, setQuote] = useState<string>()
  const projection = useMemo(() => projectLesson(lesson.contentMarkdown), [lesson.contentMarkdown])
  const available = me.capabilities.hasInAppAi
  const current = { kind: 'lesson', lessonId } as const

  const changeTutorOpen = (open: boolean) => {
    setTutorOpen(open)
    // Opening returns to the tutor, so a source jump is over; a closed panel holds no pending action.
    if (open) setSource(undefined)
    else {
      setAction(undefined)
      setReturnTurnId(undefined)
    }
  }
  return (
    <ReadingPage>
      {/* The open tutor sits beside the text on large screens, never over it. */}
      <Page className={cn(tutorOpen && 'lg:pr-96 xl:pr-96')}>
        <div className="grid gap-16 xl:grid-cols-[minmax(0,65ch)_20rem] xl:justify-between">
          <article className="flex min-w-0 flex-col gap-6 md:text-lg">
            <ReadingBreadcrumb courseId={courseId} current={current} />
            <h1 className="type-title break-words">{lesson.title}</h1>
            <div className="pt-6">
              {lesson.contentMarkdown.trim() ? (
                <LessonPassages
                  markdown={lesson.contentMarkdown}
                  projection={projection}
                  available={available}
                  onAction={(kind: PassageAction, focus) => {
                    // A new object per click: the panel consumes each action once.
                    setAction({ kind, focus })
                    changeTutorOpen(true)
                  }}
                  onNote={setQuote}
                  source={source}
                  onReturn={() => {
                    setSource(undefined)
                    setReturnTurnId(sourceTurnId)
                    setTutorOpen(true)
                  }}
                  onViewport={setViewport}
                />
              ) : (
                <p className="text-base text-muted-foreground">{m.learning_lesson_empty()}</p>
              )}
            </div>
            <footer className="mt-10 flex flex-col gap-8 border-t border-line pt-8">
              <LessonCompleteButton courseId={courseId} lessonId={lessonId} />
              <StepNav courseId={courseId} modules={outline.modules} current={current} />
            </footer>
          </article>
          {/* From xl the margin holds every lesson one glance away; below xl it stacks under the text. */}
          <aside className="flex flex-col gap-10 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:self-start xl:overflow-y-auto xl:pr-2">
            <nav aria-label={m.common_toggle_outline()} className="hidden flex-col gap-4 xl:flex">
              <CourseOutline
                courseId={courseId}
                modules={outline.modules}
                progress={progress}
                open={current}
              />
            </nav>
            <div className="flex flex-col items-start gap-3 border-y border-line py-5 text-sm">
              <TutorPanel
                courseId={courseId}
                lessonId={lessonId}
                lessonTitle={lesson.title}
                available={available}
                open={tutorOpen}
                onOpenChange={changeTutorOpen}
                projection={projection}
                action={action}
                viewport={viewport}
                onSource={(focus, turnId) => {
                  setSource(focus)
                  setSourceTurnId(turnId)
                  // Desktop keeps the panel beside the passage; the modal sheet closes on phones.
                  if (!window.matchMedia('(min-width: 1024px)').matches) changeTutorOpen(false)
                }}
                returnTurnId={returnTurnId}
              />
              {canEdit(me, outline.myRole) ? (
                <Button asChild variant="link" size="inline">
                  <Link to="/studio/courses/$courseId" params={{ courseId }}>
                    {m.learning_edit_in_studio()} <span aria-hidden>→</span>
                  </Link>
                </Button>
              ) : null}
            </div>
            <LessonNote
              courseId={courseId}
              lessonId={lessonId}
              headingClassName="type-heading-sm"
              quote={quote}
            />
          </aside>
        </div>
      </Page>
    </ReadingPage>
  )
}
