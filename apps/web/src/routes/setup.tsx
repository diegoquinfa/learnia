import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { SetupPage } from '#/features/auth/setup-page'
import { requireBootstrap } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/setup')({
  beforeLoad: ({ context }) => requireBootstrap(context.queryClient, 'setup'),
  head: () => pageTitle(m.auth_setup_title()),
  component: SetupPage,
})
