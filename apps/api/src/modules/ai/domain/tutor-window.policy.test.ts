import { expect, it } from 'vitest'
import {
  continuationSeed,
  parseSummary,
  serializeSummary,
  summaryDue,
  windowTurns,
} from './tutor-window.policy'

it('reads only well-formed summaries and treats anything else as none', () => {
  const stored = serializeSummary({ text: 'Learner mixed up am and is.', through: 8 })
  expect(parseSummary(stored)).toEqual({ text: 'Learner mixed up am and is.', through: 8 })
  for (const raw of [
    null,
    '',
    'plain text',
    '{"v":2,"text":"x","through":1}',
    '{"v":1,"text":" ","through":1}',
    '{"v":1,"text":"x","through":-1}',
  ]) {
    expect(parseSummary(raw)).toBeNull()
  }
})

it('windows only summarized conversations and refreshes only past the threshold', () => {
  const turns = Array.from({ length: 30 }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    content: `${i}`,
  }))
  expect(windowTurns(turns, null)).toHaveLength(30)
  expect(windowTurns(turns, { text: 's', through: 10 })).toEqual(turns.slice(14))
  expect(summaryDue(null, 12)).toBeNull()
  expect(summaryDue(null, 13)).toEqual({ from: 0, to: 9 })
  expect(summaryDue({ text: 's', through: 9 }, 21)).toBeNull()
  expect(summaryDue({ text: 's', through: 9 }, 22)).toEqual({ from: 9, to: 18 })
})

it('seeds a continued conversation within the summary limit, keeping the latest exchanges', () => {
  const seed = continuationSeed({ text: 'x'.repeat(1900), through: 4 }, [
    { role: 'user', content: 'Last question' },
    { role: 'assistant', content: 'Last answer' },
  ])
  expect(seed.length).toBeLessThanOrEqual(2000)
  expect(seed.endsWith('Tutor: Last answer')).toBe(true)
  expect(continuationSeed(null, [])).toBe('')
})
