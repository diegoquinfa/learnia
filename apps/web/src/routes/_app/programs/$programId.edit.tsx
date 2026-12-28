import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { AttributionLine } from '#/features/learning/components/attribution-line'
import { CoursePending } from '#/features/learning/components/states'
import { useRefresh } from '#/features/studio/api/courses.queries'
import { programPath, programQuery } from '#/features/studio/api/programs.queries'
import { ExportSection } from '#/features/studio/components/export-section'
import { CreateInvite, InvitesList } from '#/features/studio/components/invites-section'
import { ProgramCourses } from '#/features/studio/components/program-courses'
import { ProgramCover } from '#/features/studio/components/program-cover'
import { ProgramMembers } from '#/features/studio/components/program-members'
import { ProgramForbidden, StudioError } from '#/features/studio/components/status'
import { UnsavedGuard } from '#/features/studio/components/unsaved-guard'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { Page } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/programs/$programId/edit')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(programQuery(params.programId)),
  head: ({ loaderData }) => pageTitle(loaderData?.title ?? m.programs_program()),
  component: EditRoute,
  pendingComponent: CoursePending,
  errorComponent: StudioError,
})

function EditRoute() {
  const { programId } = Route.useParams()
  return <EditPage key={programId} programId={programId} />
}

/** The course editor one level up: a poster beside a path, made of courses instead of lessons. */
function EditPage({ programId }: { programId: string }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data: program } = useSuspenseQuery(programQuery(programId))
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [dirty, setDirty] = useState(false)
  const [pointed, setPointed] = useState<string | null>(null)

  if (!program.canManage) return <ProgramForbidden />
  const { title, description, courses } = program

  return (
    <Page>
      <UnsavedGuard when={dirty} />
      <h1 className="sr-only">{m.programs_manage({ title })}</h1>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-12">
        <ProgramCover
          initial={{ title, description }}
          courses={courses}
          pointed={pointed}
          onPoint={setPointed}
          onDirtyChange={setDirty}
          onSubmit={async (value) => {
            await api.patch(programPath(programId), value)
            await refresh()
          }}
        />
        <div className="flex min-w-0 flex-col gap-16 lg:col-span-7">
          <section className="flex flex-col gap-6">
            <h2 className="type-heading">{m.programs_courses()}</h2>
            <ProgramCourses
              program={program}
              isSuperAdmin={me.user.instanceRole === 'super_admin'}
              pointed={pointed}
              onPoint={setPointed}
            />
            <AttributionLine attribution={program.attribution} />
          </section>
          <section className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h2 className="type-heading">{m.studio_section_members()}</h2>
              <CreateInvite target={{ programId }} canManage />
            </div>
            <ProgramMembers programId={programId} />
          </section>
          <section className="flex flex-col gap-6">
            <h2 className="type-heading">{m.common_invites()}</h2>
            <InvitesList target={{ programId }} />
          </section>
          <ExportSection
            kind="program"
            id={programId}
            attribution={program.attribution}
            drafts={program.drafts}
            allowed={program.canExport}
          />
          <section className="flex flex-col items-start gap-4 border-t border-line pt-8">
            <h2 className="type-heading-sm">{m.programs_delete()}</h2>
            <p className="max-w-prose text-sm text-muted-foreground">{m.programs_delete_body()}</p>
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
                await navigate({ to: '/courses', ignoreBlocker: true })
                await refresh()
              }}
            />
          </section>
        </div>
      </div>
    </Page>
  )
}
