import { useSuspenseQuery } from '@tanstack/react-query'
import { Outlet, createFileRoute } from '@tanstack/react-router'
import { meQuery, requireUser } from '#/shared/auth/session'
import { AppShell } from '#/shared/layout/app-shell'

export const Route = createFileRoute('/_app')({
  beforeLoad: requireUser,
  component: AppLayout,
})

function AppLayout() {
  const { data: me } = useSuspenseQuery(meQuery)
  return (
    <AppShell me={me}>
      <Outlet />
    </AppShell>
  )
}
