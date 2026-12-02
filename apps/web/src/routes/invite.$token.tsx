import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { PlaceholderPage } from '#/shared/layout/status-pages'

export const Route = createFileRoute('/invite/$token')({
  component: () => <PlaceholderPage title={m.auth_invite_title()} />,
})
