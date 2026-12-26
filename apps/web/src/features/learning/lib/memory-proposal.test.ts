import { expect, it } from 'vitest'
import { memoryProposals } from './memory-proposal'

const call = (id: string, name: string) =>
  ({ type: 'tool-call', id, name, arguments: '{}', state: 'input-complete' }) as const
const result = (toolCallId: string, content: unknown) =>
  ({
    type: 'tool-result',
    toolCallId,
    content: typeof content === 'string' ? content : JSON.stringify(content),
    state: 'complete',
  }) as const

const proposal = { topic: 'learning/pace', content: 'Slow and steady' }
const pending = { saved: false, reason: 'confirmation_required', proposal }

it('reads the proposals of the memory tool only', () => {
  expect(memoryProposals([call('a', 'save_learner_memory'), result('a', pending)])).toEqual([
    { id: 'a', ...proposal },
  ])
})

it('marks what was not saved because memory is off, and whether the learner asked for it', () => {
  const off = { saved: false, reason: 'memory_disabled', explicit: true, proposal }
  expect(memoryProposals([call('a', 'save_learner_memory'), result('a', off)])).toEqual([
    { id: 'a', ...proposal, off: { asked: true } },
  ])
})

it('ignores other tools, saved results and unreadable content', () => {
  expect(
    memoryProposals([
      call('a', 'get_lesson_content'),
      result('a', pending),
      call('b', 'save_learner_memory'),
      result('b', { saved: true, topic: 'profile/name', content: 'Diego' }),
      call('c', 'save_learner_memory'),
      result('c', 'not json'),
    ]),
  ).toEqual([])
})
