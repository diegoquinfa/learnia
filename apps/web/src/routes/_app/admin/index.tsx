import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { InstancePage, InstancePending } from '#/features/admin/instance-page'
import { adminSettingsQuery, instanceAiConfigQuery } from '#/features/admin/queries'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/admin/')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(adminSettingsQuery),
      queryClient.ensureQueryData(instanceAiConfigQuery),
    ]),
  head: () => pageTitle(m.admin_instance_title()),
  pendingComponent: InstancePending,
  component: InstancePage,
})
