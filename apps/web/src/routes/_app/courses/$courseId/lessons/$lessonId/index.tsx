import { projectLesson, type TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { SparklesIcon, XIcon } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { courseQuery, loadCourse, progressQuery } from '#/features/learning/api/courses.queries'
import { lessonQuery, noteQuery } from '#/features/learning/api/lessons.queries'
import { CourseOutline } from '#/features/learning/components/course-outline'
import { LessonCompleteButton } from '#/features/learning/components/lesson-complete-button'
import { LessonNote } from '#/features/learning/components/lesson-note'
import { LessonPassages, type PassageAction } from '#/features/learning/components/lesson-passages'
import { LessonStudyDock } from '#/features/learning/components/lesson-study-dock'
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

// The active tab carries the same 1px signal mark as the active nav row.
const tabClass =
  'label-mono -mb-px flex items-center gap-2 border-b border-transparent pb-3 text-muted-foreground transition-colors hover:text-ink data-[state=active]:border-signal data-[state=active]:text-ink'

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
  const { data: note } = useSuspenseQuery(noteQuery(courseId, lessonId))
  const [tab, setTab] = useState('outline')
  // Below xl the notes live in a drawer over the text; from xl this flag changes nothing.
  const [notesOpen, setNotesOpen] = useState(false)
  const notesDrawer = useRef<HTMLDivElement>(null)
  const dockTrigger = useRef<HTMLButtonElement>(null)
  const outlinePanel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (notesOpen) notesDrawer.current?.querySelector('textarea')?.focus()
  }, [notesOpen])
  const openNotes = () => {
    setTab('notes')
    setNotesOpen(true)
  }
  const closeNotes = () => {
    setNotesOpen(false)
    dockTrigger.current?.focus()
  }
  // A long course would hide the open lesson below the fold: start the outline centered on it.
  useEffect(() => {
    const panel = outlinePanel.current
    const active = panel?.querySelector<HTMLElement>('[aria-current="page"]')
    if (panel && active) panel.scrollTop = active.offsetTop - panel.clientHeight / 2
  }, [])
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
                  onNote={(text) => {
                    setQuote(text)
                    openNotes()
                  }}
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
          {/* From xl a sticky desk: the tutor on top, outline and notes as tabs that scroll on
              their own, editing at the foot. Below xl the study dock opens the tutor and notes. */}
          <aside
            aria-label={m.learning_margin_tools()}
            className="flex flex-col gap-8 xl:sticky xl:top-24 xl:h-[calc(100dvh-7rem)] xl:self-start"
          >
            <section
              aria-labelledby="lesson-tutor"
              className="hidden flex-col gap-4 border border-line bg-raised p-5 text-sm xl:flex"
            >
              <div className="flex flex-col gap-1.5">
                <h2 id="lesson-tutor" className="type-heading-sm flex items-center gap-2">
                  <SparklesIcon aria-hidden className="size-4 text-signal" />
                  {m.learning_tutor()}
                </h2>
                <p className="text-muted-foreground">{m.learning_tutor_pitch()}</p>
              </div>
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
            </section>
            <Tabs.Root
              value={tab}
              onValueChange={setTab}
              className="flex min-h-0 flex-1 flex-col gap-6"
            >
              <Tabs.List className="hidden gap-6 border-b border-line xl:flex">
                <Tabs.Trigger value="outline" className={tabClass}>
                  {m.learning_outline()}
                  <span className="text-faint tabular-nums">
                    {progress.completedCount} / {progress.totalLessons}
                  </span>
                </Tabs.Trigger>
                <Tabs.Trigger value="notes" className={tabClass}>
                  {m.learning_notes()}
                  {note.contentMarkdown.trim() ? (
                    <>
                      <span aria-hidden className="size-1.5 rounded-full bg-signal" />
                      <span className="sr-only"> - {m.learning_notes_filled()}</span>
                    </>
                  ) : null}
                </Tabs.Trigger>
              </Tabs.List>
              {/* Both panels stay mounted: the outline keeps its scroll and the note its draft. */}
              <Tabs.Content
                value="outline"
                forceMount
                ref={outlinePanel}
                className="relative hidden min-h-0 flex-1 overflow-y-auto overscroll-contain pr-2 xl:data-[state=active]:block"
              >
                <nav aria-label={m.common_toggle_outline()}>
                  <CourseOutline
                    courseId={courseId}
                    modules={outline.modules}
                    progress={progress}
                    open={current}
                  />
                </nav>
              </Tabs.Content>
              <Tabs.Content
                value="notes"
                forceMount
                ref={notesDrawer}
                // Non-modal below xl: the learner keeps reading above the drawer while writing.
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && notesOpen) closeNotes()
                }}
                className={cn(
                  'min-h-0 flex-1 overflow-y-auto overscroll-contain xl:pr-2 xl:data-[state=inactive]:hidden',
                  'max-xl:fixed max-xl:inset-x-0 max-xl:bottom-0 max-xl:z-40 max-xl:max-h-[80dvh] max-xl:animate-in max-xl:border-t max-xl:border-line-strong max-xl:bg-raised max-xl:p-5 max-xl:pb-[max(1.25rem,env(safe-area-inset-bottom))] max-xl:duration-300 max-xl:ease-out-expo max-xl:fade-in max-xl:slide-in-from-bottom-8',
                  !notesOpen && 'max-xl:hidden',
                )}
              >
                <button
                  type="button"
                  className="absolute top-3 right-3 p-3 text-muted-foreground transition-colors hover:text-ink xl:hidden"
                  onClick={closeNotes}
                >
                  <XIcon aria-hidden className="size-5" />
                  <span className="sr-only">{m.common_close()}</span>
                </button>
                <LessonNote
                  courseId={courseId}
                  lessonId={lessonId}
                  headingClassName="type-heading-sm xl:sr-only"
                  quote={quote}
                />
              </Tabs.Content>
            </Tabs.Root>
            {canEdit(me, outline.myRole) ? (
              <footer className="border-t border-line pt-4 text-sm">
                <Button asChild variant="link" size="inline">
                  <Link
                    to="/courses/$courseId/lessons/$lessonId/edit"
                    params={{ courseId, lessonId }}
                  >
                    {m.learning_edit_lesson()} <span aria-hidden>→</span>
                  </Link>
                </Button>
              </footer>
            ) : null}
          </aside>
        </div>
      </Page>
      {/* Stays mounted under the notes drawer and the tutor sheet, so focus can return to it. */}
      <LessonStudyDock
        available={available}
        hasNote={Boolean(note.contentMarkdown.trim())}
        onTutor={() => changeTutorOpen(true)}
        onNotes={openNotes}
        triggerRef={dockTrigger}
      />
    </ReadingPage>
  )
}
