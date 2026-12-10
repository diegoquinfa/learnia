import type { InstanceRole, RegistrationMode } from '@learnia/domain'
import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { settingsKeys } from '#/features/settings/api/settings.keys'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { inviteKeys } from '#/shared/invites'
import type { Invite } from '../lib/invite'
import { adminKeys } from './admin.keys'

export type AssignableRole = Exclude<InstanceRole, 'super_admin'>

export type AdminSettings = { registrationMode: RegistrationMode }

export type InstanceAiConfig = {
  configured: boolean
  provider: string | null
  baseUrl: string | null
  model: string | null
  updatedAt: string | null
}

export type AdminUser = {
  id: string
  name: string
  email: string
  instanceRole: InstanceRole
  banned: boolean
  createdAt: string
}

export const adminSettingsQuery = queryOptions({
  queryKey: adminKeys.settings,
  queryFn: () => api.get<AdminSettings>('/admin/settings'),
})

export const instanceAiConfigQuery = queryOptions({
  queryKey: adminKeys.aiConfig,
  queryFn: () => api.get<InstanceAiConfig>('/admin/ai-config'),
})

export const adminUsersQuery = queryOptions({
  queryKey: adminKeys.users,
  queryFn: () => api.get<{ users: AdminUser[] }>('/admin/users'),
})

/** Without `courseId` the API returns instance invites only. */
export const globalInvitesQuery = queryOptions({
  queryKey: inviteKeys.instance,
  queryFn: () => api.get<{ invites: Invite[] }>('/invites'),
})

/** The instance key also affects effective AI config and viewer capabilities. */
export async function invalidateInstanceAiConfig(queryClient: QueryClient) {
  await Promise.all(
    [adminKeys.aiConfig, settingsKeys.aiConfig, meQuery.queryKey].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey, exact: true }),
    ),
  )
}
