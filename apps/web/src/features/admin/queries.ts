import type { InstanceRole, RegistrationMode } from '@learnia/domain'
import { queryOptions } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { inviteKeys } from '#/shared/invites'
import type { Invite } from './invite'

export type AssignableRole = Exclude<InstanceRole, 'super_admin'>

export type AdminSettings = { registrationMode: RegistrationMode }

export type InstanceAiConfig = {
  configured: boolean
  provider: string | null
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
  queryKey: ['admin', 'settings'],
  queryFn: () => api.get<AdminSettings>('/admin/settings'),
})

export const instanceAiConfigQuery = queryOptions({
  queryKey: ['admin', 'ai-config'],
  queryFn: () => api.get<InstanceAiConfig>('/admin/ai-config'),
})

export const adminUsersQuery = queryOptions({
  queryKey: ['admin', 'users'],
  queryFn: () => api.get<{ users: AdminUser[] }>('/admin/users'),
})

/** Without `courseId` the API returns instance invites only. */
export const globalInvitesQuery = queryOptions({
  queryKey: inviteKeys.instance,
  queryFn: () => api.get<{ invites: Invite[] }>('/invites'),
})
