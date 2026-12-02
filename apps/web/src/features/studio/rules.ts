import type { CourseRole, InstanceRole } from '@learnia/domain'

type Positioned = { id: string; position: number }

/**
 * Moves one item a step and returns the new order plus the rows whose stored
 * position must change. Positions are renumbered from 0, which also repairs ties.
 */
export function moveItem<T extends Positioned>(
  items: readonly T[],
  id: string,
  step: -1 | 1,
): { items: T[]; changes: Positioned[] } {
  const from = items.findIndex((item) => item.id === id)
  const to = from + step
  if (from < 0 || to < 0 || to >= items.length) {
    return { items: [...items], changes: [] }
  }
  const order = [...items]
  order.splice(to, 0, ...order.splice(from, 1))
  return {
    items: order.map((item, position) => ({ ...item, position })),
    changes: order.flatMap((item, position) =>
      item.position === position ? [] : [{ id: item.id, position }],
    ),
  }
}

export function nextPosition(items: readonly Positioned[]): number {
  return Math.max(-1, ...items.map((item) => item.position)) + 1
}

export function coursePermissions(
  instanceRole: InstanceRole,
  courseRole: CourseRole | null,
) {
  const full = instanceRole === 'super_admin' || courseRole === 'owner'
  return {
    canEdit: full || courseRole === 'editor',
    canManageMembers: full,
    canDelete: full,
  }
}

export type InviteStatus = 'active' | 'revoked' | 'used' | 'expired'

export function inviteStatus(
  invite: {
    revokedAt: string | null
    usesCount: number
    maxUses: number
    expiresAt: string
  },
  now: Date,
): InviteStatus {
  if (invite.revokedAt) return 'revoked'
  if (invite.usesCount >= invite.maxUses) return 'used'
  if (new Date(invite.expiresAt) <= now) return 'expired'
  return 'active'
}

/** Index of the correct option after removing one, or -1 when it was the removed one. */
export function correctIndexAfterRemoval(correct: number, removed: number): number {
  if (correct === removed) return -1
  return correct > removed ? correct - 1 : correct
}
