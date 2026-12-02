import { createFileRoute } from '@tanstack/react-router'
import { SetupPage } from '#/features/auth/setup-page'
import { requireBootstrap } from '#/shared/auth/session'

export const Route = createFileRoute('/setup')({
  beforeLoad: ({ context }) => requireBootstrap(context.queryClient, 'setup'),
  component: SetupPage,
})
