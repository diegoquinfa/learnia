import { useState, type ReactElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { TutorMemoryForgotten } from './tutor-memory-forgotten'

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), useState: vi.fn() }))
vi.mock('#/shared/api/client', () => ({ errorMessage: () => 'Error' }))

const setDeleted = vi.fn()
beforeEach(() => {
  vi.mocked(useState).mockImplementation((initial?: unknown) => [initial, setDeleted] as never)
})

type Node = ReactElement<{ children?: ReactNode; onConfirm?: () => Promise<void> }>
const find = (node: ReactNode): Node | undefined => {
  if (Array.isArray(node)) return node.map(find).find(Boolean)
  if (!node || typeof node !== 'object') return undefined
  const element = node as Node
  return element.type === ConfirmDialog ? element : find(element.props.children)
}

it('deletes the history only when the learner confirms', async () => {
  const onDeleteHistory = vi.fn(async () => {})
  const tree = TutorMemoryForgotten({ onDeleteHistory })
  expect(onDeleteHistory).not.toHaveBeenCalled()
  await find(tree)!.props.onConfirm!()
  expect(onDeleteHistory).toHaveBeenCalled()
  expect(setDeleted).toHaveBeenCalledWith(true)
})
