import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useRefresh } from '#/features/studio/api/courses.queries'
import { programPath, programQuery } from '#/features/studio/api/programs.queries'
import { CreateInvite, InvitesList } from '#/features/studio/components/invites-section'
import { ProgramCourses } from '#/features/studio/components/program-courses'
import { ProgramForm } from '#/features/studio/components/program-form'
import { ProgramMembers } from '#/features/studio/components/program-members'
import { EditorPending, ProgramForbidden, StudioError } from '#/features/studio/components/status'
import { UnsavedGuard } from '#/features/studio/components/unsaved-guard'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { Page, PageHeader, Section } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/studio/programs/$programId')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(programQuery(params.programId)),
  head: ({ loaderData }) => pageTitle(loaderData?.title ?? m.programs_program()),
  pendingComponent: () => (
    <EditorPending sections={[m.programs_courses(), m.studio_section_details()]} />
  ),
  errorComponent: StudioError,
  component: ProgramEditor,
})

function ProgramEditor() {
  const { programId } = Route.useParams()
  return <ProgramEditorPage key={programId} programId={programId} />
}

function ProgramEditorPage({ programId }: { programId: string }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data: program } = useSuspenseQuery(programQuery(programId))
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [dirty, setDirty] = useState(false)

  if (!program.canManage) return <ProgramForbidden />
  const { title, description } = program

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
      />
      <Section index={1} title={m.programs_courses()}>
        <ProgramCourses program={program} isSuperAdmin={me.user.instanceRole === 'super_admin'} />
      </Section>
      <Section index={2} title={m.studio_section_details()}>
        <ProgramForm
          initial={{ title, description }}
          onDirtyChange={setDirty}
          onSubmit={async (value) => {
            await api.patch(programPath(programId), value)
            await refresh()
          }}
        />
      </Section>
      <Section index={3} title={m.studio_section_members()}>
        <ProgramMembers programId={programId} />
      </Section>
      <Section
        index={4}
        title={m.common_invites()}
        action={<CreateInvite target={{ programId }} />}
      >
        <InvitesList target={{ programId }} />
      </Section>
      <Section index={5} title={m.studio_section_delete()}>
        <div className="flex flex-col items-start gap-6">
          <p className="max-w-prose text-base text-muted-foreground">{m.programs_delete_body()}</p>
          <ConfirmDialog
            destructive
            trigger={<Button variant="destructive">{m.programs_delete()}</Button>}
            copy={{
              title: m.studio_delete_named({ name: title }),
              description: m.programs_delete_body(),
              confirm: m.programs_delete(),
            }}
            onConfirm={async () => {
              await api.delete(programPath(programId))
              // Leave first: refreshing here would refetch a program that is gone.
              await navigate({ to: '/studio', ignoreBlocker: true })
              await refresh()
            }}
          />
        </div>
      </Section>
    </Page>
  )
}
