import { createFileRoute } from '@tanstack/react-router'
import { InstancePage, InstancePending } from '#/features/admin/instance-page'
import { adminSettingsQuery, instanceAiConfigQuery } from '#/features/admin/queries'

export const Route = createFileRoute('/_app/admin/')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(adminSettingsQuery),
      queryClient.ensureQueryData(instanceAiConfigQuery),
    ]),
  pendingComponent: InstancePending,
  component: InstancePage,
})
