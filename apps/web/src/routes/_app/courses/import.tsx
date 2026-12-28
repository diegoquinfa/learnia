import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { ImportPackage } from '#/features/studio/components/import-package'
import { StudioForbidden } from '#/features/studio/components/status'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Page } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/import')({
  head: () => pageTitle(m.packages_import_title()),
  component: RouteComponent,
})

function RouteComponent() {
  const { data: me } = useSuspenseQuery(meQuery)
  if (!me.capabilities.canCreateCourses) return <StudioForbidden />
  return (
    <Page>
      <ImportPackage />
    </Page>
  )
}
