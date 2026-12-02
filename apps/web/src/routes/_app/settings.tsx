import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { aiConfigQuery } from '#/features/settings/ai-section'
import { SettingsPage } from '#/features/settings/settings-page'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/settings')({
  loader: ({ context }) => context.queryClient.ensureQueryData(aiConfigQuery),
  head: () => pageTitle(m.common_nav_settings()),
  component: SettingsPage,
})
