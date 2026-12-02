import { createFileRoute } from '@tanstack/react-router'
import { aiConfigQuery } from '#/features/settings/ai-section'
import { SettingsPage } from '#/features/settings/settings-page'

export const Route = createFileRoute('/_app/settings')({
  loader: ({ context }) => context.queryClient.ensureQueryData(aiConfigQuery),
  component: SettingsPage,
})
