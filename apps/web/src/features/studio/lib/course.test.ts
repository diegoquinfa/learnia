import { m } from '@learnia/i18n/messages'
import { describe, expect, it } from 'vitest'
import { inviteFormSchema } from './course-schema'
import { coursePermissions, moveItem, moveLesson, nextPosition } from './rules'

const at = (...positions: number[]) =>
  positions.map((position, i) => ({ id: 'abc'[i]!, position }))

describe('ordering', () => {
  it('swaps neighbours and renumbers ties', () => {
    expect(moveItem(at(0, 0, 0), 'c', -1)).toEqual([
      { id: 'a', position: 0 },
      { id: 'c', position: 1 },
      { id: 'b', position: 2 },
    ])
  })

  it('returns the same array at the edges or for unknown ids', () => {
    const items = at(0, 1)
    expect(moveItem(items, 'a', -1)).toBe(items)
    expect(moveItem(items, 'b', 1)).toBe(items)
    expect(moveItem(items, 'z', 1)).toBe(items)
  })

  it('moves lessons inside a module, across modules and into empty ones', () => {
    const modules = [
      { id: 'm1', position: 0, lessons: at(0, 1) },
      { id: 'm2', position: 1, lessons: [{ id: 'x', position: 0 }] },
      { id: 'm3', position: 2, lessons: [] },
    ]
    const ids = (id: string, step: -1 | 1) =>
      moveLesson(modules, id, step).map((mod) => mod.lessons.map((l) => l.id).join(''))
    expect(ids('a', 1)).toEqual(['ba', 'x', ''])
    expect(ids('b', 1)).toEqual(['a', 'bx', ''])
    expect(ids('x', -1)).toEqual(['abx', '', ''])
    expect(ids('x', 1)).toEqual(['ab', '', 'x'])
    expect(moveLesson(modules, 'a', -1)).toBe(modules)
  })

  it('appends after the highest position, not the count', () => {
    expect(nextPosition([])).toBe(0)
    expect(nextPosition(at(0, 7))).toBe(8)
  })
})

describe('permissions and invites', () => {
  it('lets a learner who is an editor edit but not manage members', () => {
    expect(coursePermissions('learner', 'editor')).toEqual({
      canEdit: true,
      canManageMembers: false,
      canDelete: false,
    })
    expect(coursePermissions('creator', 'student').canEdit).toBe(false)
    expect(coursePermissions('super_admin', null).canDelete).toBe(true)
  })

  it('uses the studio message for invalid max uses', () => {
    const result = inviteFormSchema.safeParse({
      role: 'student',
      canInvite: false,
      maxUses: '1001',
      expiresInHours: '24',
    })
    expect(result.error?.issues[0]).toMatchObject({
      path: ['maxUses'],
      message: m.studio_error_number_range({ min: 1, max: 1000 }),
    })
  })
})
