import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { courseQuery, loadCourse, progressQuery } from '#/features/learning/api/courses.queries'
import { CourseInviteDialog } from '#/features/learning/components/course-invite-dialog'
import { CourseLeaveDialog } from '#/features/learning/components/course-leave-dialog'
import { CourseOutline } from '#/features/learning/components/course-outline'
import { roleLabel } from '#/features/learning/components/course-row'
import { LearningError, ListPending } from '#/features/learning/components/states'
import { StepLink } from '#/features/learning/components/step-link'
import { canEdit } from '#/features/learning/lib/course-access'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { CourseCover } from '#/shared/ui/course-cover'
import { EmptyState, Progress } from '#/shared/ui/feedback'
import { Page, Section } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/$courseId/')({
  loader: ({ context, params }) => loadCourse(context.queryClient, params.courseId),
  head: ({ loaderData }) => pageTitle(loaderData?.[0].course.title ?? m.common_course()),
  component: CoursePage,
  pendingComponent: ListPending,
  errorComponent: LearningError,
})

function CoursePage() {
  const { courseId } = Route.useParams()
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(courseQuery(courseId))
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const { course, modules, myRole, canInvite, viaProgram } = data
  const editable = canEdit(me, myRole)
  return (
    <Page>
      <header className="flex flex-col gap-8 pb-8 md:pb-12">
        <div className="flex items-center gap-4">
          <CourseCover color={course.coverColor} title={course.title} />
          <span className="label-mono text-muted-foreground">{roleLabel(myRole)}</span>
        </div>
        <h1 className="type-display max-w-5xl break-words">{course.title}</h1>
        {course.description ? (
          <p className="max-w-prose text-base break-words whitespace-pre-line text-soft">
            {course.description}
          </p>
        ) : null}
        {progress.totalLessons > 0 ? (
          <Progress
            value={progress.completedCount}
            max={progress.totalLessons}
            label={course.title}
            className="max-w-sm"
          />
        ) : null}
        <div className="flex flex-wrap gap-3">
          {progress.next ? (
            <Button asChild className="max-w-full">
              <StepLink courseId={courseId} step={progress.next}>
                <span className="truncate">
                  {m.learning_continue()}: {progress.next.title}
                </span>
                <span aria-hidden>→</span>
              </StepLink>
            </Button>
          ) : null}
          {editable ? (
            <Button asChild variant="outline">
              <Link to="/studio/courses/$courseId" params={{ courseId }}>
                {m.learning_edit()}
              </Link>
            </Button>
          ) : null}
          {canInvite ? <CourseInviteDialog courseId={courseId} canManage={editable} /> : null}
          {/* Program access cannot be left course by course. */}
          {!viaProgram && (myRole === 'editor' || myRole === 'student') ? (
            <CourseLeaveDialog courseId={courseId} title={course.title} userId={me.user.id} />
          ) : null}
        </div>
      </header>
      <Section index={1} title={m.learning_outline()}>
        {modules.length === 0 ? (
          <EmptyState title={m.learning_no_content_title()}>
            {editable ? m.learning_no_content_body_editor() : m.learning_no_content_body()}
          </EmptyState>
        ) : (
          <CourseOutline courseId={courseId} modules={modules} progress={progress} />
        )}
      </Section>
    </Page>
  )
}
