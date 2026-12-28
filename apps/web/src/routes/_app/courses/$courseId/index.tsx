import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery, loadCourse, progressQuery } from '#/features/learning/api/courses.queries'
import { AttributionLine } from '#/features/learning/components/attribution-line'
import { CourseLeaveDialog } from '#/features/learning/components/course-leave-dialog'
import { CourseSummary } from '#/features/learning/components/course-summary'
import { CourseSyllabus } from '#/features/learning/components/course-syllabus'
import { CourseTabs } from '#/features/learning/components/course-tabs'
import { CoursePending, LearningError } from '#/features/learning/components/states'
import { canEdit } from '#/features/learning/lib/course-access'
import { courseMap } from '#/features/learning/lib/course-map'
import { CreateInvite } from '#/features/studio/components/invites-section'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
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
  const { lessons, rings } = courseMap(modules, progress)
  const editable = canEdit(me, myRole)
  const actions = (
    <>
      {canInvite ? <CreateInvite target={{ courseId }} canManage={editable} /> : null}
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
          {editable ? <CourseTabs courseId={courseId} /> : null}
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
          <AttributionLine attribution={data.attribution} />
        </section>
      </div>
    </Page>
  )
}
