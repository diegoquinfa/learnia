import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery, loadCourse, progressQuery } from '#/features/learning/api/courses.queries'
import { CourseInviteDialog } from '#/features/learning/components/course-invite-dialog'
import { CourseLeaveDialog } from '#/features/learning/components/course-leave-dialog'
import { CourseSummary } from '#/features/learning/components/course-summary'
import { CourseSyllabus } from '#/features/learning/components/course-syllabus'
import { CoursePending, LearningError } from '#/features/learning/components/states'
import { canEdit } from '#/features/learning/lib/course-access'
import { courseRings } from '#/features/learning/lib/course-rings'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { EmptyState } from '#/shared/ui/feedback'
import { Page } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/$courseId/')({
  loader: ({ context, params }) => loadCourse(context.queryClient, params.courseId),
  head: ({ loaderData }) => pageTitle(loaderData?.[0].course.title ?? m.common_course()),
  component: CoursePage,
  pendingComponent: CoursePending,
  errorComponent: LearningError,
})

function CoursePage() {
  const { courseId } = Route.useParams()
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(courseQuery(courseId))
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const { course, modules, myRole, canInvite, viaProgram } = data
  const [pointed, setPointed] = useState<string | null>(null)
  const lessons = modules.flatMap((module, moduleIndex) =>
    module.lessons.map(({ id, title }, index) => ({
      id,
      title,
      number: `${moduleIndex + 1}.${index + 1}`,
    })),
  )
  const rings = courseRings(
    lessons.map(({ id }) => progress.completedLessonIds.includes(id)),
    progress.next,
  )
  const editable = canEdit(me, myRole)
  const actions = (
    <>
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
    </>
  )
  return (
    <Page>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-12">
        <CourseSummary
          courseId={courseId}
          course={course}
          myRole={myRole}
          progress={progress}
          rings={rings}
          lessons={lessons}
          pointed={pointed}
          onPoint={setPointed}
        />
        <section aria-labelledby="syllabus" className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <h2 id="syllabus" className="type-heading">
              {m.learning_outline()}
            </h2>
            <div className="flex flex-wrap gap-3">{actions}</div>
          </div>
          {course.description ? (
            <p className="max-w-prose text-base break-words whitespace-pre-line text-soft">
              {course.description}
            </p>
          ) : null}
          {modules.length === 0 ? (
            <EmptyState title={m.learning_no_content_title()}>
              {editable ? m.learning_no_content_body_editor() : m.learning_no_content_body()}
            </EmptyState>
          ) : (
            <CourseSyllabus
              courseId={courseId}
              modules={modules}
              progress={progress}
              pointed={pointed}
              onPoint={setPointed}
            />
          )}
        </section>
      </div>
    </Page>
  )
}
