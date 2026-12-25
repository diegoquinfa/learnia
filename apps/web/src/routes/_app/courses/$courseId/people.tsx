import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery, loadCourse, progressQuery } from '#/features/learning/api/courses.queries'
import { CourseSummary } from '#/features/learning/components/course-summary'
import { CourseTabs } from '#/features/learning/components/course-tabs'
import { CoursePending } from '#/features/learning/components/states'
import { courseMap } from '#/features/learning/lib/course-map'
import { CreateInvite, InvitesList } from '#/features/studio/components/invites-section'
import { MembersList } from '#/features/studio/components/members-section'
import { StudioError, StudioForbidden } from '#/features/studio/components/status'
import { coursePermissions } from '#/features/studio/lib/rules'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Page } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/$courseId/people')({
  loader: ({ context, params }) => loadCourse(context.queryClient, params.courseId),
  head: ({ loaderData }) => pageTitle(loaderData?.[0].course.title ?? m.common_course()),
  component: PeoplePage,
  pendingComponent: CoursePending,
  errorComponent: StudioError,
})

function PeoplePage() {
  const { courseId } = Route.useParams()
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(courseQuery(courseId))
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const [pointed, setPointed] = useState<string | null>(null)
  const can = coursePermissions(me.user.instanceRole, data.myRole)

  if (!can.canEdit) return <StudioForbidden />
  return (
    <Page>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-12">
        <CourseSummary
          courseId={courseId}
          course={data.course}
          myRole={data.myRole}
          progress={progress}
          {...courseMap(data.modules, progress)}
          pointed={pointed}
          onPoint={setPointed}
        />
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <CourseTabs courseId={courseId} />
          <section className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h2 className="type-heading">{m.studio_section_members()}</h2>
              <CreateInvite target={{ courseId }} canManage />
            </div>
            <MembersList courseId={courseId} myId={me.user.id} canManage={can.canManageMembers} />
          </section>
          <section className="flex flex-col gap-6 pt-10">
            <h2 className="type-heading">{m.common_invites()}</h2>
            <InvitesList target={{ courseId }} />
          </section>
        </div>
      </div>
    </Page>
  )
}
