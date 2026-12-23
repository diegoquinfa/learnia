import { expect, it } from 'vitest'
import { mergeReplies } from './merge-replies'

const say = (id: string, role: 'user' | 'assistant', content: string) => ({
  id,
  role,
  parts: [{ type: 'text' as const, content }],
})

it('joins a reply split by a tool call under its first id', () => {
  const merged = mergeReplies([
    say('u1', 'user', 'Hi'),
    say('a1', 'assistant', 'One.'),
    say('a2', 'assistant', 'Two.'),
    say('u2', 'user', 'And?'),
    say('a3', 'assistant', 'Three.'),
  ])
  expect(merged.map(({ id }) => id)).toEqual(['u1', 'a1', 'u2', 'a3'])
  expect(merged[1]!.parts.map(({ content }) => content)).toEqual(['One.', 'Two.'])
})
