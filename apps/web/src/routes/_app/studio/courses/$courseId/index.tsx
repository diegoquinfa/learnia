import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery, useRefresh } from '#/features/studio/api/courses.queries'
import { ContentSection } from '#/features/studio/components/content-section'
import { CourseForm } from '#/features/studio/components/course-form'
import { CreateInvite, InvitesList } from '#/features/studio/components/invites-section'
import { MembersList } from '#/features/studio/components/members-section'
import { EditorPending, StudioError, StudioForbidden } from '#/features/studio/components/status'
import { UnsavedGuard } from '#/features/studio/components/unsaved-guard'
import { coursePermissions } from '#/features/studio/lib/rules'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { Page, PageHeader, Section } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/studio/courses/$courseId/')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(courseQuery(params.courseId)),
  head: ({ loaderData }) => pageTitle(loaderData?.course.title ?? m.common_nav_studio()),
  pendingComponent: () => (
    <EditorPending sections={[m.studio_section_content(), m.studio_section_details()]} />
  ),
  errorComponent: StudioError,
  component: CourseEditor,
})

function CourseEditor() {
  const { courseId } = Route.useParams()
  return <CourseEditorPage key={courseId} courseId={courseId} />
}

function CourseEditorPage({ courseId }: { courseId: string }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(courseQuery(courseId))
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [dirty, setDirty] = useState(false)
  const can = coursePermissions(me.user.instanceRole, data.myRole)

  if (!can.canEdit) return <StudioForbidden />
  const { title, description, coverColor } = data.course

  return (
    <Page>
      <UnsavedGuard when={dirty} />
      <PageHeader
        title={title}
        meta={
          <Link to="/studio" className="hover:text-ink">
            {m.common_nav_studio()}
          </Link>
        }
        actions={
          <Button asChild variant="outline">
            <Link to="/courses/$courseId" params={{ courseId }}>
              {m.studio_view_course()}
            </Link>
          </Button>
        }
      />
      <Section index={1} title={m.studio_section_content()}>
        <ContentSection courseId={courseId} modules={data.modules} />
      </Section>
      <Section index={2} title={m.studio_section_details()}>
        <CourseForm
          initial={{ title, description, coverColor }}
          submitLabel={m.common_save()}
          onDirtyChange={setDirty}
          onSubmit={async (value) => {
            await api.patch(`/courses/${courseId}`, value)
            await refresh()
          }}
        />
      </Section>
      <Section index={3} title={m.studio_section_members()}>
        <MembersList
          courseId={courseId}
          myId={me.user.id}
          canManage={can.canManageMembers}
        />
      </Section>
      <Section
        index={4}
        title={m.common_invites()}
        action={<CreateInvite target={{ courseId }} />}
      >
        <InvitesList target={{ courseId }} />
      </Section>
      {can.canDelete ? (
        <Section index={5} title={m.studio_section_delete()}>
          <div className="flex flex-col items-start gap-6">
            <p className="max-w-prose text-base text-muted-foreground">
              {m.studio_course_delete_body()}
            </p>
            <ConfirmDialog
              destructive
              trigger={<Button variant="destructive">{m.studio_course_delete()}</Button>}
              copy={{
                title: m.studio_delete_named({ name: title }),
                description: m.studio_course_delete_body(),
                confirm: m.studio_course_delete(),
              }}
              onConfirm={async () => {
                await api.delete(`/courses/${courseId}`)
                // Leave first: refreshing here would refetch a course that is gone.
                await navigate({ to: '/studio', ignoreBlocker: true })
                await refresh()
              }}
            />
          </div>
        </Section>
      ) : null}
    </Page>
  )
}
