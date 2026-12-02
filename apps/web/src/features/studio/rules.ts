import type { CourseRole, InstanceRole } from '@learnia/domain'

type Positioned = { id: string; position: number }

type ModuleLike<L extends Positioned> = Positioned & { lessons: L[] }

const renumber = <T extends Positioned>(items: T[]): T[] =>
  items.map((item, position) => ({ ...item, position }))

/** Moves one item a step, or returns the same array when it cannot move. */
export function moveItem<T extends Positioned>(items: T[], id: string, step: -1 | 1): T[] {
  const from = items.findIndex((item) => item.id === id)
  const to = from + step
  if (from < 0 || to < 0 || to >= items.length) return items
  const order = [...items]
  order.splice(to, 0, ...order.splice(from, 1))
  return renumber(order)
}

/** Like `moveItem`, but past the edge of its module a lesson enters the next one over. */
export function moveLesson<L extends Positioned, M extends ModuleLike<L>>(
  modules: M[],
  id: string,
  step: -1 | 1,
): M[] {
  const from = modules.findIndex((mod) => mod.lessons.some((lesson) => lesson.id === id))
  const source = modules[from]
  if (!source) return modules
  const lessons = moveItem(source.lessons, id, step)
  if (lessons !== source.lessons) return modules.with(from, { ...source, lessons })

  const target = modules[from + step]
  const lesson = source.lessons.find((item) => item.id === id)
  if (!target || !lesson) return modules
  const rest = source.lessons.filter((item) => item.id !== id)
  const entered = step === 1 ? [lesson, ...target.lessons] : [...target.lessons, lesson]
  return modules
    .with(from, { ...source, lessons: renumber(rest) })
    .with(from + step, { ...target, lessons: renumber(entered) })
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
