import { useState, type ReactElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Button } from '#/shared/ui/button'
import { createMemory, updateMemorySettings } from '../api/memory.queries'
import { introducesMemory } from '../lib/memory-intro'
import { TutorMemoryOff, TutorMemoryProposal } from './tutor-memory-proposal'

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), useState: vi.fn() }))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: () => ({}),
  useQuery: () => ({ data: { memoryEnabled: false } }),
}))
vi.mock('#/shared/api/client', () => ({ errorMessage: () => 'Error' }))
vi.mock('../api/memory.queries', async (load) => ({
  ...(await load<typeof import('../api/memory.queries')>()),
  createMemory: vi.fn(async () => ({})),
  updateMemorySettings: vi.fn(async () => ({})),
}))
vi.mock('../lib/memory-intro', () => ({ introducesMemory: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(useState).mockImplementation(
    (initial?: unknown) => [typeof initial === 'function' ? initial() : initial, vi.fn()] as never,
  )
})

type Node = ReactElement<{ children?: ReactNode; onClick?: () => void }>
const find = (node: ReactNode): Node | undefined => {
  if (Array.isArray(node)) return node.map(find).find(Boolean)
  if (!node || typeof node !== 'object') return undefined
  const element = node as Node
  return element.type === Button ? element : find(element.props.children)
}

it('writes the proposed memory only when the learner presses save', () => {
  const tree = TutorMemoryProposal({
    proposal: { id: 'a', topic: 'learning/pace', content: 'Slow and steady' },
  })
  expect(createMemory).not.toHaveBeenCalled()
  find(tree)!.props.onClick!()
  expect(createMemory).toHaveBeenCalledWith(
    {},
    {
      scope: 'learner',
      kind: 'preference',
      topicKey: 'learning/pace',
      content: 'Slow and steady',
      captureMode: 'confirmed',
    },
  )
})

const off = (turn: string, asked: boolean) =>
  TutorMemoryOff({
    turn,
    proposals: [{ id: 'a', topic: 'profile/name', content: 'Diego', off: { asked } }],
  })

it('turns memory on and saves what it could not, in that order', async () => {
  vi.mocked(introducesMemory).mockReturnValue(true)
  const tree = off('reply-1', false)
  expect(updateMemorySettings).not.toHaveBeenCalled()
  find(tree)!.props.onClick!()
  await vi.waitFor(() => expect(createMemory).toHaveBeenCalledOnce())
  expect(updateMemorySettings).toHaveBeenCalledWith({}, { memoryEnabled: true })
  expect(vi.mocked(updateMemorySettings).mock.invocationCallOrder[0]).toBeLessThan(
    vi.mocked(createMemory).mock.invocationCallOrder[0]!,
  )
  expect(vi.mocked(createMemory).mock.calls[0]![1]).toMatchObject({
    topicKey: 'profile/name',
    content: 'Diego',
  })
})

it('is not repeated once introduced, unless the learner asks the tutor to remember', () => {
  vi.mocked(introducesMemory).mockReturnValue(false)
  expect(off('reply-2', false)).toBeNull()
  expect(off('reply-3', true)).not.toBeNull()
})
