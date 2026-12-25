import { useState, type ReactElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Button } from '#/shared/ui/button'
import { createMemory } from '../api/memory.queries'
import { TutorMemoryProposal } from './tutor-memory-proposal'

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), useState: vi.fn() }))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: () => ({}),
}))
vi.mock('#/shared/api/client', () => ({ errorMessage: () => 'Error' }))
vi.mock('../api/memory.queries', async (load) => ({
  ...(await load<typeof import('../api/memory.queries')>()),
  createMemory: vi.fn(async () => ({})),
}))

beforeEach(() => {
  vi.mocked(useState).mockImplementation((initial?: unknown) => [initial, vi.fn()] as never)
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
