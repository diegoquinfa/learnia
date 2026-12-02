import { m } from '@learnia/i18n/messages'
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { globalInvitesQuery } from '#/features/admin/api/admin.queries'
import { AdminLayout, AdminRowsPending } from '#/features/admin/components/admin-layout'
import { CreateInviteDialog } from '#/features/admin/components/create-invite-dialog'
import type { Invite } from '#/features/admin/lib/invite'
import { formatDateTime, roleLabel } from '#/features/admin/lib/labels'
import { api } from '#/shared/api/client'
import {
  invalidateInstanceInvites,
  inviteStatus,
  type InviteStatus,
} from '#/shared/invites'
import { pageTitle } from '#/shared/lib/page-title'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { EmptyState } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/admin/invites')({
  loader: ({ context }) => context.queryClient.ensureQueryData(globalInvitesQuery),
  head: () => pageTitle(m.common_invites()),
  pendingComponent: InvitesPending,
  component: InvitesPage,
})

function statusLabel(status: InviteStatus): string {
  return {
    active: m.admin_invite_active,
    revoked: m.admin_status_revoked,
    expired: m.admin_status_expired,
    used_up: m.admin_status_used_up,
  }[status]()
}

function InvitesPage() {
  const { data } = useSuspenseQuery(globalInvitesQuery)
  return (
    <AdminLayout title={m.common_invites()} actions={<CreateInviteDialog />}>
      <div className="py-8 md:py-12">
        {data.invites.length === 0 ? (
          <EmptyState title={m.admin_invites_empty()}>
            {m.admin_invites_empty_body()}
          </EmptyState>
        ) : (
          <ul className={rowsClass}>
            {data.invites.map((invite) => (
              <InviteRow key={invite.id} invite={invite} />
            ))}
          </ul>
        )}
      </div>
    </AdminLayout>
  )
}

function InvitesPending() {
  return (
    <AdminRowsPending
      title={m.common_invites()}
      actions={<Button disabled>{m.admin_invite_create()}</Button>}
      rowClass="max-md:h-26"
    />
  )
}

function InviteRow({ invite }: { invite: Invite }) {
  const queryClient = useQueryClient()
  const status = inviteStatus(invite)
  const role = roleLabel(invite.instanceRole)
  return (
    <li className="flex min-h-20 items-center justify-between gap-6 py-4">
      <div className="flex min-w-0 flex-col gap-2">
        <span
          className={cn(
            'text-base sm:type-heading-sm',
            status !== 'active' && 'text-muted-foreground',
          )}
        >
          {role}
        </span>
        <div className="label-mono flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground tabular-nums">
          <span className={status === 'active' ? 'text-ink' : undefined}>
            {statusLabel(status)}
          </span>
          <span>
            {m.admin_invite_uses({ used: invite.usesCount, max: invite.maxUses })}
          </span>
          <time dateTime={invite.expiresAt}>
            {m.admin_invite_expires({ date: formatDateTime(invite.expiresAt) })}
          </time>
        </div>
      </div>
      {status === 'active' ? (
        <ConfirmDialog
          trigger={
            <Button
              variant="destructive"
              aria-label={`${m.admin_invite_revoke()}: ${role}`}
            >
              {m.admin_invite_revoke()}
            </Button>
          }
          copy={{
            title: m.admin_invite_revoke_title({ role }),
            description: m.admin_invite_revoke_body(),
            confirm: m.admin_invite_revoke(),
          }}
          onConfirm={async () => {
            await api.delete(`/invites/${encodeURIComponent(invite.id)}`)
            await invalidateInstanceInvites(queryClient)
          }}
        />
      ) : null}
    </li>
  )
}
