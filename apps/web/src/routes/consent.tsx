import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { requireUser } from '#/shared/auth/session'
import { PlaceholderPage } from '#/shared/layout/status-pages'

export const Route = createFileRoute('/consent')({
  beforeLoad: requireUser,
  component: () => <PlaceholderPage title={m.auth_consent_title()} />,
})
