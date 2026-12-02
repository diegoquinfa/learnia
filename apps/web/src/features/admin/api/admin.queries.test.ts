import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { settingsKeys } from '#/features/settings/api/settings.keys'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { inviteKeys } from '#/shared/invites'
import { adminKeys } from './admin.keys'
import {
  adminSettingsQuery,
  adminUsersQuery,
  globalInvitesQuery,
  instanceAiConfigQuery,
  invalidateInstanceAiConfig,
} from './admin.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))

it('fetches each admin resource under its existing cache key', async () => {
  const client = new QueryClient()
  vi.mocked(api.get).mockResolvedValueOnce({ registrationMode: 'open' })
  vi.mocked(api.get).mockResolvedValueOnce({ users: [] })
  vi.mocked(api.get).mockResolvedValueOnce({ configured: false })
  vi.mocked(api.get).mockResolvedValueOnce({ invites: [] })

  await client.fetchQuery(adminSettingsQuery)
  await client.fetchQuery(adminUsersQuery)
  await client.fetchQuery(instanceAiConfigQuery)
  await client.fetchQuery(globalInvitesQuery)

  expect(adminKeys.settings).toEqual(['admin', 'settings'])
  expect(adminKeys.users).toEqual(['admin', 'users'])
  expect(adminKeys.aiConfig).toEqual(['admin', 'ai-config'])
  expect(globalInvitesQuery.queryKey).toEqual(inviteKeys.instance)
  expect(client.getQueryData(adminKeys.settings)).toEqual({ registrationMode: 'open' })
  expect(client.getQueryData(adminKeys.users)).toEqual({ users: [] })
  expect(client.getQueryData(adminKeys.aiConfig)).toEqual({ configured: false })
  expect(client.getQueryData(inviteKeys.instance)).toEqual({ invites: [] })
  expect(vi.mocked(api.get).mock.calls).toEqual([
    ['/admin/settings'],
    ['/admin/users'],
    ['/admin/ai-config'],
    ['/invites'],
  ])
})

it('invalidates the instance and effective AI configs and viewer capabilities only', async () => {
  const client = new QueryClient()
  const affected = [instanceAiConfigQuery.queryKey, settingsKeys.aiConfig, meQuery.queryKey]
  const unrelated = [adminSettingsQuery.queryKey, adminUsersQuery.queryKey, inviteKeys.instance]
  for (const key of [...affected, ...unrelated]) client.setQueryData(key, {})

  await invalidateInstanceAiConfig(client)

  for (const key of affected) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  for (const key of unrelated) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
})
